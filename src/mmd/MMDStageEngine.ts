import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DualKawaseBloomPass, MobileDepthFXPass, UberPostPass } from './MobilePostFX';
import { MMDIKSolver } from './MMDIKSolver';
import {
  AutoCenterMode,
  BhhUnifiedJiggleConfig,
  BodyProportions,
  BonePoseOffset,
  CameraKeyframeCurve,
  CameraPreset,
  CameraPresetConfig,
  CameraViewMode,
  CastFormation,
  CrowdSilhouetteConfig,
  CustomCameraKeyframe,
  DEFAULT_STAGE_PROPERTIES,
  ExperimentalSettings,
  ExtendedPosePreset,
  FloorGroundingConfig,
  HelioFastPathConfig,
  LoadedMMDModel,
  MobileEngineOptimizerConfig,
  MorphQuickPreset,
  ParsedVMD,
  PerformanceMode,
  ResolutionPreset,
  SavedModelState,
  SceneCharacterSummary,
  ShaderId,
  ShaderParams,
  StageAdvancedConfig,
  StageBackdrop,
  StageInteractionMode,
  StageRenderStats,
  TapJiggleZone,
  UnifiedJiggleConfig,
  VideoExportQuality,
  VmdCameraAdaptConfig,
  Wiggle2PhysicsConfig,
} from '../types';
import {
  AdvancedRenderConfig,
  classifyMaterialRole,
  createDefaultAdvancedRenderConfig,
  createDefaultMaterialSlotOverride,
  MaterialRole,
  materialRoleToIndex,
  MaterialSlotOverride,
  MaterialSlotSummary,
  PostFxPrecisionTier,
  sanitizeAdvancedRenderConfig,
  sanitizeMaterialSlotOverride,
} from './AdvancedRenderConfig';
import {
  cloneDefaultCameraPresets,
  evaluateCustomCameraTrack,
} from './CameraPresets';
import {
  applyMaterialSlotOverrideToMaterial,
  applyShaderPresetToModel,
  CharacterMaterialLocalUniforms,
  configureCharacterMaterialMeta,
  createGlobalShaderUniforms,
  createHDDepthOccluderMaterial,
  createOutlineShaderMaterial,
  DEFAULT_BODY_PROPORTIONS,
  DEFAULT_PER_SHADER_PARAMS,
  hasDefaultBodyProportions,
  MMDShaderUniforms,
  StageMaterialLocalUniforms,
  syncAdvancedMaterialVariants,
  syncAdvancedShaderUniforms,
  syncAnatomyUniforms,
  syncMaterialShaderVariants,
} from './ShaderLibrary';
import {
  BhhUnifiedJiggleEngine,
  cloneBhhPartOverrides,
  DEFAULT_BHH_JIGGLE_CONFIG,
  testRayCapsuleHit,
} from './bhh/BhhUnifiedJiggleEngine';
import { WET_COAT_LIGHTING_DEFAULTS } from './WetCoatShaderModule';
import { createStudioMMDCharacter, isBreastBone, isGluteBone, parsePMXOrPMD } from './PMXParser';
import {
  clampPositionInsideStageBounds,
  CompiledVMDBindings,
  compileVMDForCharacter,
  createBuiltinDanceVMD,
  DEFAULT_VMD_CAMERA_ADAPT_CONFIG,
  evaluateCompiledVMDAtTime,
  evaluateVMDCameraAtTime,
  evaluateVMDLightAtTime,
  parseVMD,
  sanitizeVmdCameraAdaptConfig,
  VMDCameraEvalResult,
} from './VMDParser';
import { audioSyncManager } from './AudioSyncManager';
import { KawaiiStageEngine } from './KawaiiStageEngine';
import { StageBuilder, StagePropInfo } from './StageBuilder';
import {
  DEFAULT_CROWD_CONFIG,
  DEFAULT_EXPERIMENTAL_SETTINGS,
  DEFAULT_FLOOR_GROUNDING_CONFIG,
  DEFAULT_STAGE_ADVANCED_CONFIG,
  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG,
  DEFAULT_STAGE_PROP_CONFIG,
  sanitizeFloorGroundingConfig,
} from './StageThemes';
import {
  DEFAULT_HELIO_FAST_PATH_CONFIG,
  DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG,
  sanitizeHelioFastPathConfig,
  sanitizeMobileEngineOptimizerConfig,
} from './SettingsVault';
import { ImportedStageAsset, setMobileTextureOptions } from './AssetImporter';

interface ExtDisjointTimerQueryWebGL2 {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
  readonly QUERY_RESULT_AVAILABLE_EXT: number;
  readonly QUERY_RESULT_EXT: number;
}

const _bloomTintTmp = new THREE.Color('#66f7ff');
const _prevClearColTmp = new THREE.Color();
const _fillDirWorld = new THREE.Vector3(-0.6, 0.35, 0.65).normalize();
const _pointPosWorld = new THREE.Vector3(0.8, 1.4, 1.1);
const _spotPosWorld = new THREE.Vector3(1.2, 3.2, 2.2);
const _spotTargetWorld = new THREE.Vector3(0, 1.0, 0);
const _spotDirWorld = new THREE.Vector3();

// Pre-allocated math helpers (zero GC inside render loop & tap raycast)
const _camTarget = new THREE.Vector3(0, 0.95, 0);
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _poseEuler = new THREE.Euler();
const _grantDeltaQ = new THREE.Quaternion();
const _grantLerpQ = new THREE.Quaternion();
const _grantVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _raySphereCenter = new THREE.Vector3();
const _rayToCenter = new THREE.Vector3();
const _hitBoneWorld = new THREE.Vector3();
const _hitBoneWorldB = new THREE.Vector3();
const _tapBestHitPoint = new THREE.Vector3();
const _tapCandHitPoint = new THREE.Vector3();
const _tapNodeZoneRef: { zone: TapJiggleZone } = { zone: 'all' };
const _camRightVec = new THREE.Vector3();
const _camUpVec = new THREE.Vector3();
const _camLookDir = new THREE.Vector3();
const _camSwipeAccel = new THREE.Vector3();
const _holdDriveVec = new THREE.Vector3();
const _stgLightDirWorld = new THREE.Vector3(0.4, 0.75, 0.55).normalize();
const _stgLightDirView = new THREE.Vector3(0.4, 0.75, 0.55).normalize();
const _stgLightColor = new THREE.Color(1, 0.96, 0.92);
const _vmdLightDirTmp = new THREE.Vector3();
const _vmdLightColTmp = new THREE.Color();
const _gazeHeadPos = new THREE.Vector3();
const _gazeToCam = new THREE.Vector3();
const _gazeHeadQuat = new THREE.Quaternion();
const _gazeEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _gazeDeltaQ = new THREE.Quaternion();
const _floorDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _floorDragHit = new THREE.Vector3();
const _followCharDelta = new THREE.Vector3();
const _liveCenter = new THREE.Vector3();
const _pelvisWorld = new THREE.Vector3();
const _customCamPos = new THREE.Vector3();
const _customCamTarget = new THREE.Vector3();
const _customRollAxis = new THREE.Vector3();
const _customRollQuat = new THREE.Quaternion();
const _camViewFwd = new THREE.Vector3();
const _vmdAnchorDelta = new THREE.Vector3();
const _vmdGuardGoal = new THREE.Vector3();
const _vmdProjTmp = new THREE.Vector3();
const _vmdSamplePt = new THREE.Vector3();
const _skelOffsetMatrix = new THREE.Matrix4();
const _worldQuatMat = new THREE.Matrix4();
const _fpBoxTmp = new THREE.Box3();
const _fpSizeTmp = new THREE.Vector3();
const _fpCenterTmp = new THREE.Vector3();
const _camOccOrigin = new THREE.Vector3();
const _camOccDir = new THREE.Vector3();
const _camOccHeadOrigin = new THREE.Vector3();
const _camOccHeadDir = new THREE.Vector3();
const _vmdReAimPt = new THREE.Vector3();
const _camAimMat = new THREE.Matrix4();
const _camAimQuat = new THREE.Quaternion();
const _camUpWorldTmp = new THREE.Vector3(0, 1, 0);
const _camAxisZTmp = new THREE.Vector3(0, 0, 1);
const _camRollRestoreQ = new THREE.Quaternion();
const _camPreClampPos = new THREE.Vector3();

function readMatWorldPosAndQuat(
  mat: THREE.Matrix4,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion
) {
  const e = mat.elements;
  outPos.set(e[12], e[13], e[14]);
  const sxSq = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
  const sySq = e[4] * e[4] + e[5] * e[5] + e[6] * e[6];
  const szSq = e[8] * e[8] + e[9] * e[9] + e[10] * e[10];
  if (
    Math.abs(sxSq - 1.0) <= 1e-4 &&
    Math.abs(sySq - 1.0) <= 1e-4 &&
    Math.abs(szSq - 1.0) <= 1e-4
  ) {
    outQuat.setFromRotationMatrix(mat);
    return;
  }
  const invSx = sxSq > 1e-12 ? 1 / Math.sqrt(sxSq) : 0;
  const invSy = sySq > 1e-12 ? 1 / Math.sqrt(sySq) : 0;
  const invSz = szSq > 1e-12 ? 1 / Math.sqrt(szSq) : 0;
  const me = _worldQuatMat.elements;
  me[0] = e[0] * invSx;
  me[1] = e[1] * invSx;
  me[2] = e[2] * invSx;
  me[3] = 0;
  me[4] = e[4] * invSy;
  me[5] = e[5] * invSy;
  me[6] = e[6] * invSy;
  me[7] = 0;
  me[8] = e[8] * invSz;
  me[9] = e[9] * invSz;
  me[10] = e[10] * invSz;
  me[11] = 0;
  me[12] = 0;
  me[13] = 0;
  me[14] = 0;
  me[15] = 1;
  outQuat.setFromRotationMatrix(_worldQuatMat);
}

interface SlotChainStep {
  node: THREE.Object3D;
  parent: THREE.Object3D | null;
  isDynamic: boolean;
}

interface SlotSkeletonBinder {
  skeleton: THREE.Skeleton;
  boneTopoIndices: Int32Array;
  rawUpdate: () => void;
}

interface GazeRigState {
  neckBone: THREE.Bone | null;
  headBone: THREE.Bone | null;
  bothEyesBone: THREE.Bone | null;
  leftEyeBone: THREE.Bone | null;
  rightEyeBone: THREE.Bone | null;
  blinkMorphs: { influences: number[]; index: number }[];
  blinkTimer: number;
  blinkDuration: number;
  doubleBlinkPending: boolean;
  currentBlink: number;
  headYaw: number;
  headPitch: number;
  eyeYaw: number;
  eyePitch: number;
}

interface HitBoneCache {
  headBone: THREE.Bone | null;
  chestCenterBone: THREE.Bone | null;
  chestLeftBone: THREE.Bone | null;
  chestRightBone: THREE.Bone | null;
  hipCenterBone: THREE.Bone | null;
  gluteLeftBone: THREE.Bone | null;
  gluteRightBone: THREE.Bone | null;
  thighLeftBone: THREE.Bone | null;
  thighRightBone: THREE.Bone | null;
  kneeLeftBone: THREE.Bone | null;
  kneeRightBone: THREE.Bone | null;
  armLeftBone: THREE.Bone | null;
  elbowLeftBone: THREE.Bone | null;
  wristLeftBone: THREE.Bone | null;
  armRightBone: THREE.Bone | null;
  elbowRightBone: THREE.Bone | null;
  wristRightBone: THREE.Bone | null;
  ankleLeftBone: THREE.Bone | null;
  ankleRightBone: THREE.Bone | null;
}

interface FloorContactBoneSet {
  ankles: THREE.Bone[];
  toes: THREE.Bone[];
  knees: THREE.Bone[];
  pelvis: THREE.Bone[];
  wrists: THREE.Bone[];
  head: THREE.Bone | null;
  ankleClearance: number;
  toeClearance: number;
}

const _grantAxis = new THREE.Vector3();

interface CompiledGrantEntry {
  bone: THREE.Bone;
  parent: THREE.Bone;
  ratio: number;
  grantRotation: boolean;
  grantTranslation: boolean;
  localGrant: boolean;
  preGrantParentQuat: THREE.Quaternion;
  restParentPos?: THREE.Vector3;
  restParentQuat?: THREE.Quaternion;
}

interface CompiledPoseOverrideEntry {
  bone: THREE.Bone;
  quat: THREE.Quaternion;
}

interface CompiledMorphOverrideEntry {
  influences: number[];
  index: number;
  weight: number;
}

export interface SceneCharacterSlot {
  id: string;
  model: LoadedMMDModel;
  uniforms: MMDShaderUniforms;
  bhhEngine: BhhUnifiedJiggleEngine;
  loopBlendRemaining: number;
  loopBlendDuration: number;
  loopSnapPositions: Float32Array;
  loopSnapQuats: Float32Array;
  bonesByName: Map<string, THREE.Bone>;
  restPositions: Map<THREE.Bone, THREE.Vector3>;
  restQuaternions: Map<THREE.Bone, THREE.Quaternion>;
  restPosList: (THREE.Vector3 | undefined)[];
  restQuatList: (THREE.Quaternion | undefined)[];
  compiledGrants: CompiledGrantEntry[];
  prePhysicsGrants: CompiledGrantEntry[];
  postPhysicsGrants: CompiledGrantEntry[];
  compiledPoseOverrides: CompiledPoseOverrideEntry[];
  compiledMorphOverrides: CompiledMorphOverrideEntry[];
  compiledVMD: CompiledVMDBindings | null;
  ikSolver: MMDIKSolver | null;
  ikTargetNames: string[];
  ikEnableTracks: ({ frame: number; enabled: boolean }[] | null)[];
  ikEnableCursors: Int32Array;
  legIkLinkBones: Set<THREE.Bone>;
  hitBones: HitBoneCache;
  gazeRig: GazeRigState;
  skeletonHelper: THREE.SkeletonHelper | null;
  contactShadow: THREE.Mesh;
  poseOverrides: Map<string, BonePoseOffset>;
  morphOverrides: Map<string, number>;
  lipMorphs: { influences: number[]; index: number }[];
  bodyProportions: BodyProportions;
  posX: number;
  posY: number;
  posZ: number;
  rotationY: number;
  scale: number;
  visible: boolean;
  manualPositioned: boolean;
  holdSwayPos: THREE.Vector3;
  holdSwayVel: THREE.Vector3;
  holdTargetSway: THREE.Vector3;
  holdYaw: number;
  holdYawVel: number;
  holdTargetYaw: number;
  topoNodes: THREE.Object3D[];
  topoParentIdx: Int32Array;
  topoNodeIndex: Map<THREE.Object3D, number>;
  topoDynamicMask: Uint8Array;
  topoDirtyScratch: Uint8Array;
  dynamicResetEntries: { bone: THREE.Bone; restPos: THREE.Vector3; restQuat: THREE.Quaternion }[];
  preIkAndGazeChain: SlotChainStep[];
  prePhysicsChain: SlotChainStep[];
  floorSyncChain: SlotChainStep[];
  floorContactBones: FloorContactBoneSet;
  floorAutoLiftY: number;
  stageSurfaceY: number;
  targetStageSurfaceY: number;
  lastStairSampleX: number;
  lastStairSampleZ: number;
  lastStairSampleStageY: number;
  lastStairSampleScale: number;
  skeletonBinders: SlotSkeletonBinder[];
  prevRootMatrix: Float32Array;
  hasRootMatrixCache: boolean;
  skeletonSyncedOnce: boolean;
  footprintOffsetX: number;
  footprintOffsetZ: number;
  footprintCenterLocalY: number;
  footprintRadius: number;
  materialOverrides: Map<number, MaterialSlotOverride>;
  outlineMeshes: {
    main: THREE.SkinnedMesh;
    outline: THREE.SkinnedMesh;
    edgeMats: THREE.MeshBasicMaterial[];
    depthMesh: THREE.SkinnedMesh | null;
    depthMats: THREE.MeshBasicMaterial[];
  }[];
}

export interface EngineSnapshotCallbacks {
  onTimeUpdate?: (time: number, duration: number) => void;
  onFpsUpdate?: (fps: number) => void;
  onStatsUpdate?: (stats: StageRenderStats) => void;
  onModelLoaded?: (model: LoadedMMDModel, cast: SceneCharacterSummary[], activeId: string) => void;
  onCastChanged?: (cast: SceneCharacterSummary[], activeId: string, activeModel: LoadedMMDModel | null) => void;
  onContextLost?: (lost: boolean) => void;
  onOrientationChange?: (orientation: 'portrait' | 'landscape', aspect: number) => void;
}

export class MMDStageEngine {
  container: HTMLDivElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  isSoftwareGl = false;
  isMobileDevice = false;
  private isContextLost = false;
  performanceMode: PerformanceMode = 'helio_60fps';
  private dynamicDprScale = 1.5;
  private shadowDirty = true;

  // Lighting & Advanced Modular Stage
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  pointLight: THREE.PointLight;
  spotLight: THREE.SpotLight;
  private hdrEnvTarget: THREE.WebGLRenderTarget | null = null;
  private lastAppliedShadowRes = 512;
  private lastAppliedAnisotropy = 2;
  private prevLightingKeySig = '';
  private cachedFillColor = new THREE.Color('#cbe2ff');
  private cachedPointColor = new THREE.Color('#fff1e6');
  private cachedSpotColor = new THREE.Color('#ffffff');
  private cachedKeyLightColor = new THREE.Color('#fff5ea');
  private lastVmdLightApplied = false;
  advancedRender: AdvancedRenderConfig = createDefaultAdvancedRenderConfig();
  kawaiiStage: KawaiiStageEngine;
  stageBuilder: StageBuilder;
  floorMesh: THREE.Mesh;
  gridHelper: THREE.GridHelper;
  axesHelper: THREE.AxesHelper;
  activeCharRing: THREE.Mesh;
  private contactShadowTex: THREE.CanvasTexture;
  private currentBackdrop: StageBackdrop = 'obsidian';
  showGrid = true;
  showAxes = false;
  shadowsEnabled = false;
  fogEnabled = true;
  stageConfig: StageAdvancedConfig = { ...DEFAULT_STAGE_ADVANCED_CONFIG };
  crowdConfig: CrowdSilhouetteConfig = { ...DEFAULT_CROWD_CONFIG };
  experimentalSettings: ExperimentalSettings = { ...DEFAULT_EXPERIMENTAL_SETTINGS };
  resolutionPreset: ResolutionPreset = 'custom';
  customResolutionScale = 0.85;
  customTargetFps = 60;
  private resolutionResizeRafId = 0;
  importedStageName: string | null = null;
  private composer: EffectComposer | null = null;
  private composerHasDepth = false;
  private composerBaseIsRgba8 = false;
  private composerPrecision: PostFxPrecisionTier = this.advancedRender.quality.postFxPrecision;
  private depthFxPass: MobileDepthFXPass | null = null;
  private bloomPass: DualKawaseBloomPass | null = null;
  private uberPostPass: UberPostPass | null = null;
  private scopeMaskTarget: THREE.WebGLRenderTarget | null = null;
  private hdBlitMat: THREE.ShaderMaterial | null = null;
  private hdBlitQuad: FullScreenQuad | null = null;
  private readonly _hdSavedCharVis: {
    rootVis: boolean;
    shadowVis: boolean;
    skelVis: boolean;
    mainVis: boolean[];
    outlineVis: boolean[];
  }[] = [];
  private prevCamPosForBlur = new THREE.Vector3();
  private hasPrevCamPosForBlur = false;
  private blurAnchorPrevWorld: THREE.Vector3[] = Array.from({ length: 6 }, () => new THREE.Vector3());
  private blurAnchorValid = new Uint8Array(6);
  private blurTrackedCharId: string | null = null;
  private blurCurWorldTmp = new THREE.Vector3();
  private blurCurWorldBTmp = new THREE.Vector3();
  private blurPrevProjTmp = new THREE.Vector3();
  private focusWorldTmp = new THREE.Vector3();
  private camDeltaTmp = new THREE.Vector3();
  private lastRenderPacingMs = 0;
  private engineOptimizer: MobileEngineOptimizerConfig = { ...DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG };
  private helioFastPath: HelioFastPathConfig = { ...DEFAULT_HELIO_FAST_PATH_CONFIG };
  private customDynamicMultiplier = 1.0;
  private customDynStepUpWindows = 0;
  private customDynStepDownWindows = 0;
  private dprStepDownStableWindows = 0;
  private lastDynamicResizeMs = 0;
  private cachedDragRect: { left: number; top: number; width: number; height: number } | null = null;
  private windowResizeTimer = 0;
  private lastViewportW = 0;
  private lastViewportH = 0;
  private lastSyncedPlaying: boolean | null = null;
  private lastSyncedAudioTime = -1;
  private lastComposerPhysW = 0;
  private lastComposerPhysH = 0;
  private lastComposerDpr = 0;
  private lastBlurPassRef: UberPostPass | null = null;
  private readonly _blurAnchorUniforms: THREE.Vector4[] = [];
  private readonly onLoopTimeoutTick = () => {
    this.loopTickFn?.(performance.now());
  };
  private readonly onSoftwareGlTick = () => {
    this.loopTickFn?.();
  };
  private _mirrorFxHiddenActive = false;
  private scopeMaskParity = 0;
  private scopeMaskRenderedOnce = false;
  private scopeStateScratch: {
    slot: SceneCharacterSlot;
    rootVis: boolean;
    shadowVis: boolean;
    skelVis: boolean;
    outlineVis: boolean[];
  }[] = [];
  private stageRaycastCounter = 0;
  private lastCamGroundY: number | null = null;
  private smoothedCamFloorY: number | null = null;
  private lastOccTargetPullFrac = 1.0;

  // Multi-Model Scene Cast & Direct Movement
  characters: SceneCharacterSlot[] = [];
  activeCharacterId: string | null = null;
  stageInteractionMode: StageInteractionMode = 'orbit';
  private fallbackBhh = new BhhUnifiedJiggleEngine();
  private perfSubstepMultiplier = 1;
  private copiedPoseClipboard: Record<string, BonePoseOffset> | null = null;
  private activeDrag = {
    active: false,
    pointerId: -1,
    slotId: '',
    startClientX: 0,
    startRotY: 0,
    offsetX: 0,
    offsetZ: 0,
    lastNotifyMs: 0,
  };

  // Motion & Playback
  activeVMD: ParsedVMD | null = null;
  activeCameraVMD: ParsedVMD | null = null;
  vmdCameraAdapt: VmdCameraAdaptConfig = { ...DEFAULT_VMD_CAMERA_ADAPT_CONFIG };
  floorGrounding: FloorGroundingConfig = { ...DEFAULT_FLOOR_GROUNDING_CONFIG };
  private vmdGuardOffset = new THREE.Vector3();
  private vmdGuardPullback = 0;
  private vmdOcclusionPullFrac = 1.0;
  private lastVmdRawCamPos = new THREE.Vector3();
  private hasLastVmdRawCamPos = false;
  private lastVmdEvalResult: VMDCameraEvalResult | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private _isPlaying = true;
  private freeViewSwipeActive = false;
  get isPlaying(): boolean {
    return this._isPlaying;
  }
  set isPlaying(val: boolean) {
    const next = Boolean(val);
    if (this._isPlaying === next) return;
    this._isPlaying = next;
    const now = performance.now();
    if (!next) {
      // Freeze body pose on exact paused frame while transferring real live momentum into active engine brake follow-through
      if (!this.physicsFrozen && this.isActivePhysicsEnabled()) {
        for (let i = 0; i < this.characters.length; i++) {
          this.characters[i].bhhEngine.triggerPauseSuddenStop(this.bhhPhysics);
        }
      }
      this.smoothOrbitYawVel = 0;
      this.smoothOrbitPitchVel = 0;
      for (let i = 0; i < this.characters.length; i++) {
        this.characters[i].holdTargetYaw = 0;
      }
      this.shadowDirty = true;
    } else {
      this.lastTickMs = now;
      this.lastRenderPacingMs = 0;
    }
    this.wakeLoop();
  }

  private isPausedPhysicsAlive(): boolean {
    return !this._isPlaying && !this.physicsFrozen && this.isActivePhysicsEnabled();
  }
  loopPlayback = true;
  currentTime = 0;
  playbackSpeed = 1.0;
  smoothMotionEnabled = true;
  smoothMotionStrength = 1.0;
  audioOffsetSec = 0;
  useVMDCamera = false;
  cameraMode: CameraViewMode = 'free360';
  freeViewMode: 'free360' = 'free360';
  autoOrbit360 = false;
  followActiveChar = false;
  autoCenterMode: AutoCenterMode = 'active';
  private activePresetOffsetX = 0;
  private prevAutoCenter = new THREE.Vector3();
  private hasPrevAutoCenter = false;
  private prevFollowPos = new THREE.Vector3();
  private hasPrevFollowPos = false;
  cameraPresetConfigs: Record<CameraPreset, CameraPresetConfig> = cloneDefaultCameraPresets();
  customCameraEnabled = false;
  customCameraPlaying = false;
  customCameraKeyframes: CustomCameraKeyframe[] = [];
  showSkeleton = false;
  eyeTracking = true;
  autoBlink = true;
  lipSyncEnabled = false;
  physicsFrozen = false;

  private camTransitionActive = false;

  // Walk Mode (first-person stage stroll) state
  private walkYaw = 0;
  private walkPitch = 0;
  private walkEyeHeight = 1.48;
  private walkBaseSpeed = 2.6;
  private walkPos = new THREE.Vector3(0, 1.48, 3.0);
  private walkFloorY = 0;
  private lastWalkRayX = NaN;
  private lastWalkRayZ = NaN;
  private lastWalkSampleY: number | null = null;
  private walkInputX = 0;
  private walkInputZ = 0;
  private walkInputY = 0;
  private walkSprint = false;
  private walkBobPhase = 0;
  private walkLookActive = false;
  private walkLookPointerId = -1;
  private walkLastPtrX = 0;
  private walkLastPtrY = 0;
  private walkKeys = new Set<string>();
  private _walkDirTmp = new THREE.Vector3();
  private _walkEulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');

  // Soft Body Physics (sole unified engine)
  bhhPhysics: BhhUnifiedJiggleConfig = {
    ...DEFAULT_BHH_JIGGLE_CONFIG,
    parts: cloneBhhPartOverrides(DEFAULT_BHH_JIGGLE_CONFIG.parts),
  };
  private _loopQuatScratchA = new THREE.Quaternion();
  private lastMeasuredFps = 60;

  shaderId: ShaderId = 'unified_mmd';
  shaderParams: ShaderParams = { ...DEFAULT_PER_SHADER_PARAMS.unified_mmd };

  private frameId = 0;
  private disposed = false;
  private lastTickMs = performance.now();
  private lastHudNotifyMs = 0;
  private lastStatsNotifyMs = 0;
  private fpsFrameCount = 0;
  private frameWorkMsSum = 0;
  private fpsWindowStart = performance.now();
  private lastRenderedTimestampMs = 0;
  private pacerCadenceMisses = 0;
  private dprStepUpStableWindows = 0;
  private gpuTimerExt: ExtDisjointTimerQueryWebGL2 | null = null;
  private pendingGpuQueries: WebGLQuery[] = [];
  private gpuQuerySampleCounter = 0;
  private shadowFrameParity = 0;
  private smoothedGpuFrameMs = 0;
  private hasGpuTimerSample = false;
  private lastInteractionMs = performance.now();
  private isIdleSleeping = false;
  private isLoopRunning = false;
  private isSetTimeoutLoop = false;
  private loopTickFn: ((rafTs?: number) => void) | null = null;
  private workSamplesMs = new Float32Array(60);
  private workSampleIdx = 0;
  private workSampleCount = 0;
  private lastCpuFrameMs = 0;
  private static readonly _statsSortScratch = new Float32Array(60);
  private isExportRecording = false;
  private activeRecordTrack: (MediaStreamTrack & { requestFrame?: () => void }) | null = null;
  private recordingFrameSkip = false;
  private recordingTargetFps = 60;
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private prevCamAzimuth = 0;
  private prevCamPitch = 0;
  private camAzimuthInitialized = false;
  private smoothOrbitYawVel = 0;
  private smoothOrbitPitchVel = 0;
  private screenCaptureTex: THREE.FramebufferTexture | null = null;
  private screenCaptureTexW = 0;
  private screenCaptureTexH = 0;
  private screenCaptureHasValidFrame = false;
  private screenCaptureBlackTex: THREE.DataTexture | null = null;
  private liveScreenMaterials: THREE.Material[] = [];
  private _savedLiveSkelVis: boolean[] = [];
  private callbacks: EngineSnapshotCallbacks;

  constructor(container: HTMLDivElement, callbacks: EngineSnapshotCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.lastViewportW = w;
    this.lastViewportH = h;
    this.isMobileDevice = w < 820 || /Android|Mobile|Mali|Helio/i.test(navigator.userAgent);
    if (this.isMobileDevice) {
      this.resolutionPreset = 'custom';
      this.customResolutionScale = 0.75;
      this.customTargetFps = 60;
      this.lastMeasuredFps = 40;
    }
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    this.dynamicDprScale = this.isMobileDevice ? Math.min(nativeDpr, 0.92) : Math.min(nativeDpr, 1.75);

    this.renderer = new THREE.WebGLRenderer({
      // Disable 4x MSAA tile resolve on high-DPR phones; opaque backbuffer unlocks Android HWC direct scanout
      antialias: !this.isMobileDevice,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      stencil: false,
    });
    // Detect software GL from the actual renderer context instead of spinning up a throwaway WebGL2 probe context
    try {
      const glCtx = this.renderer.getContext();
      if (glCtx) {
        const ext = glCtx.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : glCtx.RENDERER;
        const gpu = String(glCtx.getParameter(param));
        this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } else {
        this.isSoftwareGl = true;
      }
    } catch {
      this.isSoftwareGl = true;
    }
    this.renderer.setClearColor(0x0b0d12, 1);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.computeTargetPixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);
    this.initGpuTimerExtension();

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onWalkKeyDown);
    window.addEventListener('keyup', this.onWalkKeyUp);
    window.addEventListener('blur', this.onWalkWindowBlur);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d12);
    this.scene.fog = new THREE.FogExp2(0x0b0d12, 0.045);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.06, 1200);
    this.camera.position.set(0, 1.15, 2.75);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.92, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 1.05;
    this.controls.panSpeed = 0.95;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.minDistance = 0.16;
    this.controls.maxDistance = 16;
    this.controls.minPolarAngle = 0.04;
    this.controls.maxPolarAngle = Math.PI - 0.04;
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;
    this.controls.enabled = true;

    this.controls.addEventListener('start', this.onCameraControlStart);
    this.controls.addEventListener('change', this.onCameraControlChange);
    this.controls.update();

    // Multi-Light Studio Rig (Key, Fill, Rim, Point, Spot + tight shadow frustum)
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e2230, 0.62);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5ea, 1.30);
    this.keyLight.position.set(2.8, 4.5, 3.2);
    this.keyLight.castShadow = false;
    if (!this.isSoftwareGl) {
      const shadowRes = this.isMobileDevice ? 512 : 1024;
      this.lastAppliedShadowRes = shadowRes;
      this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      this.keyLight.shadow.camera.near = 0.5;
      this.keyLight.shadow.camera.far = 11.5;
      this.keyLight.shadow.camera.left = -2.4;
      this.keyLight.shadow.camera.right = 2.4;
      this.keyLight.shadow.camera.top = 2.4;
      this.keyLight.shadow.camera.bottom = -0.3;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xcbe2ff, 0.45);
    this.fillLight.position.set(-2.6, 1.8, 2.8);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.0);
    this.rimLight.position.set(-2.5, 2.5, -3.0);
    this.rimLight.visible = false;
    this.scene.add(this.rimLight);

    this.pointLight = new THREE.PointLight(0xfff1e6, 0, 5.5, 1.5);
    this.pointLight.position.set(0.8, 1.4, 1.1);

    this.spotLight = new THREE.SpotLight(0xffffff, 0, 12.0, THREE.MathUtils.degToRad(34), 0.55, 1.2);
    this.spotLight.position.set(1.2, 3.2, 2.2);
    this.spotLight.target.position.set(0, 1.0, 0);
    this.syncSceneExtraLights();

    // Procedural modular stage (floor shapes/surfaces, walls, ceiling, neon outlines, groove fog, particles, crowd, imported props)
    this.stageBuilder = new StageBuilder(this.isSoftwareGl, this.isMobileDevice);
    this.floorMesh = this.stageBuilder.floorMesh;
    this.scene.add(this.stageBuilder.stageGroup);
    this.scene.add(this.stageBuilder.importedStageGroup);
    this.scene.add(this.stageBuilder.stageReflectorGroup);

    // 360° Kawaii Stages engine (sky dome, neon spot beams, lamps, benches, flame groove, particles & floor fog)
    this.kawaiiStage = new KawaiiStageEngine(this.scene, this.renderer, {
      keyLight: this.keyLight,
      rimLight: this.rimLight,
      hemiLight: this.hemiLight,
      isMobileDevice: this.isMobileDevice,
      isSoftwareGl: this.isSoftwareGl,
      active: (this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360',
      helioPerfMode: this.performanceMode === 'helio_60fps' && this.isMobileDevice,
    });

    // Share single lightweight PMREM studio envMap so Modular brass/glass/marble floors gleam realistically
    this.stageBuilder.setStudioEnvMap(this.kawaiiStage.getStudioEnvMap());

    this.gridHelper = new THREE.GridHelper(10, 20, 0x2a324a, 0x181d2c);
    this.gridHelper.position.y = 0.004;
    this.scene.add(this.gridHelper);

    this.syncStageModeEngines(true);

    this.axesHelper = new THREE.AxesHelper(1.25);
    this.axesHelper.position.y = 0.01;
    this.axesHelper.visible = this.showAxes;
    this.scene.add(this.axesHelper);

    // Empty-inside crisp circle outline on floor indicating active cast member / prop
    const ringGeo = new THREE.RingGeometry(0.955, 1.0, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.activeCharRing = new THREE.Mesh(ringGeo, ringMat);
    this.activeCharRing.rotation.x = -Math.PI / 2;
    this.activeCharRing.position.y = 0.016;
    this.activeCharRing.renderOrder = 9;
    this.activeCharRing.visible = false;
    this.scene.add(this.activeCharRing);

    // Ensure transparent/additive stage meshes keep baseRt.a = 1.0 (stage) without tainting model pixels
    this.preserveDestinationAlpha(this.stageBuilder.stageGroup);
    this.preserveDestinationAlpha(this.kawaiiStage.getStageGroup());
    this.preserveDestinationAlpha(this.activeCharRing);

    this.contactShadowTex = this.createContactShadowTexture();

    this.loadBuiltinModel('aria_idol', 'replace');
    this.setVMDMotion(createBuiltinDanceVMD('model_walk'));

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.stageBuilder.setReflectorThrottle(
      this.engineOptimizer.reflectorStrictThrottle,
      this.engineOptimizer.reflectorFrameSkip
    );
    this.stageBuilder.setSmartFrustumCulling(this.engineOptimizer.frustumCullingSmart);
    this.kawaiiStage.setSmartFrustumCulling(this.engineOptimizer.frustumCullingSmart);
    setMobileTextureOptions({
      maxDimMobile: this.engineOptimizer.maxTextureDimMobile,
      releaseCanvasBacking: this.engineOptimizer.releaseTextureCanvasBacking,
    });
    this.applyHelioFastPathToSubsystems();

    window.addEventListener('resize', this.onWindowResize);
    window.addEventListener('orientationchange', this.onWindowResize);
    window.visualViewport?.addEventListener('resize', this.onWindowResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onWindowResize());
      this.resizeObserver.observe(container);
    }
    this.callbacks.onOrientationChange?.(w < h ? 'portrait' : 'landscape', w / Math.max(1, h));
    this.startLoop();
  }

  private applyHelioFastPathToSubsystems() {
    const h = this.helioFastPath;
    const on = h.enabled;
    const charFast = on && h.characterFastShader ? 1.0 : 0.0;
    for (let i = 0; i < this.characters.length; i++) {
      const ch = this.characters[i];
      ch.uniforms.uFastGpuMode.value = charFast;
      this.syncSlotOutlineMeshes(ch);
    }

    this.stageBuilder.setStageCpuLinearized(on && h.stageCpuSrgbPreconvert);
    this.stageBuilder.setStageFastLighting(on && h.stageFastLighting);
    this.stageBuilder.setMirrorSingleTapBlur(on && h.mirrorSingleTapBlur);
    this.stageBuilder.setMirrorHideParticlesAndFx(on && h.mirrorHideParticlesAndFx);
    this.kawaiiStage.setOverdrawReduction(on && h.kawaiiOverdrawReduction);

    if (!on || !h.allowDynamicResOnCustomScale) {
      this.customDynamicMultiplier = 1.0;
      this.customDynStepUpWindows = 0;
    }

    if (this.needsAnyPostFX() && !this.composer) {
      this.ensureComposer();
    } else if (this.composer) {
      this.syncPostPassUniforms();
    }

    if (!this.isExportRecording && !this.isTrueNativePreset()) {
      this.renderer.setPixelRatio(this.computeTargetPixelRatio());
      this.syncComposerSize();
    }
  }

  setHelioFastPathConfig(cfg: HelioFastPathConfig) {
    this.helioFastPath = sanitizeHelioFastPathConfig(cfg, this.helioFastPath);
    this.applyHelioFastPathToSubsystems();
    this.scopeMaskRenderedOnce = false;
    this.wakeLoop();
  }

  setEngineOptimizerConfig(cfg: MobileEngineOptimizerConfig) {
    const clean = sanitizeMobileEngineOptimizerConfig(cfg, this.engineOptimizer);
    const prevBypass = this.engineOptimizer.postFxMinClampBypass;
    this.engineOptimizer = clean;
    setMobileTextureOptions({
      maxDimMobile: clean.maxTextureDimMobile,
      releaseCanvasBacking: clean.releaseTextureCanvasBacking,
    });
    this.stageBuilder.setReflectorThrottle(clean.reflectorStrictThrottle, clean.reflectorFrameSkip);
    this.stageBuilder.setSmartFrustumCulling(clean.frustumCullingSmart);
    this.kawaiiStage.setSmartFrustumCulling(clean.frustumCullingSmart);
    this.bloomPass?.setMinClampBypass(clean.postFxMinClampBypass);
    this.depthFxPass?.setMinClampBypass(clean.postFxMinClampBypass);
    if (prevBypass !== clean.postFxMinClampBypass) {
      this.syncComposerSize();
    }
    this.scopeMaskRenderedOnce = false;
    this.wakeLoop();
  }

  private isTrueNativePreset(preset: ResolutionPreset = this.resolutionPreset): boolean {
    return preset.startsWith('true_native_');
  }

  private getTargetRenderFps(): number {
    switch (this.resolutionPreset) {
      case 'custom':
        return THREE.MathUtils.clamp(Math.round(this.customTargetFps), 15, 120);
      case 'true_native_25':
        return 25;
      case '1080p_30':
      case '720p_30':
      case 'native_30':
      case 'true_native_30':
        return 30;
      case 'true_native_35':
        return 35;
      case 'true_native_40':
        return 40;
      case 'true_native_45':
        return 45;
      default:
        return 60;
    }
  }

  private computeScenePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    if (this.isTrueNativePreset()) {
      // Full uncapped physical display pixel ratio for True Phone Native Res
      return nativeDpr;
    }
    const w = this.lastViewportW || this.container.clientWidth || window.innerWidth;
    const h = this.lastViewportH || this.container.clientHeight || window.innerHeight;
    let presetCap = nativeDpr;
    if (this.resolutionPreset === 'custom') {
      const dynMul =
        this.helioFastPath.enabled &&
        this.helioFastPath.allowDynamicResOnCustomScale &&
        this.performanceMode !== 'native_max'
          ? this.customDynamicMultiplier
          : 1.0;
      const baseDpr =
        this.isMobileDevice &&
        this.performanceMode === 'helio_60fps' &&
        this.customResolutionScale <= 1.0
          ? Math.min(nativeDpr, 2.25)
          : nativeDpr;
      let scaled = baseDpr * THREE.MathUtils.clamp(this.customResolutionScale, 0.08, 3.0) * dynMul;
      if (
        this.isMobileDevice &&
        nativeDpr >= 1.5 &&
        this.customResolutionScale >= 0.7 &&
        this.performanceMode === 'native_max' &&
        dynMul >= 0.99
      ) {
        scaled = Math.max(1.28, scaled);
      }
      const maxSafeDpr = Math.min(4.0, 4096 / Math.max(1, Math.max(w, h)));
      const minSafeDpr = Math.max(0.1, 64 / Math.max(1, Math.min(w, h)));
      return THREE.MathUtils.clamp(scaled, minSafeDpr, maxSafeDpr);
    } else if (this.resolutionPreset === '720p_60' || this.resolutionPreset === '720p_30') {
      const capW = Math.max(1, 1280 / Math.max(1, Math.max(w, h)));
      presetCap = Math.min(nativeDpr, Math.max(0.75, capW));
    } else if (this.resolutionPreset === '1080p_60' || this.resolutionPreset === '1080p_30') {
      const capW = Math.max(1, 1920 / Math.max(1, Math.max(w, h)));
      presetCap = Math.min(nativeDpr, Math.max(1.0, capW));
    } else if (this.resolutionPreset === 'native_30' && this.isMobileDevice) {
      const visibleCount = this.getVisibleCharacterCount();
      presetCap = Math.min(nativeDpr, visibleCount >= 3 ? 1.15 : 1.35);
    }
    if (this.performanceMode === 'native_max') {
      return Math.min(presetCap, 2);
    }
    return Math.min(presetCap, this.dynamicDprScale);
  }

  private isOutlinesWanted(): boolean {
    return (
      !this.isSoftwareGl &&
      this.shaderParams.outlineEnabled !== false &&
      (this.shaderParams.outlineWidth ?? 0.85) > 0.02 &&
      !(this.helioFastPath.enabled && this.helioFastPath.suppressDuplicateOutlineMeshes)
    );
  }

  private computeHdOutlinePixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const w = this.lastViewportW || this.container.clientWidth || window.innerWidth;
    const h = this.lastViewportH || this.container.clientHeight || window.innerHeight;
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    const scale = THREE.MathUtils.clamp(this.advancedRender.toon.outlineHdResScale ?? 1.0, 0.5, 2.0);
    const maxSafeDpr = Math.min(4.0, 4096 / Math.max(1, Math.max(w, h)));
    const minSafeDpr = Math.max(0.25, 64 / Math.max(1, Math.min(w, h)));
    const hdDpr = THREE.MathUtils.clamp(nativeDpr * scale, minSafeDpr, maxSafeDpr);
    return Math.max(this.computeScenePixelRatio(), hdDpr);
  }

  private isHdOutlineOverlayActive(): boolean {
    if (this.isSoftwareGl || this.isExportRecording || this.isMobileDevice) return false;
    if (!this.isOutlinesWanted() || !this.advancedRender.toon.hdOutlineEnabled) return false;
    if (this.characters.length === 0) return false;
    return this.computeHdOutlinePixelRatio() > this.computeScenePixelRatio() + 0.02;
  }

  private computeTargetPixelRatio(): number {
    return this.computeScenePixelRatio();
  }

  private getVisibleCharacterCount(): number {
    let count = 0;
    for (let i = 0; i < this.characters.length; i++) {
      if (this.characters[i].visible) count++;
    }
    return count;
  }

  private syncTrioOptimizationBudget() {
    const visibleCount = Math.max(1, this.getVisibleCharacterCount());
    const isHelioMobile = this.performanceMode === 'helio_60fps' && this.isMobileDevice;
    this.kawaiiStage.setModelLoadTier(visibleCount);

    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'modular') {
      this.stageBuilder.applyConfig(
        this.stageConfig,
        this.crowdConfig,
        isHelioMobile,
        visibleCount
      );
    }

    const targetFps = this.getTargetRenderFps();
    this.perfSubstepMultiplier =
      this.isMobileDevice || visibleCount >= 2 || targetFps >= 50 ? 1 : 2;

    if (!this.isExportRecording && !this.isTrueNativePreset()) {
      this.renderer.setPixelRatio(this.computeTargetPixelRatio());
      this.syncComposerSize();
    }
  }

  private syncComposerSize() {
    if (!this.composer) return;
    const w = this.lastViewportW || this.container.clientWidth || window.innerWidth;
    const h = this.lastViewportH || this.container.clientHeight || window.innerHeight;
    const dpr = this.isExportRecording ? this.renderer.getPixelRatio() : this.computeScenePixelRatio();
    const physW = Math.max(1, Math.round(w * dpr));
    const physH = Math.max(1, Math.round(h * dpr));

    const rt1 = this.composer.renderTarget1;
    const composerChanged =
      rt1.width !== physW ||
      rt1.height !== physH ||
      this.lastComposerPhysW !== physW ||
      this.lastComposerPhysH !== physH ||
      Math.abs(this.lastComposerDpr - dpr) > 0.004;

    if (composerChanged) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.lastComposerPhysW = physW;
      this.lastComposerPhysH = physH;
      this.lastComposerDpr = dpr;

      const maskScale = this.isMobileDevice ? 0.35 : 0.5;
      const minMaskDim = this.engineOptimizer.postFxMinClampBypass ? 32 : 192;
      if (this.scopeMaskTarget) {
        const mw = Math.max(minMaskDim, Math.round(physW * maskScale));
        const mh = Math.max(minMaskDim, Math.round(physH * maskScale));
        if (this.scopeMaskTarget.width !== mw || this.scopeMaskTarget.height !== mh) {
          this.scopeMaskTarget.setSize(mw, mh);
        }
      }
      if (this.depthFxPass) {
        this.depthFxPass.setSize(physW, physH);
      }
      if (this.bloomPass) {
        this.bloomPass.setSize(physW, physH);
      }
      if (this.uberPostPass) {
        this.uberPostPass.setSize(physW, physH);
      }
    }
    this.resetScreenCaptureForResize();
  }

  private ensureScopeMaskTarget(physW: number, physH: number): THREE.WebGLRenderTarget {
    const maskScale = this.isMobileDevice ? 0.35 : 0.5;
    const minMaskDim = this.engineOptimizer.postFxMinClampBypass ? 32 : 192;
    const mw = Math.max(minMaskDim, Math.round(physW * maskScale));
    const mh = Math.max(minMaskDim, Math.round(physH * maskScale));
    if (!this.scopeMaskTarget) {
      this.scopeMaskTarget = new THREE.WebGLRenderTarget(mw, mh, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      });
    } else if (this.scopeMaskTarget.width !== mw || this.scopeMaskTarget.height !== mh) {
      this.scopeMaskTarget.setSize(mw, mh);
    }
    return this.scopeMaskTarget;
  }

  private preserveDestinationAlpha(root: THREE.Object3D) {
    root.traverse((obj) => {
      const anyObj = obj as { material?: THREE.Material | THREE.Material[] };
      if (!anyObj.material) return;
      const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || !mat.transparent) continue;
        if (mat.blending === THREE.AdditiveBlending) {
          mat.blending = THREE.CustomBlending;
          mat.blendEquation = THREE.AddEquation;
          mat.blendSrc = THREE.SrcAlphaFactor;
          mat.blendDst = THREE.OneFactor;
          mat.blendSrcAlpha = THREE.ZeroFactor;
          mat.blendDstAlpha = THREE.OneFactor;
          mat.needsUpdate = true;
        } else if (mat.blending === THREE.NormalBlending) {
          mat.blending = THREE.CustomBlending;
          mat.blendEquation = THREE.AddEquation;
          mat.blendSrc = THREE.SrcAlphaFactor;
          mat.blendDst = THREE.OneMinusSrcAlphaFactor;
          mat.blendSrcAlpha = THREE.ZeroFactor;
          mat.blendDstAlpha = THREE.OneFactor;
          mat.needsUpdate = true;
        }
      }
    });
  }

  private hasStageAutoLuminousBloom(): boolean {
    if (this.isSoftwareGl) return false;
    if (
      this.helioFastPath.enabled &&
      this.helioFastPath.autoLuminousDirectBypass &&
      !this.experimentalSettings.bloomEnabled
    ) {
      return false;
    }
    const al = this.stageConfig.stageAutoLuminous;
    const olOn = Boolean(al?.objectLuminousEnabled) && (al?.objectLuminousIntensity ?? 0.95) > 0.05;
    if (!this.stageBuilder.hasAutoLuminousStage(Boolean(al?.fallbackNeonDetect), olOn)) return false;
    return ((al?.enabled ?? true) && (al?.intensity ?? 1.85) > 0.05) || olOn;
  }

  private needsPostFXDepthTexture(): boolean {
    if (this.isSoftwareGl) return false;
    const d = this.advancedRender.depthFx;
    return Boolean(d.dofEnabled || d.ssaoEnabled || d.ssrEnabled);
  }

  private needsAnyPostFX(): boolean {
    if (this.isSoftwareGl) return false;
    const cg = this.advancedRender.colorGrading;
    return (
      this.experimentalSettings.bloomEnabled ||
      this.experimentalSettings.motionBlurEnabled ||
      this.hasStageAutoLuminousBloom() ||
      cg.colorGradingEnabled ||
      cg.vignetteEnabled ||
      this.needsPostFXDepthTexture()
    );
  }

  private disposeComposer() {
    if (this.composer) {
      this.composer.renderTarget1?.depthTexture?.dispose();
      this.composer.renderTarget2?.depthTexture?.dispose();
      this.composer.dispose();
      this.composer = null;
    }
    this.depthFxPass?.dispose();
    this.depthFxPass = null;
    this.bloomPass?.dispose();
    this.bloomPass = null;
    this.uberPostPass?.dispose();
    this.uberPostPass = null;
    this.composerHasDepth = false;
    this.composerBaseIsRgba8 = false;
    this.lastComposerPhysW = 0;
    this.lastComposerPhysH = 0;
    this.lastComposerDpr = 0;
    this.lastBlurPassRef = null;
    this._blurAnchorUniforms.length = 0;
  }

  private syncSceneExtraLights() {
    const l = this.advancedRender.lighting;
    const wantFill = Boolean(l.fillEnabled && l.fillIntensity > 0.005);
    if (wantFill) {
      if (!this.fillLight.parent) this.scene.add(this.fillLight);
    } else if (this.fillLight.parent) {
      this.scene.remove(this.fillLight);
    }

    const wantPoint = Boolean(l.pointEnabled && l.pointIntensity > 0.005);
    if (wantPoint) {
      if (!this.pointLight.parent) this.scene.add(this.pointLight);
    } else if (this.pointLight.parent) {
      this.scene.remove(this.pointLight);
    }

    const wantSpot = Boolean(l.spotEnabled && l.spotIntensity > 0.005);
    if (wantSpot) {
      if (!this.spotLight.parent) this.scene.add(this.spotLight);
      if (!this.spotLight.target.parent) this.scene.add(this.spotLight.target);
    } else {
      if (this.spotLight.parent) this.scene.remove(this.spotLight);
      if (this.spotLight.target.parent) this.scene.remove(this.spotLight.target);
    }
  }

  private ensureHdBlitQuad(): FullScreenQuad {
    if (!this.hdBlitMat) {
      this.hdBlitMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          varying vec2 vUv;
          void main() {
            gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0);
          }
        `,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
    }
    if (!this.hdBlitQuad) {
      this.hdBlitQuad = new FullScreenQuad(this.hdBlitMat);
    }
    return this.hdBlitQuad;
  }

  private ensureComposer() {
    if (this.isSoftwareGl) return;
    if (!this.needsAnyPostFX() && !this.isHdOutlineOverlayActive()) return;

    const wantsDepth = this.needsPostFXDepthTexture();
    const wantsPrecision = this.advancedRender.quality.postFxPrecision;
    if (
      this.composer &&
      (this.composerHasDepth !== wantsDepth || this.composerPrecision !== wantsPrecision)
    ) {
      this.disposeComposer();
    }

    if (this.composer) {
      this.syncPostPassUniforms();
      return;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = this.isExportRecording ? this.renderer.getPixelRatio() : this.computeScenePixelRatio();
    const physW = Math.max(1, Math.round(w * dpr));
    const physH = Math.max(1, Math.round(h * dpr));

    const rtType = wantsPrecision === 'fast_rgba8' ? THREE.UnsignedByteType : THREE.HalfFloatType;
    const baseRt = new THREE.WebGLRenderTarget(physW, physH, {
      type: rtType,
      samples: wantsDepth ? 0 : !this.isMobileDevice && this.renderer.capabilities.isWebGL2 ? 4 : 0,
    });
    if (wantsDepth) {
      const dt1 = new THREE.DepthTexture(physW, physH);
      dt1.type = THREE.UnsignedIntType;
      dt1.minFilter = THREE.NearestFilter;
      dt1.magFilter = THREE.NearestFilter;
      baseRt.depthTexture = dt1;
    }

    const composer = new EffectComposer(this.renderer, baseRt);
    // Only renderTarget1 receives the scene RenderPass depth buffer; skip redundant 2nd DepthTexture on mobile TBDR GPUs.
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);

    composer.addPass(new RenderPass(this.scene, this.camera));

    const depthFx = new MobileDepthFXPass(physW, physH);
    depthFx.setMinClampBypass(this.engineOptimizer.postFxMinClampBypass);
    composer.addPass(depthFx);

    const wantFast3Mip = Boolean(this.helioFastPath.enabled && this.helioFastPath.bloomFast3MipChain);
    const bloom = new DualKawaseBloomPass(
      physW,
      physH,
      THREE.MathUtils.clamp(this.experimentalSettings.bloomIntensity, 0, 2.5),
      this.experimentalSettings.bloomRadius,
      this.experimentalSettings.bloomThreshold,
      this.isMobileDevice,
      wantFast3Mip
    );
    bloom.setMinClampBypass(this.engineOptimizer.postFxMinClampBypass);
    bloom.setFastBloomConfig(
      this.helioFastPath.enabled ? this.helioFastPath.bloomMipScale : this.isMobileDevice ? 0.36 : 0.5,
      wantFast3Mip
    );
    composer.addPass(bloom);

    const uber = new UberPostPass(physW, physH);
    uber.uniforms.tBloomTight.value = bloom.tightTexture;
    uber.uniforms.tBloomWide.value = bloom.wideTexture;
    uber.uniforms.tDepthFx.value = depthFx.texture;
    composer.addPass(uber);

    this.composer = composer;
    this.composerHasDepth = wantsDepth;
    this.composerBaseIsRgba8 = rtType === THREE.UnsignedByteType;
    this.composerPrecision = wantsPrecision;
    this.depthFxPass = depthFx;
    this.bloomPass = bloom;
    this.uberPostPass = uber;
    this.syncPostPassUniforms();
  }

  private bodyPartToCode(part?: string): number {
    if (part === 'chest') return 1;
    if (part === 'ass') return 2;
    if (part === 'thighs') return 3;
    if (part === 'head') return 4;
    return 0;
  }

  private renderScopeMask() {
    if (this.isSoftwareGl) return;
    if (
      this.engineOptimizer.scopeMaskHalfRate &&
      this.scopeMaskRenderedOnce &&
      (this.scopeMaskParity++ & 1) === 1 &&
      this.scopeMaskTarget
    ) {
      if (this.bloomPass) {
        this.bloomPass.highPassUniforms.tScopeMask.value = this.scopeMaskTarget.texture;
      }
      if (this.uberPostPass) {
        this.uberPostPass.uniforms.tScopeMask.value = this.scopeMaskTarget.texture;
      }
      return;
    }

    const w = this.lastViewportW || this.container.clientWidth || window.innerWidth;
    const h = this.lastViewportH || this.container.clientHeight || window.innerHeight;
    const dpr = this.isExportRecording ? this.renderer.getPixelRatio() : this.computeScenePixelRatio();
    const maskRt = this.ensureScopeMaskTarget(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)));
    this.scopeMaskRenderedOnce = true;
    if (this.bloomPass) {
      this.bloomPass.highPassUniforms.tScopeMask.value = maskRt.texture;
    }
    if (this.uberPostPass) {
      this.uberPostPass.uniforms.tScopeMask.value = maskRt.texture;
    }
    const exp = this.experimentalSettings;
    const prevRt = this.renderer.getRenderTarget();
    const prevBg = this.scene.background;
    const prevFog = this.scene.fog;
    const prevAutoClear = this.renderer.autoClear;
    const prevClearAlpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(_prevClearColTmp);

    const prevGrid = this.gridHelper.visible;
    const prevAxes = this.axesHelper.visible;
    const prevRing = this.activeCharRing.visible;
    const prevStageVis = this.stageBuilder.stageGroup.visible;
    const prevKawaiiVis = this.kawaiiStage.getStageGroup().visible;

    const charCount = this.characters.length;
    const charStates = this.scopeStateScratch;
    while (charStates.length < charCount) {
      charStates.push({
        slot: this.characters[charStates.length],
        rootVis: true,
        shadowVis: false,
        skelVis: false,
        outlineVis: [],
      });
    }
    charStates.length = charCount;
    for (let i = 0; i < charCount; i++) {
      const s = this.characters[i];
      const cs = charStates[i];
      cs.slot = s;
      cs.rootVis = s.model.root.visible;
      cs.shadowVis = s.contactShadow.visible;
      cs.skelVis = s.skeletonHelper ? s.skeletonHelper.visible : false;
      cs.outlineVis.length = s.outlineMeshes.length;
      for (let oi = 0; oi < s.outlineMeshes.length; oi++) {
        cs.outlineVis[oi] = s.outlineMeshes[oi].outline.visible;
      }
    }

    const bloomPart = this.bodyPartToCode(exp.bloomBodyPart);
    const blurPart = this.bodyPartToCode(exp.motionBlurBodyPart);

    try {
      this.scene.background = null;
      this.scene.fog = null;
      this.gridHelper.visible = false;
      this.axesHelper.visible = false;
      this.activeCharRing.visible = false;
      this.stageBuilder.setDepthMaskOverlayHidden(true);

      this.renderer.setRenderTarget(this.scopeMaskTarget);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.autoClear = false;
      this.renderer.clear(true, true, false);

      for (let i = 0; i < charCount; i++) {
        const cs = charStates[i];
        cs.slot.model.root.visible = false;
        cs.slot.contactShadow.visible = false;
        if (cs.slot.skeletonHelper) cs.slot.skeletonHelper.visible = false;
        for (let oi = 0; oi < cs.slot.outlineMeshes.length; oi++) {
          cs.slot.outlineMeshes[oi].outline.visible = false;
        }
      }
      if (prevStageVis || prevKawaiiVis) {
        this.renderer.state.buffers.color.setMask(false);
        this.renderer.state.buffers.color.setLocked(true);
        this.renderer.render(this.scene, this.camera);
        this.renderer.state.buffers.color.setLocked(false);
        this.renderer.state.buffers.color.setMask(true);
      }

      this.stageBuilder.stageGroup.visible = false;
      this.kawaiiStage.getStageGroup().visible = false;
      for (let i = 0; i < charCount; i++) {
        const cs = charStates[i];
        cs.slot.model.root.visible = cs.rootVis;
        cs.slot.uniforms.uMaskOutputMode.value = 1.0;
        cs.slot.uniforms.uMaskBodyParts.value.set(bloomPart, blurPart);
      }
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.renderer.state.buffers.color.setLocked(false);
      this.renderer.state.buffers.color.setMask(true);
      this.stageBuilder.stageGroup.visible = prevStageVis;
      this.kawaiiStage.getStageGroup().visible = prevKawaiiVis;
      this.stageBuilder.setDepthMaskOverlayHidden(false);
      for (let i = 0; i < charCount; i++) {
        const cs = charStates[i];
        cs.slot.uniforms.uMaskOutputMode.value = 0.0;
        cs.slot.model.root.visible = cs.rootVis;
        cs.slot.contactShadow.visible = cs.shadowVis;
        if (cs.slot.skeletonHelper) cs.slot.skeletonHelper.visible = cs.skelVis;
        for (let oi = 0; oi < cs.slot.outlineMeshes.length; oi++) {
          cs.slot.outlineMeshes[oi].outline.visible = cs.outlineVis[oi] ?? true;
        }
      }
      this.gridHelper.visible = prevGrid;
      this.axesHelper.visible = prevAxes;
      this.activeCharRing.visible = prevRing;
      this.scene.background = prevBg;
      this.scene.fog = prevFog;
      this.renderer.setClearColor(_prevClearColTmp, prevClearAlpha);
      this.renderer.autoClear = prevAutoClear;
      this.renderer.setRenderTarget(prevRt);
    }
  }

  private syncPostPassUniforms() {
    const exp = this.experimentalSettings;
    const cg = this.advancedRender.colorGrading;
    const dfx = this.advancedRender.depthFx;
    const stageALBloom = this.hasStageAutoLuminousBloom();
    const userBloomOn = exp.bloomEnabled && !this.isSoftwareGl;
    const bloomEnabled = userBloomOn || stageALBloom;
    const al = this.stageConfig.stageAutoLuminous ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG;
    const alIntensity = al.intensity ?? 1.85;
    const alBloomBoost = THREE.MathUtils.clamp(al.stageBloomBoost ?? 1.35, 0.2, 3.5);
    const alBloomSpread = THREE.MathUtils.clamp(al.stageBloomSpread ?? 0.82, 0.1, 1.5);
    const alAntiWhite = THREE.MathUtils.clamp(al.antiWhitePreserve ?? 0.90, 0, 1);
    const alSat = THREE.MathUtils.clamp(al.saturation ?? 1.32, 0.5, 2.5);
    const bloomStrength = userBloomOn
      ? THREE.MathUtils.clamp(exp.bloomIntensity, 0, 2.5)
      : THREE.MathUtils.clamp(alIntensity * 0.56 * alBloomBoost, 0.28, 2.1);
    const scatter = userBloomOn ? THREE.MathUtils.clamp(exp.bloomScatterMix, 0, 1) : 0.56;
    const clampVal = userBloomOn ? THREE.MathUtils.clamp(exp.bloomClamp, 0.5, 5.0) : 2.9;
    const hdrScale = Math.max(1.5, Math.min(2.9, clampVal * 0.85));
    _bloomTintTmp.set(exp.bloomTint || '#66f7ff');
    const tintMix = userBloomOn ? THREE.MathUtils.clamp(exp.bloomTintMix, 0, 1) : 0.0;

    if (this.depthFxPass) {
      const dfxActive = !this.isSoftwareGl && (dfx.ssaoEnabled || dfx.ssrEnabled);
      this.depthFxPass.enabled = dfxActive;
      const du = this.depthFxPass.uniforms;
      du.uCameraNear.value = this.camera.near;
      du.uCameraFar.value = this.camera.far;
      du.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
      du.uAspect.value = Math.max(0.25, this.camera.aspect);
      du.uSsaoEnabled.value = dfx.ssaoEnabled ? 1.0 : 0.0;
      du.uSsaoIntensity.value = dfx.ssaoIntensity;
      du.uSsaoRadius.value = dfx.ssaoRadius;
      du.uSsaoBias.value = dfx.ssaoBias;
      du.uSsrEnabled.value = dfx.ssrEnabled ? 1.0 : 0.0;
      du.uSsrIntensity.value = dfx.ssrIntensity;
      du.uSsrMaxSteps.value = dfx.ssrMaxSteps;
      du.uSsrRoughnessCutoff.value = dfx.ssrRoughnessCutoff;
      du.uSsrEdgeFade.value = dfx.ssrEdgeFade;
    }

    if (this.bloomPass) {
      const stageTargetActive =
        stageALBloom && (!userBloomOn || exp.bloomTarget === 'scene' || exp.bloomTarget === 'stage_floor');
      const spreadScale = THREE.MathUtils.clamp(alBloomSpread / 0.68, 0.25, 1.9);
      this.bloomPass.enabled = bloomEnabled;
      this.bloomPass.strength = bloomStrength;
      this.bloomPass.radius = userBloomOn
        ? stageTargetActive
          ? THREE.MathUtils.clamp(exp.bloomRadius * (0.55 + 0.45 * spreadScale), 0.05, 1.35)
          : THREE.MathUtils.clamp(exp.bloomRadius, 0.05, 1.2)
        : Math.max(0.55, Math.min(1.45, alBloomSpread * 1.18));
      this.bloomPass.threshold = userBloomOn
        ? THREE.MathUtils.clamp(exp.bloomThreshold, 0.05, 0.98)
        : this.composerBaseIsRgba8
          ? 0.42
          : 0.46;
      this.bloomPass.scatterMix = scatter;
      this.bloomPass.tintColor.copy(_bloomTintTmp);
      this.bloomPass.tintMix = tintMix;

      const hp = this.bloomPass.highPassUniforms;
      if (hp.uSoftKnee) hp.uSoftKnee.value = userBloomOn ? THREE.MathUtils.clamp(exp.bloomSoftKnee, 0, 1) : 0.45;
      if (hp.uClamp) hp.uClamp.value = clampVal;
      if (hp.uHdrScale) hp.uHdrScale.value = hdrScale;
      if (hp.uSaturation) {
        hp.uSaturation.value = userBloomOn
          ? stageTargetActive
            ? THREE.MathUtils.clamp(exp.bloomSaturation * THREE.MathUtils.lerp(1.0, alSat / 1.18, 0.35), 0.2, 2.2)
            : THREE.MathUtils.clamp(exp.bloomSaturation, 0.2, 2.2)
          : THREE.MathUtils.clamp(alSat * 1.15, 0.5, 2.2);
      }
      if (hp.uAntiWhitePreserve) {
        hp.uAntiWhitePreserve.value = stageALBloom ? alAntiWhite : Math.max(0.55, alAntiWhite * 0.8);
      }
      if (hp.uFloorBoost) hp.uFloorBoost.value = userBloomOn ? THREE.MathUtils.clamp(exp.bloomFloorReaction, 0, 2.5) : 1.0;
      if (hp.uSkinPreserve) hp.uSkinPreserve.value = userBloomOn ? THREE.MathUtils.clamp(exp.bloomModelPreserve, 0, 1) : 0.75;
      if (hp.uAllowStageALBloom) hp.uAllowStageALBloom.value = stageALBloom ? 1.0 : 0.0;
      if (hp.uStageBloomBoost) hp.uStageBloomBoost.value = stageALBloom ? alBloomBoost : 1.0;
      if (hp.uBaseIsRgba8) hp.uBaseIsRgba8.value = this.composerBaseIsRgba8 ? 1.0 : 0.0;
      if (hp.uScopeMode) {
        if (!userBloomOn && stageALBloom) {
          hp.uScopeMode.value = 0;
        } else {
          const bt = exp.bloomTarget;
          hp.uScopeMode.value = bt === 'model' ? 1 : bt === 'body_part' ? 2 : bt === 'stage_floor' ? 3 : 0;
        }
      }
      if (hp.tScopeMask && this.scopeMaskTarget) {
        hp.tScopeMask.value = this.scopeMaskTarget.texture;
      }
    }

    if (this.uberPostPass) {
      const u = this.uberPostPass.uniforms;
      u.uCameraNear.value = this.camera.near;
      u.uCameraFar.value = this.camera.far;
      u.uBloomEnabled.value = bloomEnabled ? 1.0 : 0.0;
      u.uBloomStrength.value = bloomStrength;
      u.uScatterMix.value = scatter;
      (u.uBloomTint.value as THREE.Color).copy(_bloomTintTmp);
      u.uBloomTintMix.value = tintMix;
      u.uHdrScale.value = hdrScale;
      if (u.uHighlightChromaPreserve) {
        u.uHighlightChromaPreserve.value = stageALBloom ? Math.max(0.55, alAntiWhite) : 0.45;
      }
      u.uToneMappingExposure.value =
        this.shaderId === 'wet_clearcoat' ? WET_COAT_LIGHTING_DEFAULTS.toneMappingExposure : cg.exposure;
      u.uColorGradingEnabled.value = cg.colorGradingEnabled ? 1.0 : 0.0;
      u.uColorTemp.value = cg.temperature;
      u.uColorTint.value = cg.tint;
      u.uColorSat.value = cg.saturation;
      u.uColorVibrance.value = cg.vibrance;
      u.uColorContrast.value = cg.contrast;
      u.uShadowLift.value = cg.shadowLift;
      u.uHighlightGain.value = cg.highlightGain;
      u.uColorGamma.value = cg.gamma;
      u.uVignetteEnabled.value = cg.vignetteEnabled ? 1.0 : 0.0;
      u.uVignetteIntensity.value = cg.vignetteIntensity;
      u.uVignetteSmoothness.value = cg.vignetteSmoothness;
      u.uVignetteRoundness.value = cg.vignetteRoundness;
      u.uDofEnabled.value = !this.isSoftwareGl && dfx.dofEnabled ? 1.0 : 0.0;
      u.uDofFocusDist.value = dfx.dofFocusDistance;
      u.uDofFocalRange.value = dfx.dofFocalRange;
      u.uDofBlurStrength.value = dfx.dofBlurStrength;
      u.uDofBokehEdge.value = dfx.dofBokehEdge;
      u.uSsaoEnabled.value = !this.isSoftwareGl && dfx.ssaoEnabled ? 1.0 : 0.0;
      u.uSsrEnabled.value = !this.isSoftwareGl && dfx.ssrEnabled ? 1.0 : 0.0;
      if (this.depthFxPass) {
        u.tDepthFx.value = this.depthFxPass.texture;
      }
      u.uMotionBlurEnabled.value = exp.motionBlurEnabled && !this.isSoftwareGl ? 1.0 : 0.0;
      u.uMotionBlurStrength.value = THREE.MathUtils.clamp(exp.motionBlurStrength ?? 0.9, 0.05, 2.5);
      const t = exp.motionBlurTarget;
      u.uBlurScopeMode.value = t === 'model' ? 1 : t === 'body_part' ? 2 : t === 'stage_floor' ? 3 : 0;
      u.uBlurModelReact.value = THREE.MathUtils.clamp(exp.motionBlurModelReact ?? 1.55, 0, 3.0);
      u.uBlurCameraReact.value = THREE.MathUtils.clamp(exp.motionBlurCameraReact ?? 0.65, 0, 2.0);
      u.uBlurShutterAngle.value = THREE.MathUtils.clamp(exp.motionBlurShutterAngle ?? 0.78, 0, 1.0);
      u.uBlurTrailBleed.value = THREE.MathUtils.clamp(exp.motionBlurTrailBleed ?? 0.5, 0, 1.0);
      u.uBlurMaxRadius.value = THREE.MathUtils.clamp(exp.motionBlurMaxRadius ?? 0.036, 0.008, 0.08);
      u.uBlurThreshold.value = THREE.MathUtils.clamp(exp.motionBlurThreshold ?? 0.0012, 0, 0.015);
      u.uBlurLimbFalloff.value = THREE.MathUtils.clamp(exp.motionBlurLimbFalloff ?? 0.26, 0.1, 0.65);
      u.uBlurTrailFade.value = THREE.MathUtils.clamp(exp.motionBlurTrailFade ?? 0.55, 0, 1.0);
      u.uBlurEdgeProtect.value = THREE.MathUtils.clamp(exp.motionBlurEdgeProtect ?? 0.55, 0, 1.0);
      const reqSamples = Math.round(THREE.MathUtils.clamp(exp.motionBlurSamples ?? 6, 4, 8));
      u.uBlurSamples.value =
        this.isMobileDevice && this.performanceMode === 'helio_60fps' ? Math.min(6, reqSamples) : reqSamples;
      u.uEdgeAaEnabled.value =
        this.advancedRender.quality.presetId === 'low_battery' ||
        (this.isMobileDevice && this.performanceMode !== 'native_max')
          ? 0.0
          : 1.0;
      u.uMobileFast.value = this.isMobileDevice ? 1.0 : 0.0;
      if (this.bloomPass) {
        this.bloomPass.setFastBloomConfig(
          this.helioFastPath.enabled ? this.helioFastPath.bloomMipScale : this.isMobileDevice ? 0.36 : 0.5,
          Boolean(this.helioFastPath.enabled && this.helioFastPath.bloomFast3MipChain)
        );
        u.tBloomTight.value = this.bloomPass.tightTexture;
        u.tBloomWide.value = this.bloomPass.wideTexture;
      }
      if (this.scopeMaskTarget) {
        u.tScopeMask.value = this.scopeMaskTarget.texture;
      }
    }
  }

  setPerformanceMode(mode: PerformanceMode) {
    this.performanceMode = mode;
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    if (mode === 'helio_60fps') {
      this.dynamicDprScale = this.isMobileDevice ? Math.min(nativeDpr, 1.05) : Math.min(nativeDpr, 1.75);
    }
    this.dprStepUpStableWindows = 0;
    this.pacerCadenceMisses = 0;
    const isHelioMobile = mode === 'helio_60fps' && this.isMobileDevice;
    this.kawaiiStage.setHelioPerfMode(isHelioMobile);
    this.syncTrioOptimizationBudget();
    if (!this.isExportRecording) {
      this.renderer.setPixelRatio(this.computeTargetPixelRatio());
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      this.syncComposerSize();
    }
    this.shadowDirty = true;
    this.wakeLoop();
  }

  private applyResolutionResizeNow() {
    if (this.disposed) return;
    this.syncTrioOptimizationBudget();
    if (!this.isExportRecording) {
      this.renderer.setPixelRatio(this.computeTargetPixelRatio());
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      this.syncComposerSize();
    }
    this.shadowDirty = true;
    this.wakeLoop();
    this.callbacks.onStatsUpdate?.(this.getRenderStats());
  }

  private scheduleResolutionResize() {
    if (this.resolutionResizeRafId !== 0 || this.disposed) return;
    this.resolutionResizeRafId = requestAnimationFrame(() => {
      this.resolutionResizeRafId = 0;
      this.applyResolutionResizeNow();
    });
  }

  setCustomResolution(scale: number, fps: number) {
    const nextScale = THREE.MathUtils.clamp(scale, 0.08, 3.0);
    this.customResolutionScale = nextScale;
    this.customTargetFps = THREE.MathUtils.clamp(Math.round(fps), 15, 120);
    this.customDynamicMultiplier = 1.0;
    this.customDynStepUpWindows = 0;
    if (this.resolutionPreset === 'custom') {
      this.lastRenderPacingMs = 0;
      this.lastRenderedTimestampMs = 0;
      this.pacerCadenceMisses = 0;
      this.dprStepUpStableWindows = 0;
      this.scheduleResolutionResize();
    }
  }

  setResolutionPreset(preset: ResolutionPreset) {
    if (this.resolutionResizeRafId !== 0) {
      cancelAnimationFrame(this.resolutionResizeRafId);
      this.resolutionResizeRafId = 0;
    }
    this.resolutionPreset = preset;
    this.lastRenderPacingMs = 0;
    this.lastRenderedTimestampMs = 0;
    this.pacerCadenceMisses = 0;
    this.dprStepUpStableWindows = 0;
    this.customDynamicMultiplier = 1.0;
    this.customDynStepUpWindows = 0;
    this.applyResolutionResizeNow();
  }

  private syncStageModeEngines(forceBackdropRefresh = false) {
    const hasImported = this.stageBuilder.hasImportedStage();
    const isKawaii = (this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360';
    const isHelioMobile = this.performanceMode === 'helio_60fps' && this.isMobileDevice;
    const visibleCount = Math.max(1, this.getVisibleCharacterCount());
    this.kawaiiStage.setHelioPerfMode(isHelioMobile);
    this.kawaiiStage.setModelLoadTier(visibleCount);
    this.kawaiiStage.setSceneFogEnabled(this.fogEnabled);
    this.kawaiiStage.setStageFloorFog(this.stageConfig.kawaiiFloorFog ?? true);

    if (hasImported) {
      const al = this.stageConfig.stageAutoLuminous ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG;
      const allowSky = Boolean(al.allowSkyOverlay);
      const allowParticles = Boolean(al.allowParticleOverlay);
      const allowFloorFog = Boolean(al.allowFloorFogOverlay);
      const anyOverlay = allowSky || allowParticles || allowFloorFog;
      const stageFloorY = al.stageOffsetY ?? 0;

      this.kawaiiStage.setActive(false);
      if (anyOverlay) {
        const targetBackdrop = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
        const normalizedTarget = this.kawaiiStage.normalizeBackdrop(targetBackdrop);
        this.kawaiiStage.currentBackdrop = normalizedTarget;
        this.kawaiiStage.setCustomStageOverlayMode(
          true,
          allowSky,
          allowParticles,
          allowFloorFog,
          stageFloorY
        );
        this.kawaiiStage.setStageProperties(this.stageConfig.kawaiiProperties ?? DEFAULT_STAGE_PROPERTIES);
      } else {
        this.kawaiiStage.setCustomStageOverlayMode(false, false, false, false, 0);
      }

      this.stageBuilder.stageGroup.visible = false;
      this.gridHelper.visible = false;
      this.stageBuilder.importedStageGroup.visible = true;
      if (al.preserveOriginalColors !== false && !allowSky) {
        this.scene.fog = null;
      }
      this.syncStageFloorReflectionFrame();
      return;
    }

    this.kawaiiStage.setCustomStageOverlayMode(false, false, false, false, 0);
    if (isKawaii) {
      this.stageBuilder.stageGroup.visible = false;
      this.gridHelper.visible = false;
      const targetBackdrop = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
      const normalizedTarget = this.kawaiiStage.normalizeBackdrop(targetBackdrop);
      if (forceBackdropRefresh || this.kawaiiStage.currentBackdrop !== normalizedTarget || !this.kawaiiStage.getStageGroup().visible && normalizedTarget !== 'nothing_at_all') {
        this.kawaiiStage.setActive(true);
        this.kawaiiStage.setBackdrop(normalizedTarget);
      } else {
        this.kawaiiStage.setActive(true);
      }
      this.kawaiiStage.setStageProperties(this.stageConfig.kawaiiProperties ?? DEFAULT_STAGE_PROPERTIES);
    } else {
      this.kawaiiStage.setActive(false);
      this.stageBuilder.applyConfig(
        this.stageConfig,
        this.crowdConfig,
        isHelioMobile,
        visibleCount
      );
      this.applyModularBackdrop(this.currentBackdrop);
    }
    this.syncStageFloorReflectionFrame();
  }

  private readonly _reflFocusXZ = { x: 0, z: 0 };
  private readonly _savedMirrorVis = {
    ring: false,
    shadows: [] as boolean[],
    outlines: [] as boolean[][],
  };

  private readonly handleBeforeMirrorRender = () => {
    this._savedMirrorVis.ring = this.activeCharRing.visible;
    this.activeCharRing.visible = false;
    const mirrorFast = this.helioFastPath.enabled && this.helioFastPath.mirrorFastShaderPass;
    this.stageBuilder.setMirrorFastPass(mirrorFast);
    if (this.helioFastPath.enabled && this.helioFastPath.mirrorHideParticlesAndFx) {
      this._mirrorFxHiddenActive = true;
      this.kawaiiStage.setMirrorFxHidden(true);
    } else {
      this._mirrorFxHiddenActive = false;
    }
    for (let i = 0; i < this.characters.length; i++) {
      const ch = this.characters[i];
      ch.uniforms.uMirrorFastPass.value = mirrorFast ? 1.0 : 0.0;
      this._savedMirrorVis.shadows[i] = ch.contactShadow.visible;
      ch.contactShadow.visible = false;
      const savedOut = this._savedMirrorVis.outlines[i] ?? (this._savedMirrorVis.outlines[i] = []);
      savedOut.length = ch.outlineMeshes.length;
      for (let oi = 0; oi < ch.outlineMeshes.length; oi++) {
        savedOut[oi] = ch.outlineMeshes[oi].outline.visible;
        ch.outlineMeshes[oi].outline.visible = false;
      }
    }
  };

  private readonly handleAfterMirrorRender = () => {
    this.activeCharRing.visible = this._savedMirrorVis.ring;
    this.stageBuilder.setMirrorFastPass(false);
    if (this._mirrorFxHiddenActive) {
      this.kawaiiStage.setMirrorFxHidden(false);
      this._mirrorFxHiddenActive = false;
    }
    for (let i = 0; i < this.characters.length; i++) {
      const ch = this.characters[i];
      ch.uniforms.uMirrorFastPass.value = 0.0;
      if (this._savedMirrorVis.shadows[i] !== undefined) {
        ch.contactShadow.visible = this._savedMirrorVis.shadows[i];
      }
      const savedOut = this._savedMirrorVis.outlines[i];
      if (savedOut) {
        for (let oi = 0; oi < ch.outlineMeshes.length; oi++) {
          if (savedOut[oi] !== undefined) {
            ch.outlineMeshes[oi].outline.visible = savedOut[oi];
          }
        }
      }
    }
  };

  private syncStageFloorReflectionFrame() {
    const focusChar = this.activeCharacter;
    this._reflFocusXZ.x = focusChar?.posX ?? 0;
    this._reflFocusXZ.z = focusChar?.posZ ?? 0;
    const vw = this.lastViewportW || window.innerWidth || 1;
    const vh = this.lastViewportH || window.innerHeight || 1;
    this.stageBuilder.syncStageFloorReflection(
      this.stageConfig.floorReflection,
      this.stageConfig,
      this._reflFocusXZ,
      this.handleBeforeMirrorRender,
      this.handleAfterMirrorRender,
      vw / Math.max(1, vh)
    );
  }

  setStageConfig(cfg: StageAdvancedConfig) {
    const prevMode = this.stageConfig.stageMode ?? 'kawaii360';
    const prevKawaiiBg = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
    const prevAl = this.stageConfig.stageAutoLuminous;
    const prevProp = this.stageConfig.stagePropTransform;
    const prevTvMode = this.stageConfig.tvScreenMode ?? 'live';
    const prevTvFit = this.stageConfig.tvScreenFit ?? 'cover';
    this.stageConfig = { ...cfg };
    const nextMode = this.stageConfig.stageMode ?? 'kawaii360';
    const nextKawaiiBg = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
    const nextAl = this.stageConfig.stageAutoLuminous;
    const nextProp = this.stageConfig.stagePropTransform;
    const nextTvMode = this.stageConfig.tvScreenMode ?? 'live';
    const nextTvFit = this.stageConfig.tvScreenFit ?? 'cover';
    this.syncStageModeEngines(prevMode !== nextMode || prevKawaiiBg !== nextKawaiiBg);
    if (prevTvMode !== nextTvMode || prevTvFit !== nextTvFit) {
      if (nextTvMode === 'original') {
        this.releaseScreenCaptureTexture();
      } else if (prevTvMode !== nextTvMode) {
        this.screenCaptureHasValidFrame = false;
      }
      this.syncLiveScreenMaterials();
    }
    if (
      this.stageBuilder.hasImportedStage() &&
      ((nextAl &&
        (!prevAl ||
          prevAl.stageOffsetY !== nextAl.stageOffsetY ||
          prevAl.stageScale !== nextAl.stageScale ||
          prevAl.autoGroundStairs !== nextAl.autoGroundStairs ||
          prevAl.stairMaxClimb !== nextAl.stairMaxClimb ||
          prevAl.objectLuminousEnabled !== nextAl.objectLuminousEnabled ||
          prevAl.objectLuminousTarget !== nextAl.objectLuminousTarget)) ||
        prevProp !== nextProp)
    ) {
      this.stageBuilder.updateImportedStageFrame(
        this.currentTime,
        nextAl,
        _stgLightDirView,
        _stgLightColor,
        nextProp,
        this.camera.position,
        this.hemiLight.color,
        this.hemiLight.groundColor
      );
      this.stageBuilder.importedStageGroup.updateMatrixWorld(true);
      if (this.liveScreenMaterials.length > 0) {
        this.refreshLiveScreenMaterialList();
      }
      for (const slot of this.characters) {
        this.syncSlotWorldTransform(slot);
      }
    }
    if (!this.isExportRecording) {
      const nextTargetDpr = this.computeTargetPixelRatio();
      if (Math.abs(nextTargetDpr - this.renderer.getPixelRatio()) > 0.01) {
        this.renderer.setPixelRatio(nextTargetDpr);
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this.renderer.setSize(w, h);
        this.syncComposerSize();
      }
    }

    this.ensureComposer();
    this.syncPostPassUniforms();
    this.shadowDirty = true;
    this.wakeLoop();
  }

  setCrowdConfig(cfg: CrowdSilhouetteConfig) {
    this.crowdConfig = { ...cfg };
    this.stageBuilder.applyConfig(
      this.stageConfig,
      this.crowdConfig,
      this.performanceMode === 'helio_60fps' && this.isMobileDevice,
      Math.max(1, this.getVisibleCharacterCount())
    );
    this.wakeLoop();
  }

  setExperimentalSettings(exp: ExperimentalSettings) {
    this.experimentalSettings = { ...exp };
    this.stageBuilder.applyConfig(
      this.stageConfig,
      this.crowdConfig,
      this.performanceMode === 'helio_60fps' && this.isMobileDevice,
      Math.max(1, this.getVisibleCharacterCount())
    );
    this.ensureComposer();
    this.syncPostPassUniforms();
    this.syncAllCharacterShaderVariants();
    this.scopeMaskRenderedOnce = false;
    this.wakeLoop();
  }

  private hasBodyPartMaskActive(): boolean {
    const exp = this.experimentalSettings;
    const needBloomMask =
      exp.bloomEnabled &&
      (exp.bloomTarget === 'body_part' || exp.bloomTarget === 'model' || exp.bloomTarget === 'stage_floor');
    const needBlurMask =
      exp.motionBlurEnabled &&
      (exp.motionBlurTarget === 'body_part' ||
        exp.motionBlurTarget === 'model' ||
        exp.motionBlurTarget === 'stage_floor');
    return !this.isSoftwareGl && (needBloomMask || needBlurMask);
  }

  private syncAllCharacterShaderVariants() {
    const maskActive = this.hasBodyPartMaskActive();
    for (let i = 0; i < this.characters.length; i++) {
      const slot = this.characters[i];
      syncMaterialShaderVariants(slot.model, slot.bodyProportions, maskActive);
      syncAdvancedMaterialVariants(slot.model, this.advancedRender);
    }
  }

  private ensureHdrEnvBaked(enabled: boolean) {
    const forceWetCoatEnv = this.shaderId === 'wet_clearcoat';
    if ((!enabled && !forceWetCoatEnv) || this.isSoftwareGl) {
      this.scene.environment = null;
      return;
    }
    if (!this.hdrEnvTarget) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new RoomEnvironment();
      this.hdrEnvTarget = pmrem.fromScene(envScene, 0.04);
      envScene.dispose();
      pmrem.dispose();
    }
    this.scene.environment = this.hdrEnvTarget.texture;
    this.scene.environmentIntensity = forceWetCoatEnv
      ? WET_COAT_LIGHTING_DEFAULTS.envReflectionIntensity
      : this.advancedRender.lighting.hdrEnvIntensity;
  }

  private applyWetCoatLightingRig() {
    this.ensureHdrEnvBaked(true);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = WET_COAT_LIGHTING_DEFAULTS.toneMappingExposure;
    this.keyLight.intensity = WET_COAT_LIGHTING_DEFAULTS.keyLightIntensity;
    this.hemiLight.intensity = WET_COAT_LIGHTING_DEFAULTS.fillLightIntensity;
    this.rimLight.visible = true;
    this.rimLight.color.set(WET_COAT_LIGHTING_DEFAULTS.rimLightColor);
    this.rimLight.intensity = WET_COAT_LIGHTING_DEFAULTS.rimLightIntensity;
  }

  private applyTextureAnisotropyToSlot(slot: SceneCharacterSlot, aniso: number) {
    const capped = Math.min(Math.max(1, Math.round(aniso)), this.renderer.capabilities.getMaxAnisotropy());
    const seen = new Set<THREE.Texture>();
    slot.model.originalMaterials.forEach((orig) => {
      if (orig.map && !seen.has(orig.map)) {
        seen.add(orig.map);
        orig.map.anisotropy = capped;
        if (!orig.map.userData?.backingReleased) {
          orig.map.needsUpdate = true;
        }
      }
    });
  }

  private resolveOutlineMaterialsForMesh(
    slot: SceneCharacterSlot,
    mesh: THREE.SkinnedMesh,
    createDepthMats = !this.isMobileDevice
  ): {
    mats: THREE.Material | THREE.Material[];
    edgeMats: THREE.MeshBasicMaterial[];
    depthMatsInput: THREE.Material | THREE.Material[];
    depthMats: THREE.MeshBasicMaterial[];
  } {
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const hasMorph = Boolean(mesh.morphTargetDictionary && Object.keys(mesh.morphTargetDictionary).length > 0);
    const edgeColor = new THREE.Color(this.shaderParams.outlineColor || this.advancedRender.toon.outlineColor || '#24192b');
    const sculptOn = !hasDefaultBodyProportions(slot.bodyProportions);
    const edgeMats: THREE.MeshBasicMaterial[] = [];
    const depthMats: THREE.MeshBasicMaterial[] = [];

    for (let i = 0; i < srcMats.length; i++) {
      const src = srcMats[i];
      const meta = src.userData.materialMeta as { edgeSize?: number; index?: number } | undefined;
      const matIdx = typeof src.userData.mmdMaterialIndex === 'number' ? src.userData.mmdMaterialIndex : meta?.index ?? i;
      const edgeSize = meta && typeof meta.edgeSize === 'number' ? meta.edgeSize : 0.85;
      const role = (src.userData.materialRole as MaterialRole | undefined) ?? 'cloth';
      const inTorso = src.userData.inTorsoZone !== false;
      const isCloth = src.userData.isClothShell === true || role === 'cloth' || role === 'accessory';
      const roleIdx = materialRoleToIndex(role);

      const eMat = createOutlineShaderMaterial(
        slot.uniforms,
        inTorso,
        hasMorph,
        isCloth,
        Math.max(0.2, edgeSize),
        edgeColor,
        roleIdx
      );
      eMat.userData.sculptActive = sculptOn;
      const ov = slot.materialOverrides.get(matIdx);
      const ovW = ov ? ov.outlineWeight : 1.0;
      const srcAlphaTestVal = (src as THREE.MeshStandardMaterial).alphaTest ?? 0;
      const allowEdge =
        src.visible &&
        !src.transparent &&
        srcAlphaTestVal <= 0.1 &&
        src.opacity > 0.5 &&
        role !== 'eye' &&
        (meta?.edgeSize === undefined || meta.edgeSize > 0.005);
      eMat.visible = allowEdge;
      const es = eMat.userData.edgeScale as THREE.Vector4;
      es.y = allowEdge ? ovW : 0.0;
      es.z = roleIdx;
      edgeMats.push(eMat);

      if (createDepthMats) {
        const stdSrc = src as THREE.MeshStandardMaterial;
        const srcTex = stdSrc.map ?? null;
        const srcAlphaTest = typeof stdSrc.alphaTest === 'number' ? stdSrc.alphaTest : 0;
        const dMat = createHDDepthOccluderMaterial(
          slot.uniforms,
          inTorso,
          hasMorph,
          isCloth,
          srcTex,
          srcAlphaTest,
          src.side
        );
        dMat.userData.sculptActive = sculptOn;
        dMat.visible = src.visible && (!src.transparent || src.depthWrite);
        depthMats.push(dMat);
      }
    }

    return {
      mats: Array.isArray(mesh.material) ? edgeMats : edgeMats[0],
      edgeMats,
      depthMatsInput: Array.isArray(mesh.material) ? depthMats : (depthMats[0] ?? edgeMats[0]),
      depthMats,
    };
  }

  private syncSlotOutlineMeshes(slot: SceneCharacterSlot) {
    const outlinesWanted = this.isOutlinesWanted();

    if (!outlinesWanted) {
      for (const pair of slot.outlineMeshes) {
        pair.outline.visible = false;
        if (pair.depthMesh) pair.depthMesh.visible = false;
      }
      return;
    }

    if (slot.outlineMeshes.length === 0) {
      const createDepth = !this.isMobileDevice;
      for (const mainMesh of slot.model.skinnedMeshes) {
        const { mats, edgeMats, depthMatsInput, depthMats } = this.resolveOutlineMaterialsForMesh(
          slot,
          mainMesh,
          createDepth
        );
        const parentObj = mainMesh.parent || slot.model.root;

        const outlineMesh = new THREE.SkinnedMesh(mainMesh.geometry, mats);
        outlineMesh.name = `${mainMesh.name || 'mmd'}_outline`;
        outlineMesh.castShadow = false;
        outlineMesh.receiveShadow = false;
        outlineMesh.frustumCulled = mainMesh.frustumCulled;
        outlineMesh.matrixAutoUpdate = false;
        outlineMesh.matrixWorldAutoUpdate = false;
        outlineMesh.matrix.copy(mainMesh.matrix);
        outlineMesh.matrixWorld.copy(mainMesh.matrixWorld);
        if (mainMesh.skeleton) {
          outlineMesh.bind(mainMesh.skeleton, mainMesh.bindMatrix);
        }
        outlineMesh.morphTargetDictionary = mainMesh.morphTargetDictionary;
        outlineMesh.morphTargetInfluences = mainMesh.morphTargetInfluences;
        outlineMesh.renderOrder = 2;
        parentObj.add(outlineMesh);

        let depthMesh: THREE.SkinnedMesh | null = null;
        if (createDepth) {
          depthMesh = new THREE.SkinnedMesh(mainMesh.geometry, depthMatsInput);
          depthMesh.name = `${mainMesh.name || 'mmd'}_hddepth`;
          depthMesh.castShadow = false;
          depthMesh.receiveShadow = false;
          depthMesh.frustumCulled = mainMesh.frustumCulled;
          depthMesh.matrixAutoUpdate = false;
          depthMesh.matrixWorldAutoUpdate = false;
          depthMesh.matrix.copy(mainMesh.matrix);
          depthMesh.matrixWorld.copy(mainMesh.matrixWorld);
          if (mainMesh.skeleton) {
            depthMesh.bind(mainMesh.skeleton, mainMesh.bindMatrix);
          }
          depthMesh.morphTargetDictionary = mainMesh.morphTargetDictionary;
          depthMesh.morphTargetInfluences = mainMesh.morphTargetInfluences;
          depthMesh.renderOrder = 1;
          depthMesh.visible = false;
          parentObj.add(depthMesh);
        }

        slot.outlineMeshes.push({ main: mainMesh, outline: outlineMesh, edgeMats, depthMesh, depthMats });
      }
    }

    const sculptOn = !hasDefaultBodyProportions(slot.bodyProportions);
    const edgeColor = this.shaderParams.outlineColor || this.advancedRender.toon.outlineColor || '#24192b';
    for (const pair of slot.outlineMeshes) {
      pair.outline.visible = slot.visible && pair.main.visible;
      pair.outline.matrixWorld.copy(pair.main.matrixWorld);
      if (pair.depthMesh) {
        pair.depthMesh.visible = false;
        pair.depthMesh.matrixWorld.copy(pair.main.matrixWorld);
      }
      const mainMats = Array.isArray(pair.main.material) ? pair.main.material : [pair.main.material];
      for (let i = 0; i < pair.edgeMats.length; i++) {
        const eMat = pair.edgeMats[i];
        const dMat = pair.depthMats[i];
        const mMat = mainMats[i];
        eMat.color.set(edgeColor);
        if (eMat.userData.sculptActive !== sculptOn) {
          eMat.userData.sculptActive = sculptOn;
          eMat.needsUpdate = true;
        }
        if (dMat && dMat.userData.sculptActive !== sculptOn) {
          dMat.userData.sculptActive = sculptOn;
          dMat.needsUpdate = true;
        }
        if (mMat) {
          const meta = mMat.userData.materialMeta as { edgeSize?: number; index?: number } | undefined;
          const matIdx = typeof mMat.userData.mmdMaterialIndex === 'number' ? mMat.userData.mmdMaterialIndex : meta?.index ?? i;
          const role = (mMat.userData.materialRole as MaterialRole | undefined) ?? 'cloth';
          const mAlphaTestVal = (mMat as THREE.MeshStandardMaterial).alphaTest ?? 0;
          const allowEdge =
            mMat.visible &&
            !mMat.transparent &&
            mAlphaTestVal <= 0.1 &&
            mMat.opacity > 0.5 &&
            role !== 'eye' &&
            (meta?.edgeSize === undefined || meta.edgeSize > 0.005);
          eMat.visible = allowEdge;
          const ov = slot.materialOverrides.get(matIdx);
          const es = eMat.userData.edgeScale as THREE.Vector4;
          es.y = allowEdge ? (ov?.outlineWeight ?? 1.0) : 0.0;
          es.z = materialRoleToIndex(role);
          if (dMat) {
            dMat.visible = mMat.visible && (!mMat.transparent || mMat.depthWrite);
            dMat.side = mMat.side;
          }
        }
      }
    }
  }

  setAdvancedRenderConfig(cfg: AdvancedRenderConfig) {
    const clean = sanitizeAdvancedRenderConfig(cfg);
    const prevKeySig = this.prevLightingKeySig;
    this.advancedRender = clean;
    const l = clean.lighting;
    const q = clean.quality;
    const cg = clean.colorGrading;

    const nextKeySig = `${l.keyAzimuthDeg.toFixed(1)}_${l.keyElevationDeg.toFixed(1)}_${l.keyColor}_${l.keyIntensity.toFixed(2)}`;
    const keyChanged = prevKeySig !== '' && prevKeySig !== nextKeySig;
    this.prevLightingKeySig = nextKeySig;

    if (keyChanged || prevKeySig === '') {
      const kAz = THREE.MathUtils.degToRad(l.keyAzimuthDeg);
      const kEl = THREE.MathUtils.degToRad(l.keyElevationDeg);
      const rH = Math.cos(kEl) * 5.4;
      this.keyLight.position.set(Math.sin(kAz) * rH, Math.max(0.6, Math.sin(kEl) * 5.8), Math.cos(kAz) * rH);
      this.keyLight.color.set(l.keyColor);
      this.keyLight.intensity = l.keyIntensity;
      _stgLightDirWorld.set(Math.sin(kAz) * Math.cos(kEl), Math.sin(kEl), Math.cos(kAz) * Math.cos(kEl)).normalize();
      for (const slot of this.characters) {
        slot.uniforms.uLightDir.value.copy(_stgLightDirWorld);
        slot.uniforms.uKeyLightColor.value.set(l.keyColor).multiplyScalar(l.keyIntensity / 1.3);
      }
    }

    const fAz = THREE.MathUtils.degToRad(l.fillAzimuthDeg);
    const fEl = THREE.MathUtils.degToRad(l.fillElevationDeg);
    const frH = Math.cos(fEl) * 4.5;
    this.fillLight.position.set(Math.sin(fAz) * frH, Math.max(0.4, Math.sin(fEl) * 4.8), Math.cos(fAz) * frH);
    this.cachedFillColor.set(l.fillColor);
    this.fillLight.color.copy(this.cachedFillColor);
    this.fillLight.intensity = l.fillEnabled ? l.fillIntensity : 0;

    this.rimLight.color.set(l.rimColor);
    this.rimLight.intensity = 0.0;
    this.rimLight.visible = false;

    this.pointLight.position.set(l.pointPosX, l.pointPosY, l.pointPosZ);
    this.cachedPointColor.set(l.pointColor);
    this.pointLight.color.copy(this.cachedPointColor);
    this.pointLight.intensity = l.pointEnabled ? l.pointIntensity : 0;
    this.pointLight.distance = Math.max(0.5, l.pointRadius);

    this.cachedSpotColor.set(l.spotColor);
    this.spotLight.color.copy(this.cachedSpotColor);
    this.spotLight.intensity = l.spotEnabled ? l.spotIntensity : 0;
    this.spotLight.angle = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(l.spotAngleDeg, 8, 75));
    this.spotLight.penumbra = l.spotPenumbra;
    this.syncSceneExtraLights();

    this.ensureHdrEnvBaked(l.hdrEnvEnabled);

    if (!this.isSoftwareGl) {
      const qRes = q.shadowQuality === 'off' ? 0 : Number(q.shadowQuality);
      const lRes = l.shadowQuality === 'off' ? 0 : Number(l.shadowQuality);
      const effRes = qRes > 0 && lRes > 0 ? Math.min(qRes, lRes) : 0;
      const shouldCastShadow = this.shadowsEnabled && effRes > 0;
      this.keyLight.castShadow = shouldCastShadow;
      this.renderer.shadowMap.enabled = shouldCastShadow;
      if (effRes > 0 && effRes !== this.lastAppliedShadowRes) {
        this.lastAppliedShadowRes = effRes;
        this.keyLight.shadow.mapSize.set(effRes, effRes);
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
        this.shadowDirty = true;
      }
      this.keyLight.shadow.bias = l.shadowBias;
      this.keyLight.shadow.radius = l.shadowSoftness;
    }

    this.renderer.toneMappingExposure = cg.exposure;
    this.renderer.toneMapping = THREE.NoToneMapping;

    if (this.shaderId === 'wet_clearcoat') {
      this.applyWetCoatLightingRig();
    }

    const anisoChanged = q.maxAnisotropy !== this.lastAppliedAnisotropy;
    if (anisoChanged) {
      this.lastAppliedAnisotropy = q.maxAnisotropy;
    }

    const contactOpacity = THREE.MathUtils.clamp(0.55 * l.contactShadowStrength * 1.35, 0, 0.9);
    for (const slot of this.characters) {
      const csMat = slot.contactShadow.material as THREE.MeshBasicMaterial;
      csMat.opacity = contactOpacity;
      slot.contactShadow.visible = this.shadowsEnabled && slot.visible && contactOpacity > 0.01;
      syncAdvancedShaderUniforms(slot.uniforms, clean);
      // Keep unified shader outline params authoritative over legacy toon preset outline values
      slot.uniforms.uOutlineParams.value.set(
        this.shaderParams.outlineWidth ?? 0.85,
        30.0,
        this.shaderId !== 'wet_clearcoat' && this.shaderParams.outlineEnabled !== false ? 1.0 : 0.0,
        0.0
      );
      slot.uniforms.uOutlineAdvB.value.set(
        this.shaderParams.outlineOpacity ?? 0.90,
        this.shaderParams.outlineSoftness ?? 0.35,
        0.52,
        1.05
      );
      slot.uniforms.uOutlineColor.value.set(this.shaderParams.outlineColor || '#24192b');
      syncAdvancedMaterialVariants(slot.model, clean);
      this.syncSlotOutlineMeshes(slot);
      if (anisoChanged) {
        this.applyTextureAnisotropyToSlot(slot, q.maxAnisotropy);
      }
    }

    this.ensureComposer();
    this.syncPostPassUniforms();
    this.shadowDirty = true;
    this.scopeMaskRenderedOnce = false;
    this.wakeLoop();
  }

  getMaterialSlots(charId?: string): MaterialSlotSummary[] {
    const slot = charId
      ? this.characters.find((c) => c.id === charId) ?? this.activeCharacter
      : this.activeCharacter;
    if (!slot) return [];

    const metas = slot.model.materialMetas ?? [];
    const parts = slot.model.parts ?? [];
    const partByMatIdx = new Map<number, (typeof parts)[number]>();
    for (const p of parts) {
      partByMatIdx.set(p.materialIndex, p);
    }

    const matByIdx = new Map<number, THREE.Material>();
    for (const mesh of slot.model.skinnedMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m, idx) => {
        const mIdx = typeof m.userData.mmdMaterialIndex === 'number' ? m.userData.mmdMaterialIndex : idx;
        if (!matByIdx.has(mIdx)) matByIdx.set(mIdx, m);
      });
    }

    const total = Math.max(metas.length, parts.length);
    const out: MaterialSlotSummary[] = [];
    for (let i = 0; i < total; i++) {
      const meta = metas[i];
      const part = partByMatIdx.get(i);
      const mat = matByIdx.get(i);
      const name = part?.name || meta?.name || mat?.name || `Material ${i + 1}`;
      const existing = slot.materialOverrides.get(i);
      const fallbackRole: MaterialRole =
        (mat?.userData.materialRole as MaterialRole | undefined) ??
        part?.materialRole ??
        classifyMaterialRole(meta?.name || name, part?.category || '', meta);
      const ov = existing ?? createDefaultMaterialSlotOverride(i, name, fallbackRole);
      out.push({
        ...ov,
        name,
        category: part?.category ?? 'clothing',
        visible: part ? part.visible : mat ? mat.visible : true,
        hasTexture: Boolean(meta?.hasTexture || (mat as THREE.MeshStandardMaterial | undefined)?.map),
        hasSphereMap: Boolean(meta?.hasSphereMap),
        edgeSize: meta?.edgeSize ?? 0.85,
      });
    }
    return out;
  }

  setMaterialSlotOverride(
    materialIndex: number,
    patch: Partial<MaterialSlotOverride>,
    charId?: string
  ) {
    const slot = charId
      ? this.characters.find((c) => c.id === charId) ?? this.activeCharacter
      : this.activeCharacter;
    if (!slot) return;

    const part = slot.model.parts.find((p) => p.materialIndex === materialIndex);
    const meta = slot.model.materialMetas?.[materialIndex];
    const baseName = part?.name || meta?.name || `Material ${materialIndex + 1}`;
    const existing =
      slot.materialOverrides.get(materialIndex) ??
      createDefaultMaterialSlotOverride(
        materialIndex,
        baseName,
        part?.materialRole ?? classifyMaterialRole(baseName, part?.category || '', meta)
      );
    const next = sanitizeMaterialSlotOverride({ ...existing, ...patch, materialIndex }, existing);
    slot.materialOverrides.set(materialIndex, next);

    for (const mesh of slot.model.skinnedMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        const mIdx = typeof m.userData.mmdMaterialIndex === 'number' ? m.userData.mmdMaterialIndex : i;
        if (mIdx === materialIndex) {
          applyMaterialSlotOverrideToMaterial(m, next);
        }
      }
    }
    if (part) {
      part.materialRole = next.role;
    }
    this.syncSlotOutlineMeshes(slot);
    this.wakeLoop();
  }

  resetMaterialOverrides(charId?: string) {
    const slot = charId
      ? this.characters.find((c) => c.id === charId) ?? this.activeCharacter
      : this.activeCharacter;
    if (!slot) return;

    slot.materialOverrides.clear();
    for (const mesh of slot.model.skinnedMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        const mIdx = typeof m.userData.mmdMaterialIndex === 'number' ? m.userData.mmdMaterialIndex : i;
        const part = slot.model.parts.find((p) => p.materialIndex === mIdx);
        const meta = slot.model.materialMetas?.[mIdx];
        const role = classifyMaterialRole(meta?.name || part?.name || m.name, part?.category || '', meta);
        if (part) part.materialRole = role;
        const def = createDefaultMaterialSlotOverride(mIdx, part?.name || m.name || `Material ${mIdx + 1}`, role);
        applyMaterialSlotOverrideToMaterial(m, def);
      }
    }
    this.syncSlotOutlineMeshes(slot);
    this.wakeLoop();
  }

  autoDetectMaterialRoles(charId?: string) {
    const slot = charId
      ? this.characters.find((c) => c.id === charId) ?? this.activeCharacter
      : this.activeCharacter;
    if (!slot) return;

    for (const mesh of slot.model.skinnedMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        const mIdx = typeof m.userData.mmdMaterialIndex === 'number' ? m.userData.mmdMaterialIndex : i;
        const part = slot.model.parts.find((p) => p.materialIndex === mIdx);
        const meta = slot.model.materialMetas?.[mIdx];
        const role = classifyMaterialRole(meta?.name || part?.name || m.name, part?.category || '', meta);
        if (part) part.materialRole = role;
        configureCharacterMaterialMeta(m, role, meta);
        const ov = slot.materialOverrides.get(mIdx);
        if (ov) {
          ov.role = role;
          applyMaterialSlotOverrideToMaterial(m, ov);
        }
      }
    }
    this.syncSlotOutlineMeshes(slot);
    this.wakeLoop();
  }

  private initGpuTimerExtension() {
    // Skip EXT_disjoint_timer_query_webgl2 on mobile to avoid Mali/Helio driver overhead and GPU_DISJOINT stalls
    if (this.isSoftwareGl || this.isMobileDevice || !this.renderer.capabilities.isWebGL2) {
      this.gpuTimerExt = null;
      return;
    }
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      this.gpuTimerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2') as ExtDisjointTimerQueryWebGL2 | null;
    } catch {
      this.gpuTimerExt = null;
    }
  }

  private clearPendingGpuQueries(deleteFromGl: boolean) {
    if (deleteFromGl && this.pendingGpuQueries.length > 0) {
      try {
        const gl = this.renderer.getContext() as WebGL2RenderingContext;
        if (!gl.isContextLost?.()) {
          for (let i = 0; i < this.pendingGpuQueries.length; i++) {
            gl.deleteQuery(this.pendingGpuQueries[i]);
          }
        }
      } catch {
        // Ignore stale query cleanup failures
      }
    }
    this.pendingGpuQueries.length = 0;
  }

  private pollGpuTimerQueries() {
    if (!this.gpuTimerExt || this.pendingGpuQueries.length === 0) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl.isContextLost?.()) {
      this.pendingGpuQueries.length = 0;
      return;
    }
    let disjoint = false;
    try {
      disjoint = Boolean(gl.getParameter(this.gpuTimerExt.GPU_DISJOINT_EXT));
    } catch {
      disjoint = true;
    }
    if (disjoint) {
      this.clearPendingGpuQueries(true);
      return;
    }
    while (this.pendingGpuQueries.length > 0) {
      const q = this.pendingGpuQueries[0];
      let available = false;
      try {
        available = Boolean(gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE));
      } catch {
        this.clearPendingGpuQueries(false);
        return;
      }
      if (!available) break;
      this.pendingGpuQueries.shift();
      let ns = 0;
      try {
        ns = Number(gl.getQueryParameter(q, gl.QUERY_RESULT));
        gl.deleteQuery(q);
      } catch {
        ns = 0;
      }
      if (Number.isFinite(ns) && ns > 0) {
        const gpuMs = Math.min(250, ns * 1e-6);
        this.smoothedGpuFrameMs = this.hasGpuTimerSample
          ? this.smoothedGpuFrameMs * 0.78 + gpuMs * 0.22
          : gpuMs;
        this.hasGpuTimerSample = true;
      }
    }
  }

  async loadImportedStageAsset(asset: ImportedStageAsset, mode: 'replace' | 'add' = 'replace'): Promise<string> {
    const prevName = this.importedStageName;
    if (mode === 'replace') {
      this.stageConfig = {
        ...this.stageConfig,
        stagePropTransform: { ...DEFAULT_STAGE_PROP_CONFIG },
      };
    }
    let msg = await this.stageBuilder.loadImportedStage(asset, undefined, mode);
    if (asset.stageVmd) {
      try {
        const vmd = parseVMD(asset.stageVmd.buffer, asset.stageVmd.name);
        this.stageBuilder.setImportedStageVMD(vmd);
        msg += ` + Stage VMD "${vmd.name}"`;
      } catch {
        // Ignore non-stage VMD parse errors safely
      }
    }
    this.preserveDestinationAlpha(this.stageBuilder.importedStageGroup);
    this.importedStageName = mode === 'add' && prevName ? `${prevName} + ${asset.name}` : asset.name;
    const alLoad = this.stageConfig.stageAutoLuminous ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG;
    this.stageBuilder.updateImportedStageFrame(
      this.currentTime,
      alLoad,
      _stgLightDirView,
      _stgLightColor,
      this.stageConfig.stagePropTransform,
      this.camera.position,
      this.hemiLight.color,
      this.hemiLight.groundColor
    );
    this.stageBuilder.importedStageGroup.updateMatrixWorld(true);
    for (const slot of this.characters) {
      this.syncSlotWorldTransform(slot);
    }
    this.syncStageModeEngines(true);
    this.ensureComposer();
    this.syncPostPassUniforms();
    this.refreshLiveScreenMaterialList();
    this.shadowDirty = true;
    this.stageRaycastCounter = 0;
    this.lastCamGroundY = null;
    this.smoothedCamFloorY = null;
    this.lastWalkRayX = NaN;
    this.lastWalkRayZ = NaN;
    this.lastWalkSampleY = null;
    this.lastOccTargetPullFrac = 1.0;
    if (!this.isSoftwareGl && this.engineOptimizer.shaderPrewarmOnLoad) {
      const compileAsync = (
        this.renderer as unknown as {
          compileAsync?: (scene: THREE.Scene, camera: THREE.Camera) => Promise<void>;
        }
      ).compileAsync;
      if (compileAsync) {
        void compileAsync.call(this.renderer, this.scene, this.camera).catch(() => {});
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
    }
    this.wakeLoop();
    return msg;
  }

  clearImportedStageProp() {
    this.stageBuilder.clearImportedStage();
    this.importedStageName = null;
    this.refreshLiveScreenMaterialList();
    this.vmdOcclusionPullFrac = 1.0;
    this.stageRaycastCounter = 0;
    this.lastCamGroundY = null;
    this.smoothedCamFloorY = null;
    this.lastWalkRayX = NaN;
    this.lastWalkRayZ = NaN;
    this.lastWalkSampleY = null;
    this.lastOccTargetPullFrac = 1.0;
    for (const slot of this.characters) {
      this.syncSlotWorldTransform(slot);
    }
    this.syncStageModeEngines(true);
    this.syncPostPassUniforms();
    this.shadowDirty = true;
    this.wakeLoop();
  }

  getImportedStageName(): string | null {
    return this.importedStageName;
  }

  loadImportedStageVMD(vmd: ParsedVMD) {
    this.stageBuilder.setImportedStageVMD(vmd);
    this.wakeLoop();
  }

  clearImportedStageVMD() {
    this.stageBuilder.setImportedStageVMD(null);
    this.wakeLoop();
  }

  getImportedStageVMDName(): string | null {
    return this.stageBuilder.getImportedStageVMD()?.name ?? null;
  }

  getImportedStageMorphInfo() {
    return this.stageBuilder.getImportedStageMorphInfo();
  }

  setImportedStageMorphWeight(name: string, weight: number) {
    this.stageBuilder.setImportedStageMorphWeight(name, weight);
    this.wakeLoop();
  }

  clearImportedStageMorphOverrides() {
    this.stageBuilder.clearImportedStageMorphOverrides();
    this.wakeLoop();
  }

  getImportedStageStats() {
    return this.stageBuilder.getImportedStageMaterialStats();
  }

  getImportedStagePropsInfo(): StagePropInfo[] {
    return this.stageBuilder.getImportedStagePropsInfo();
  }

  getActiveStagePropId(): string | null {
    return this.stageBuilder.getActiveStagePropId();
  }

  setActiveStagePropId(id: string | null) {
    this.stageBuilder.setActiveStagePropId(id);
    if (this.stageBuilder.hasImportedStage()) {
      this.stageBuilder.updateImportedStageFrame(
        this.currentTime,
        this.stageConfig.stageAutoLuminous,
        _stgLightDirView,
        _stgLightColor,
        this.stageConfig.stagePropTransform,
        this.camera.position,
        this.hemiLight.color,
        this.hemiLight.groundColor
      );
      this.stageBuilder.importedStageGroup.updateMatrixWorld(true);
    }
    this.wakeLoop();
  }

  get activeCharacter(): SceneCharacterSlot | null {
    return (
      this.characters.find((c) => c.id === this.activeCharacterId) ??
      this.characters[0] ??
      null
    );
  }

  get model(): LoadedMMDModel | null {
    return this.activeCharacter?.model ?? null;
  }

  get bhhEngine(): BhhUnifiedJiggleEngine {
    return this.activeCharacter?.bhhEngine ?? this.fallbackBhh;
  }

  private isActivePhysicsEnabled(): boolean {
    return this.bhhPhysics.enabled;
  }

  private clearSlotSoftBodyUniforms(slot: SceneCharacterSlot) {
    const u = slot.uniforms;
    u.uChestOffset.value.set(0, 0, 0);
    u.uChestOffsetL.value.set(0, 0, 0);
    u.uChestOffsetR.value.set(0, 0, 0);
    u.uHipOffset.value.set(0, 0, 0);
    u.uHipOffsetL.value.set(0, 0, 0);
    u.uHipOffsetR.value.set(0, 0, 0);
    u.uThighOffsetL.value.set(0, 0, 0);
    u.uThighOffsetR.value.set(0, 0, 0);
    u.uBellyOffset.value.set(0, 0, 0);
    u.uBreathLift.value.set(0, 0, 0);
    u.uFaceOffset.value.set(0, 0, 0);
    u.uZZZSquashVolume.value.set(0, 0, 0, 0);
  }

  private resetSlotPhysicsOscillators(slot: SceneCharacterSlot) {
    slot.bhhEngine.resetOscillators();
    slot.loopBlendRemaining = 0;
  }

  private captureSlotLoopSnapshot(slot: SceneCharacterSlot, blendSec: number) {
    const bones = slot.model.bones;
    const posBuf = slot.loopSnapPositions;
    const quatBuf = slot.loopSnapQuats;
    for (let i = 0, len = bones.length; i < len; i++) {
      const b = bones[i];
      const pi = i * 3;
      const qi = i * 4;
      posBuf[pi] = b.position.x;
      posBuf[pi + 1] = b.position.y;
      posBuf[pi + 2] = b.position.z;
      quatBuf[qi] = b.quaternion.x;
      quatBuf[qi + 1] = b.quaternion.y;
      quatBuf[qi + 2] = b.quaternion.z;
      quatBuf[qi + 3] = b.quaternion.w;
    }
    slot.loopBlendDuration = blendSec;
    slot.loopBlendRemaining = blendSec;
  }

  private applySlotLoopCrossfade(slot: SceneCharacterSlot, dtToSubtract = 0): void {
    if (slot.loopBlendRemaining <= 0 || slot.loopBlendDuration <= 1e-4) return;
    const frac = THREE.MathUtils.clamp(slot.loopBlendRemaining / slot.loopBlendDuration, 0, 1);
    const snapWeight = frac * frac * (3 - 2 * frac);
    const bones = slot.model.bones;
    const posBuf = slot.loopSnapPositions;
    const quatBuf = slot.loopSnapQuats;
    const qPrev = this._loopQuatScratchA;
    for (let bi = 0, blen = bones.length; bi < blen; bi++) {
      const b = bones[bi];
      const pi = bi * 3;
      const qi = bi * 4;
      b.position.x = b.position.x + (posBuf[pi] - b.position.x) * snapWeight;
      b.position.y = b.position.y + (posBuf[pi + 1] - b.position.y) * snapWeight;
      b.position.z = b.position.z + (posBuf[pi + 2] - b.position.z) * snapWeight;
      qPrev.set(quatBuf[qi], quatBuf[qi + 1], quatBuf[qi + 2], quatBuf[qi + 3]);
      b.quaternion.slerp(qPrev, snapWeight);
    }
    if (dtToSubtract > 0) {
      slot.loopBlendRemaining = Math.max(0, slot.loopBlendRemaining - dtToSubtract);
    }
  }

  getSaveKey(slot: SceneCharacterSlot): string {
    if (slot.model.cacheId) return slot.model.cacheId;
    if (slot.model.builtinVariant) return `builtin:${slot.model.builtinVariant}`;
    return `model:${slot.model.name}`;
  }

  getRenderStats(): StageRenderStats {
    const active = this.activeCharacter;
    let sceneVertices = 0;
    let sceneTriangles = 0;
    let visibleModelCount = 0;
    let totalCastBones = 0;

    for (const slot of this.characters) {
      totalCastBones += slot.model.bones.length;
      if (slot.visible) {
        visibleModelCount++;
        sceneVertices += slot.model.vertexCount;
        sceneTriangles += slot.model.triangleCount;
      }
    }

    const activeModel = active?.model ?? null;
    const ikIterations = activeModel
      ? activeModel.iks.reduce((acc, ik) => acc + Math.min(20, ik.iteration || 8) * ik.links.length, 0)
      : 0;
    const springBones = active?.bhhEngine.springBoneCount ?? 0;

    let frameP95Ms = Number(this.lastCpuFrameMs.toFixed(2));
    const sampleCount = this.workSampleCount;
    if (sampleCount > 0) {
      const scratch = MMDStageEngine._statsSortScratch;
      for (let i = 0; i < sampleCount; i++) {
        scratch[i] = this.workSamplesMs[i];
      }
      const sub = scratch.subarray(0, sampleCount);
      sub.sort();
      const p95Idx = Math.min(sampleCount - 1, Math.floor(sampleCount * 0.95));
      frameP95Ms = Number(sub[p95Idx].toFixed(2));
    }

    const memInfo = this.renderer.info.memory;
    const shaderPrograms = this.renderer.info.programs?.length ?? 0;
    const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const jsHeapMb = perfMem ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1)) : null;

    return {
      fps: this.lastMeasuredFps,
      activeModelName: activeModel?.name || 'None',
      activeVertices: activeModel?.vertexCount || 0,
      activeTriangles: activeModel?.triangleCount || 0,
      sceneVertices,
      sceneTriangles,
      renderedTriangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      visibleModelCount,
      totalModelCount: this.characters.length,
      activeBones: activeModel?.bones.length || 0,
      totalCastBones,
      springBones,
      ikChains: activeModel?.iks.length || 0,
      ikIterations,
      grantBones: activeModel?.grants.length || 0,
      movableBones: activeModel?.movableBones.size || 0,
      materialCount: activeModel?.materialCount || 0,
      morphCount: activeModel?.morphNames.length || 0,
      pixelRatio: Number(
        (this.isExportRecording ? this.renderer.getPixelRatio() : this.computeScenePixelRatio()).toFixed(2)
      ),
      isSoftwareGl: this.isSoftwareGl,
      shadowsEnabled: this.shadowsEnabled,
      showSkeleton: this.showSkeleton,
      physicsFrozen: this.physicsFrozen,
      jiggleNodeCount: springBones,
      shaderId: this.shaderId,
      perfMode: this.performanceMode,
      gpuFrameMs: this.hasGpuTimerSample ? Number(this.smoothedGpuFrameMs.toFixed(2)) : null,
      cpuFrameMs: Number(this.lastCpuFrameMs.toFixed(2)),
      frameP95Ms,
      gpuTextures: memInfo.textures,
      gpuGeometries: memInfo.geometries,
      shaderPrograms,
      jsHeapMb,
      isIdleSleeping: this.isIdleSleeping,
      reflectorActive: this.stageBuilder.isReflectorActive(),
    };
  }

  getCastSummaries(): SceneCharacterSummary[] {
    return this.characters.map((c) => ({
      id: c.id,
      name: c.model.name,
      source: c.model.source,
      saveKey: this.getSaveKey(c),
      cacheId: c.model.cacheId,
      posX: c.posX,
      posY: c.posY,
      posZ: c.posZ,
      rotationY: c.rotationY,
      scale: c.scale,
      visible: c.visible,
      vertexCount: c.model.vertexCount,
      triangleCount: c.model.triangleCount,
      boneCount: c.model.bones.length,
      proportions: { ...c.bodyProportions },
    }));
  }

  exportCharacterSaveState(characterId?: string): SavedModelState | null {
    const slot = characterId
      ? this.characters.find((c) => c.id === characterId)
      : this.activeCharacter;
    if (!slot) return null;

    const partVisibility: Record<string, boolean> = {};
    for (const p of slot.model.parts) {
      partVisibility[p.id] = p.visible;
    }
    const poseOverrides: Record<string, BonePoseOffset> = {};
    slot.poseOverrides.forEach((v, k) => {
      poseOverrides[k] = { ...v };
    });
    const morphOverrides: Record<string, number> = {};
    slot.morphOverrides.forEach((v, k) => {
      morphOverrides[k] = v;
    });
    const materialOverrides: Record<number, MaterialSlotOverride> = {};
    slot.materialOverrides.forEach((v, k) => {
      materialOverrides[k] = { ...v };
    });

    return {
      key: this.getSaveKey(slot),
      modelName: slot.model.name,
      proportions: { ...slot.bodyProportions },
      partVisibility,
      poseOverrides,
      morphOverrides,
      posX: slot.posX,
      posY: slot.posY,
      posZ: slot.posZ,
      rotationY: slot.rotationY,
      scale: slot.scale,
      visible: slot.visible,
      shaderId: this.shaderId,
      shaderParams: { ...this.shaderParams },
      materialOverrides,
      savedAt: Date.now(),
    };
  }

  applySavedModelState(saved: SavedModelState, characterId?: string) {
    const slot = characterId
      ? this.characters.find((c) => c.id === characterId)
      : this.activeCharacter;
    if (!slot) return;

    slot.bodyProportions = { ...saved.proportions };
    syncAnatomyUniforms(slot.uniforms, slot.model.anatomy, slot.model.modelHeight, slot.bodyProportions);

    let visiblePartsCount = 0;
    for (const part of slot.model.parts) {
      if (part.id in saved.partVisibility) {
        const visible = Boolean(saved.partVisibility[part.id]);
        part.visible = visible;
        const mesh = slot.model.skinnedMeshes[part.meshIndex];
        const mats = mesh ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
        const mat = mats[part.materialIndex];
        if (mat) mat.visible = visible;
      }
      if (part.visible) visiblePartsCount++;
    }
    if (slot.model.parts.length > 0 && visiblePartsCount === 0) {
      for (const part of slot.model.parts) {
        part.visible = true;
        const mesh = slot.model.skinnedMeshes[part.meshIndex];
        const mats = mesh ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
        const mat = mats[part.materialIndex];
        if (mat) mat.visible = true;
      }
    }

    slot.poseOverrides.clear();
    Object.entries(saved.poseOverrides || {}).forEach(([boneName, offset]) => {
      slot.poseOverrides.set(boneName, { ...offset });
    });
    this.syncCompiledPoseOverrides(slot);

    slot.morphOverrides.clear();
    Object.entries(saved.morphOverrides || {}).forEach(([morphName, weight]) => {
      slot.morphOverrides.set(morphName, weight);
    });
    this.syncCompiledMorphOverrides(slot);

    slot.materialOverrides.clear();
    if (saved.materialOverrides) {
      Object.entries(saved.materialOverrides).forEach(([idxStr, ov]) => {
        const idx = Number(idxStr);
        if (Number.isFinite(idx) && ov) {
          this.setMaterialSlotOverride(idx, ov, slot.id);
        }
      });
    }
    this.syncSlotOutlineMeshes(slot);

    if (typeof saved.posX === 'number' && Number.isFinite(saved.posX) && typeof saved.posZ === 'number' && Number.isFinite(saved.posZ)) {
      slot.posX = THREE.MathUtils.clamp(saved.posX, -10, 10);
      slot.posY = typeof saved.posY === 'number' && Number.isFinite(saved.posY) ? THREE.MathUtils.clamp(saved.posY, -5, 10) : slot.posY;
      slot.posZ = THREE.MathUtils.clamp(saved.posZ, -10, 10);
      slot.rotationY = typeof saved.rotationY === 'number' && Number.isFinite(saved.rotationY) ? saved.rotationY : slot.rotationY;
      slot.scale = typeof saved.scale === 'number' && Number.isFinite(saved.scale) && saved.scale >= 0.05 ? THREE.MathUtils.clamp(saved.scale, 0.05, 10) : slot.scale;
      slot.visible =
        this.characters.length <= 1
          ? true
          : typeof saved.visible === 'boolean'
            ? saved.visible
            : slot.visible;
      if (slot.posX !== 0 || slot.posZ !== 0 || slot.rotationY !== 0 || slot.posY !== 0 || slot.scale !== 1) {
        slot.manualPositioned = true;
      }
      this.syncSlotWorldTransform(slot);
    }

    this.callbacks.onCastChanged?.(
      this.getCastSummaries(),
      this.activeCharacterId || slot.id,
      this.model
    );
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private createContactShadowMesh(): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.008;
    this.preserveDestinationAlpha(m);
    return m;
  }

  private collectMaterialTextures(mat: THREE.Material, out: Set<THREE.Texture>, origMap?: THREE.Texture | null) {
    if (origMap) out.add(origMap);
    const std = mat as THREE.MeshStandardMaterial & {
      map?: THREE.Texture | null;
      normalMap?: THREE.Texture | null;
      roughnessMap?: THREE.Texture | null;
      emissiveMap?: THREE.Texture | null;
      alphaMap?: THREE.Texture | null;
      bumpMap?: THREE.Texture | null;
    };
    if (std.map) out.add(std.map);
    if (std.normalMap) out.add(std.normalMap);
    if (std.roughnessMap) out.add(std.roughnessMap);
    if (std.emissiveMap) out.add(std.emissiveMap);
    if (std.alphaMap) out.add(std.alphaMap);
    if (std.bumpMap) out.add(std.bumpMap);
    const sphereMap = (mat.userData?.localUniforms as { uMatSphereMap?: { value?: THREE.Texture | null } } | undefined)
      ?.uMatSphereMap?.value;
    if (sphereMap) out.add(sphereMap);
  }

  private disposeSlot(slot: SceneCharacterSlot) {
    // Collect textures still referenced by OTHER remaining slots so shared textures stay intact
    const sharedTextures = new Set<THREE.Texture>();
    for (const other of this.characters) {
      if (other === slot) continue;
      other.model.originalMaterials.forEach((orig, otherMat) => {
        this.collectMaterialTextures(otherMat, sharedTextures, orig.map);
      });
    }

    const texturesToDispose = new Set<THREE.Texture>();
    const candidateTex = new Set<THREE.Texture>();
    slot.model.originalMaterials.forEach((orig, mat) => {
      candidateTex.clear();
      this.collectMaterialTextures(mat, candidateTex, orig.map);
      candidateTex.forEach((tex) => {
        if (!sharedTextures.has(tex) && tex.userData?.isSharedDummy !== true) {
          texturesToDispose.add(tex);
        }
      });
      mat.dispose();
    });
    texturesToDispose.forEach((tex) => tex.dispose());

    for (const pair of slot.outlineMeshes) {
      pair.outline.parent?.remove(pair.outline);
      pair.depthMesh?.parent?.remove(pair.depthMesh);
      for (const em of pair.edgeMats) em.dispose();
      for (const dm of pair.depthMats) dm.dispose();
    }
    slot.outlineMeshes = [];
    this.scopeMaskRenderedOnce = false;
    this.scene.remove(slot.model.root);
    slot.model.skinnedMeshes.forEach((m) => {
      m.geometry.dispose();
      m.skeleton?.dispose();
    });
    if (slot.skeletonHelper) {
      this.scene.remove(slot.skeletonHelper);
      slot.skeletonHelper.dispose();
    }
    this.scene.remove(slot.contactShadow);
    slot.contactShadow.geometry.dispose();
    (slot.contactShadow.material as THREE.Material).dispose();
  }

  private snapSlotToStageSurface(slot: SceneCharacterSlot, immediate: boolean, rawDt: number) {
    const al = this.stageConfig.stageAutoLuminous;
    const hasImported = this.stageBuilder.hasImportedStage();
    const stairEnabled = hasImported && (al?.autoGroundStairs !== false);
    if (!stairEnabled) {
      slot.stageSurfaceY = 0;
      slot.targetStageSurfaceY = 0;
      slot.lastStairSampleX = NaN;
      slot.lastStairSampleZ = NaN;
      slot.lastStairSampleStageY = NaN;
      slot.lastStairSampleScale = NaN;
      return;
    }

    const stageOffsetY = al?.stageOffsetY ?? 0;
    const stageScale = al?.stageScale ?? 1.0;
    const hipBone = !immediate && slot.skeletonSyncedOnce ? slot.hitBones.hipCenterBone : null;
    const sampleX = hipBone ? hipBone.matrixWorld.elements[12] : slot.posX + slot.holdSwayPos.x;
    const sampleZ = hipBone ? hipBone.matrixWorld.elements[14] : slot.posZ + slot.holdSwayPos.z;

    const needsSample =
      immediate ||
      !Number.isFinite(slot.lastStairSampleX) ||
      Math.abs(sampleX - slot.lastStairSampleX) > 0.05 ||
      Math.abs(sampleZ - slot.lastStairSampleZ) > 0.05 ||
      Math.abs(stageOffsetY - slot.lastStairSampleStageY) > 1e-4 ||
      Math.abs(stageScale - slot.lastStairSampleScale) > 1e-4;

    if (needsSample) {
      if (immediate) {
        this.stageBuilder.importedStageGroup.updateMatrixWorld(true);
      }
      const fallbackFloorY = this.getEffectiveFloorY();
      const safeScale = Number.isFinite(slot.scale) && slot.scale >= 0.05 ? slot.scale : 1.0;
      const baseRefY =
        immediate || !Number.isFinite(slot.stageSurfaceY) ? stageOffsetY : slot.stageSurfaceY;
      const maxClimb = Math.max(0.25, al?.stairMaxClimb ?? 1.85);
      const hitY = this.stageBuilder.sampleStageSurfaceHeightAt(
        sampleX,
        sampleZ,
        baseRefY + slot.posY,
        maxClimb,
        slot.footprintRadius * safeScale
      );
      slot.targetStageSurfaceY = hitY !== null ? hitY : fallbackFloorY;
      slot.lastStairSampleX = sampleX;
      slot.lastStairSampleZ = sampleZ;
      slot.lastStairSampleStageY = stageOffsetY;
      slot.lastStairSampleScale = stageScale;
    }

    if (immediate) {
      slot.stageSurfaceY = slot.targetStageSurfaceY;
    } else {
      const smooth = THREE.MathUtils.clamp(al?.stairStepSmoothness ?? 14.0, 2.0, 35.0);
      const alpha = 1 - Math.exp(-smooth * rawDt);
      slot.stageSurfaceY += (slot.targetStageSurfaceY - slot.stageSurfaceY) * alpha;
      if (Math.abs(slot.targetStageSurfaceY - slot.stageSurfaceY) < 0.0005) {
        slot.stageSurfaceY = slot.targetStageSurfaceY;
      }
    }
  }

  private getSlotFloorY(slot: SceneCharacterSlot, baseEffectiveFloorY: number): number {
    if (
      this.stageBuilder.hasImportedStage() &&
      this.stageConfig.stageAutoLuminous?.autoGroundStairs !== false
    ) {
      return slot.stageSurfaceY;
    }
    return baseEffectiveFloorY;
  }

  private syncSlotWorldTransform(slot: SceneCharacterSlot) {
    this.snapSlotToStageSurface(slot, true, 0.016);
    const slotFloorY = this.getSlotFloorY(slot, this.getEffectiveFloorY());
    slot.model.root.visible = slot.visible;
    slot.model.root.scale.setScalar(slot.scale);
    slot.model.root.position.set(
      slot.posX + slot.holdSwayPos.x,
      slot.model.baseY * slot.scale + slot.posY + slot.stageSurfaceY + slot.holdSwayPos.y,
      slot.posZ + slot.holdSwayPos.z
    );
    slot.model.root.rotation.y = slot.rotationY + slot.holdYaw;
    slot.contactShadow.visible = this.shadowsEnabled && slot.visible;
    slot.contactShadow.scale.setScalar(slot.scale * Math.max(0.5, 1.0 - Math.max(0, slot.posY) * 0.25));
    slot.contactShadow.position.set(
      slot.posX + slot.holdSwayPos.x,
      slotFloorY + 0.008,
      slot.posZ + slot.holdSwayPos.z
    );
    if (slot.skeletonHelper) {
      slot.skeletonHelper.visible = this.showSkeleton && slot.visible;
    }
    this.updateSlotTopoMatrices(slot, true);
    this.syncSlotSkeletons(slot, true);
    this.updateActiveSelectionRing();
  }

  private computeSlotFootprint(
    model: LoadedMMDModel,
    hitBones: HitBoneCache
  ): { offsetX: number; offsetZ: number; centerLocalY: number; radius: number } {
    _fpBoxTmp.makeEmpty();
    for (let i = 0; i < model.skinnedMeshes.length; i++) {
      const g = model.skinnedMeshes[i].geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (g.boundingBox) _fpBoxTmp.union(g.boundingBox);
    }
    if (_fpBoxTmp.isEmpty()) {
      return {
        offsetX: 0,
        offsetZ: 0,
        centerLocalY: (model.modelHeight || 1.65) * 0.5,
        radius: 0.42,
      };
    }
    _fpBoxTmp.getSize(_fpSizeTmp);
    _fpBoxTmp.getCenter(_fpCenterTmp);

    const isHumanoid = Boolean(hitBones.hipCenterBone && hitBones.headBone);
    const centerLocalY = _fpCenterTmp.y;
    if (isHumanoid) {
      const offDist = Math.hypot(_fpCenterTmp.x, _fpCenterTmp.z);
      const offsetX = offDist > 0.25 ? _fpCenterTmp.x : 0;
      const offsetZ = offDist > 0.25 ? _fpCenterTmp.z : 0;
      const h = Math.max(0.5, model.modelHeight || 1.65);
      const radius = THREE.MathUtils.clamp(0.42 * (h / 1.65), 0.34, 0.56);
      return { offsetX, offsetZ, centerLocalY, radius };
    }

    const horizSpan = Math.hypot(_fpSizeTmp.x, _fpSizeTmp.z);
    const radius = THREE.MathUtils.clamp(Math.max(0.22, horizSpan * 0.52), 0.22, 0.85);
    return {
      offsetX: _fpCenterTmp.x,
      offsetZ: _fpCenterTmp.z,
      centerLocalY,
      radius,
    };
  }

  private getEffectiveFloorY(): number {
    const stageFloorY = this.stageBuilder.hasImportedStage()
      ? (this.stageConfig.stageAutoLuminous?.stageOffsetY ?? 0)
      : 0;
    return this.floorGrounding.autoFloorY ? stageFloorY : this.floorGrounding.manualFloorY;
  }

  private positionActiveRing(slot: SceneCharacterSlot) {
    const safeScale = Number.isFinite(slot.scale) && slot.scale >= 0.05 ? slot.scale : 1.0;
    const floorY = this.getSlotFloorY(slot, this.getEffectiveFloorY());
    if (slot.hitBones.hipCenterBone) {
      const me = slot.hitBones.hipCenterBone.matrixWorld.elements;
      this.activeCharRing.position.set(me[12], floorY + 0.016, me[14]);
    } else {
      const mesh0 = slot.model.skinnedMeshes[0];
      const skel = mesh0?.skeleton;
      if (skel && skel.bones[0] && skel.boneInverses[0]) {
        _skelOffsetMatrix.multiplyMatrices(skel.bones[0].matrixWorld, skel.boneInverses[0]);
        _hitBoneWorld
          .set(slot.footprintOffsetX, 0, slot.footprintOffsetZ)
          .applyMatrix4(_skelOffsetMatrix);
      } else {
        _hitBoneWorld
          .set(slot.footprintOffsetX, 0, slot.footprintOffsetZ)
          .applyMatrix4(slot.model.root.matrixWorld);
      }
      this.activeCharRing.position.set(_hitBoneWorld.x, floorY + 0.016, _hitBoneWorld.z);
    }
    this.activeCharRing.scale.setScalar(slot.footprintRadius * safeScale);
  }

  private updateActiveSelectionRing() {
    const active = this.activeCharacter;
    const showRing = Boolean(
      active &&
        active.visible &&
        (this.stageInteractionMode !== 'orbit' || this.characters.length > 1)
    );
    this.activeCharRing.visible = showRing;
    if (showRing && active) {
      this.positionActiveRing(active);
    }
  }

  private autoArrangeCast() {
    const n = this.characters.length;
    this.characters.forEach((slot, idx) => {
      if (slot.manualPositioned) return;
      if (n === 1) {
        slot.posX = 0;
        slot.posZ = 0;
      } else if (n === 2) {
        slot.posX = idx === 0 ? -0.52 : 0.52;
        slot.posZ = 0;
      } else if (n === 3) {
        slot.posX = (idx - 1) * 0.84;
        slot.posZ = idx === 1 ? 0.12 : -0.14;
      } else {
        const spacing = 0.78;
        slot.posX = (idx - (n - 1) / 2) * spacing;
        slot.posZ = idx % 2 === 0 ? 0.08 : -0.18;
      }
      this.syncSlotWorldTransform(slot);
    });
  }

  private buildHitBoneCache(bones: THREE.Bone[]): HitBoneCache {
    const find = (pred: (b: THREE.Bone) => boolean): THREE.Bone | null =>
      bones.find(pred) ?? null;

    return {
      headBone: find((b) => /^(頭|head)$/i.test(b.name.trim())),
      chestCenterBone:
        find((b) => /^(上半身2|upper_chest|spine2)$/i.test(b.name.trim())) ||
        find((b) => /^(上半身|upper_body|spine)$/i.test(b.name.trim())),
      chestLeftBone: find((b) => isBreastBone(b.name) && /(左|_l\b|\.l\b|left)/i.test(b.name)),
      chestRightBone: find((b) => isBreastBone(b.name) && /(右|_r\b|\.r\b|right)/i.test(b.name)),
      hipCenterBone:
        find((b) => /^(下半身|lower_body|lowerbody)$/i.test(b.name.trim())) ||
        find((b) => /^(腰|pelvis|hips)$/i.test(b.name.trim())),
      gluteLeftBone: find((b) => isGluteBone(b.name) && /(左|_l\b|\.l\b|left)/i.test(b.name)),
      gluteRightBone: find((b) => isGluteBone(b.name) && /(右|_r\b|\.r\b|right)/i.test(b.name)),
      thighLeftBone: find((b) => /^(左足|thigh_l|leg_l|l_leg|l_thigh)$/i.test(b.name.trim())),
      thighRightBone: find((b) => /^(右足|thigh_r|leg_r|r_leg|r_thigh)$/i.test(b.name.trim())),
      kneeLeftBone: find((b) => /^(左ひざ|左膝|knee_l|l_knee)$/i.test(b.name.trim())),
      kneeRightBone: find((b) => /^(右ひざ|右膝|knee_r|r_knee)$/i.test(b.name.trim())),
      armLeftBone: find((b) => /^(左腕|arm_l|upperarm_l|l_arm)$/i.test(b.name.trim())),
      elbowLeftBone: find((b) => /^(左ひじ|elbow_l|forearm_l|l_elbow)$/i.test(b.name.trim())),
      wristLeftBone: find((b) => /^(左手首|wrist_l|hand_l|l_hand|left_?wrist)$/i.test(b.name.trim())),
      armRightBone: find((b) => /^(右腕|arm_r|upperarm_r|r_arm)$/i.test(b.name.trim())),
      elbowRightBone: find((b) => /^(右ひじ|elbow_r|forearm_r|r_elbow)$/i.test(b.name.trim())),
      wristRightBone: find((b) => /^(右手首|wrist_r|hand_r|r_hand|right_?wrist)$/i.test(b.name.trim())),
      ankleLeftBone: find((b) => /^(左足首|ankle_l|foot_l|l_foot|left_?ankle)$/i.test(b.name.trim())),
      ankleRightBone: find((b) => /^(右足首|ankle_r|foot_r|r_foot|right_?ankle)$/i.test(b.name.trim())),
    };
  }

  private buildFloorContactBones(model: LoadedMMDModel): FloorContactBoneSet {
    const bones = model.bones;
    const ankles: THREE.Bone[] = [];
    const toes: THREE.Bone[] = [];
    const knees: THREE.Bone[] = [];
    const pelvis: THREE.Bone[] = [];
    const wrists: THREE.Bone[] = [];
    let head: THREE.Bone | null = null;

    for (let i = 0; i < bones.length; i++) {
      const b = bones[i];
      const n = b.name.trim();
      if (/^(左|右)?足首$|^(l|r|left|right)[_.]?(ankle|foot)$/i.test(n) || /^ankle[_.]?(l|r)$/i.test(n)) {
        ankles.push(b);
      } else if (/^(左|右)?つま先(先|ＩＫ|IK)?$|^(l|r|left|right)[_.]?(toe|toes)$/i.test(n) || /^toe[_.]?(l|r)$/i.test(n)) {
        toes.push(b);
      } else if (/^(左|右)?(ひざ|膝)$|^(l|r|left|right)[_.]?knee$/i.test(n) || /^knee[_.]?(l|r)$/i.test(n)) {
        knees.push(b);
      } else if (/^(下半身|腰|lower_?body|pelvis|hips|尻)$/i.test(n)) {
        pelvis.push(b);
      } else if (/^(左|右)?手首$|^(l|r|left|right)[_.]?(wrist|hand)$/i.test(n) || /^(wrist|hand)[_.]?(l|r)$/i.test(n)) {
        wrists.push(b);
      } else if (!head && /^(頭|head)$/i.test(n)) {
        head = b;
      }
    }

    const hScale = Math.max(0.4, (model.modelHeight || 1.65) / 1.65);
    let ankleRestSum = 0;
    let ankleRestCount = 0;
    for (let i = 0; i < ankles.length; i++) {
      const wy = ankles[i].matrixWorld.elements[13] + model.baseY;
      if (Number.isFinite(wy) && wy > 0.005) {
        ankleRestSum += wy;
        ankleRestCount++;
      }
    }
    const avgAnkleRest = ankleRestCount > 0 ? ankleRestSum / ankleRestCount : 0.07 * hScale;
    const ankleClearance = THREE.MathUtils.clamp(Math.min(avgAnkleRest * 0.45, 0.032 * hScale), 0.008, 0.042);

    let toeRestSum = 0;
    let toeRestCount = 0;
    for (let i = 0; i < toes.length; i++) {
      const wy = toes[i].matrixWorld.elements[13] + model.baseY;
      if (Number.isFinite(wy) && wy > 0.002) {
        toeRestSum += wy;
        toeRestCount++;
      }
    }
    const avgToeRest = toeRestCount > 0 ? toeRestSum / toeRestCount : 0.02 * hScale;
    const toeClearance = THREE.MathUtils.clamp(Math.min(avgToeRest * 0.65, 0.016 * hScale), 0.004, 0.022);

    return {
      ankles,
      toes,
      knees,
      pelvis,
      wrists,
      head,
      ankleClearance,
      toeClearance,
    };
  }

  private buildGazeRig(model: LoadedMMDModel): GazeRigState {
    const bones = model.bones;
    const find = (pred: (b: THREE.Bone) => boolean): THREE.Bone | null =>
      bones.find(pred) ?? null;

    const blinkMorphs: { influences: number[]; index: number }[] = [];
    for (const mesh of model.skinnedMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (!dict || !inf) continue;
      let foundPrimary = false;
      for (const [mName, idx] of Object.entries(dict)) {
        if (/^(まばたき|blink|eye_?close|両目閉じ)$/i.test(mName.trim())) {
          blinkMorphs.push({ influences: inf, index: idx });
          foundPrimary = true;
        }
      }
      if (!foundPrimary) {
        for (const [mName, idx] of Object.entries(dict)) {
          if (/^(ウィンク|ウィンク右|ウィンク左|wink|wink_r|wink_l)$/i.test(mName.trim())) {
            blinkMorphs.push({ influences: inf, index: idx });
          }
        }
      }
    }

    return {
      neckBone: find((b) => /^(首|neck)$/i.test(b.name.trim())),
      headBone: find((b) => /^(頭|head)$/i.test(b.name.trim())),
      bothEyesBone: find((b) => /^(両目|eyes|both_?eyes)$/i.test(b.name.trim())),
      leftEyeBone: find((b) => /^(左目|eye_l|l_eye|left_?eye|eye\.l)$/i.test(b.name.trim())),
      rightEyeBone: find((b) => /^(右目|eye_r|r_eye|right_?eye|eye\.r)$/i.test(b.name.trim())),
      blinkMorphs,
      blinkTimer: 0.7 + Math.random() * 1.8,
      blinkDuration: 0.18,
      doubleBlinkPending: Math.random() < 0.2,
      currentBlink: 0,
      headYaw: 0,
      headPitch: 0,
      eyeYaw: 0,
      eyePitch: 0,
    };
  }

  private buildLipMorphs(model: LoadedMMDModel): { influences: number[]; index: number }[] {
    const out: { influences: number[]; index: number }[] = [];
    for (const mesh of model.skinnedMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (!dict || !inf) continue;
      for (const [mName, idx] of Object.entries(dict)) {
        if (/^(あ|a|mouth_?open|mouth_?a|お|o)$/i.test(mName.trim())) {
          out.push({ influences: inf, index: idx });
        }
      }
    }
    return out;
  }

  private buildCharacterSlot(
    model: LoadedMMDModel,
    uniforms: MMDShaderUniforms,
    existingTransform?: {
      posX: number;
      posY?: number;
      posZ: number;
      rotationY: number;
      scale?: number;
      visible?: boolean;
      manualPositioned: boolean;
    }
  ): SceneCharacterSlot {
    const bonesByName = new Map<string, THREE.Bone>();
    const restPositions = new Map<THREE.Bone, THREE.Vector3>();
    const restQuaternions = new Map<THREE.Bone, THREE.Quaternion>();
    const restPosList: (THREE.Vector3 | undefined)[] = new Array(model.bones.length);
    const restQuatList: (THREE.Quaternion | undefined)[] = new Array(model.bones.length);
    const legIkLinkBones = new Set<THREE.Bone>();

    for (let i = 0; i < model.bones.length; i++) {
      const b = model.bones[i];
      const rp = b.position.clone();
      const rq = b.quaternion.clone();
      bonesByName.set(b.name, b);
      bonesByName.set(b.name.toLowerCase(), b);
      restPositions.set(b, rp);
      restQuaternions.set(b, rq);
      restPosList[i] = rp;
      restQuatList[i] = rq;
    }

    const compiledGrants: CompiledGrantEntry[] = [];
    for (const grant of model.grants) {
      const bone = model.bones[grant.boneIndex];
      const parent = model.bones[grant.parentIndex];
      if (!bone || !parent) continue;
      compiledGrants.push({
        bone,
        parent,
        ratio: grant.ratio,
        grantRotation: grant.grantRotation,
        grantTranslation: grant.grantTranslation,
        localGrant: Boolean(grant.localGrant),
        preGrantParentQuat: new THREE.Quaternion(),
        restParentPos: restPosList[grant.parentIndex],
        restParentQuat: restQuatList[grant.parentIndex],
      });
    }

    for (const ik of model.iks) {
      const targetName = model.bones[ik.target]?.name || '';
      if (/足|つま先|foot|toe|leg/i.test(targetName)) {
        for (const link of ik.links) {
          const linkBone = model.bones[link.index];
          if (linkBone) legIkLinkBones.add(linkBone);
        }
      }
    }

    const bodyProportions = { ...DEFAULT_BODY_PROPORTIONS };
    syncAnatomyUniforms(uniforms, model.anatomy, model.modelHeight, bodyProportions);

    this.scene.add(model.root);
    model.root.updateMatrixWorld(true);
    // Matrices are synced explicitly pre-physics and topologically post-physics; skip redundant render-pass tree walks
    model.root.matrixWorldAutoUpdate = false;

    const cappedIks = model.iks.map((ik) => ({
      ...ik,
      iteration: this.isMobileDevice
        ? Math.min(Math.max(ik.iteration || 12, 12), 16)
        : Math.min(Math.max(ik.iteration || 16, 16), 40),
      links: ik.links.map((l) => ({ ...l })),
    }));
    const ikTargetNames = cappedIks.map((ik) => model.bones[ik.target]?.name || '');
    const ikSolver =
      cappedIks.length > 0 && model.skinnedMeshes[0]
        ? new MMDIKSolver(model.skinnedMeshes[0], cappedIks)
        : null;

    const bhhEngine = new BhhUnifiedJiggleEngine();
    bhhEngine.attachModel(model, uniforms);
    applyShaderPresetToModel(model, this.shaderId, this.shaderParams, uniforms);
    syncMaterialShaderVariants(model, bodyProportions, this.hasBodyPartMaskActive());
    syncAdvancedShaderUniforms(uniforms, this.advancedRender);
    syncAdvancedMaterialVariants(model, this.advancedRender);
    uniforms.uLightDirView.value
      .copy(uniforms.uLightDir.value)
      .transformDirection(this.camera.matrixWorldInverse)
      .normalize();

    const castModelShadow = this.shadowsEnabled && !this.isSoftwareGl;
    for (const mesh of model.skinnedMeshes) {
      mesh.castShadow = castModelShadow;
    }

    let skeletonHelper: THREE.SkeletonHelper | null = null;
    if (this.showSkeleton) {
      skeletonHelper = new THREE.SkeletonHelper(model.root);
      skeletonHelper.visible = true;
      this.scene.add(skeletonHelper);
    }

    const contactShadow = this.createContactShadowMesh();
    contactShadow.visible = this.shadowsEnabled;
    this.scene.add(contactShadow);

    const compiledVMD = this.activeVMD
      ? compileVMDForCharacter(
          this.activeVMD,
          bonesByName,
          restPositions,
          restQuaternions,
          model.skinnedMeshes,
          model.movableBones,
          this.activeVMD.hasFootIKMotion ? legIkLinkBones : undefined
        )
      : null;

    const hitBones = this.buildHitBoneCache(model.bones);
    const floorContactBones = this.buildFloorContactBones(model);
    const footprint = this.computeSlotFootprint(model, hitBones);

    const slot: SceneCharacterSlot = {
      id: model.id,
      model,
      uniforms,
      bhhEngine,
      loopBlendRemaining: 0,
      loopBlendDuration: 0.2,
      loopSnapPositions: new Float32Array(model.bones.length * 3),
      loopSnapQuats: new Float32Array(model.bones.length * 4),
      bonesByName,
      restPositions,
      restQuaternions,
      restPosList,
      restQuatList,
      compiledGrants,
      prePhysicsGrants: compiledGrants,
      postPhysicsGrants: [],
      compiledPoseOverrides: [],
      compiledMorphOverrides: [],
      compiledVMD,
      ikSolver,
      ikTargetNames,
      ikEnableTracks: new Array(ikTargetNames.length).fill(null),
      ikEnableCursors: new Int32Array(ikTargetNames.length),
      legIkLinkBones,
      hitBones,
      gazeRig: this.buildGazeRig(model),
      skeletonHelper,
      contactShadow,
      poseOverrides: new Map(),
      morphOverrides: new Map(),
      lipMorphs: this.buildLipMorphs(model),
      bodyProportions,
      posX: existingTransform?.posX ?? 0,
      posY: existingTransform?.posY ?? 0,
      posZ: existingTransform?.posZ ?? 0,
      rotationY: existingTransform?.rotationY ?? 0,
      scale: existingTransform?.scale ?? 1.0,
      visible: existingTransform?.visible ?? true,
      manualPositioned: existingTransform?.manualPositioned ?? false,
      holdSwayPos: new THREE.Vector3(),
      holdSwayVel: new THREE.Vector3(),
      holdTargetSway: new THREE.Vector3(),
      holdYaw: 0,
      holdYawVel: 0,
      holdTargetYaw: 0,
      topoNodes: [],
      topoParentIdx: new Int32Array(0),
      topoNodeIndex: new Map(),
      topoDynamicMask: new Uint8Array(0),
      topoDirtyScratch: new Uint8Array(0),
      dynamicResetEntries: [],
      preIkAndGazeChain: [],
      prePhysicsChain: [],
      floorSyncChain: [],
      floorContactBones,
      floorAutoLiftY: 0,
      stageSurfaceY: 0,
      targetStageSurfaceY: 0,
      lastStairSampleX: NaN,
      lastStairSampleZ: NaN,
      lastStairSampleStageY: NaN,
      lastStairSampleScale: NaN,
      skeletonBinders: [],
      prevRootMatrix: new Float32Array(16),
      hasRootMatrixCache: false,
      skeletonSyncedOnce: false,
      footprintOffsetX: footprint.offsetX,
      footprintOffsetZ: footprint.offsetZ,
      footprintCenterLocalY: footprint.centerLocalY,
      footprintRadius: footprint.radius,
      materialOverrides: new Map(),
      outlineMeshes: [],
    };

    this.applyTextureAnisotropyToSlot(slot, this.advancedRender.quality.maxAnisotropy);
    this.buildSlotTopology(slot);
    this.rebuildSlotDynamicBoneCache(slot);
    this.syncSlotWorldTransform(slot);
    this.syncSlotOutlineMeshes(slot);

    return slot;
  }

  private mountModel(
    builder: (uniforms: MMDShaderUniforms) => LoadedMMDModel,
    mode: 'replace' | 'add'
  ): LoadedMMDModel {
    const uniforms = createGlobalShaderUniforms();
    uniforms.uFastGpuMode.value =
      this.helioFastPath.enabled && this.helioFastPath.characterFastShader ? 1.0 : 0.0;
    const model = builder(uniforms);
    const shouldReplace = mode === 'replace' && this.characters.length > 0;

    if (shouldReplace) {
      const target = this.activeCharacter || this.characters[0];
      const idx = this.characters.indexOf(target);
      const prevTransform = {
        posX: target.posX,
        posY: target.posY,
        posZ: target.posZ,
        rotationY: target.rotationY,
        scale: target.scale,
        visible: target.visible,
        manualPositioned: target.manualPositioned,
      };
      this.disposeSlot(target);
      const slot = this.buildCharacterSlot(model, uniforms, prevTransform);
      this.characters[idx] = slot;
      this.activeCharacterId = slot.id;
    } else {
      const slot = this.buildCharacterSlot(model, uniforms);
      this.characters.push(slot);
      this.activeCharacterId = slot.id;
      this.autoArrangeCast();
    }
    this.updateActiveSelectionRing();

    const h = model.modelHeight || 1.65;
    if (this.characters.length === 1 && shouldReplace === false) {
      this.camTransitionActive = false;
      this.camera.up.set(0, 1, 0);
      this.controls.target.set(0, h * 0.56, 0);
      this.camera.position.set(0, h * 0.68, h * 1.68);
    } else if (!shouldReplace && this.characters.length >= 2) {
      const spreadDist = Math.max(h * 1.85, h * (1.55 + this.characters.length * 0.42));
      this.camTransitionActive = false;
      this.controls.target.set(0, h * 0.56, 0);
      if (this.camera.position.length() < spreadDist) {
        this.camera.position.set(0, h * 0.72, spreadDist);
      }
    }

    if (this.cameraMode === 'free360') {
      this.controls.update();
    }

    this.shadowDirty = true;
    this.syncTrioOptimizationBudget();
    this.refreshLiveScreenMaterialList();
    this.scopeMaskRenderedOnce = false;
    if (!this.isSoftwareGl && this.engineOptimizer.shaderPrewarmOnLoad) {
      const compileAsync = (
        this.renderer as unknown as {
          compileAsync?: (scene: THREE.Scene, camera: THREE.Camera) => Promise<void>;
        }
      ).compileAsync;
      if (compileAsync) {
        void compileAsync.call(this.renderer, this.scene, this.camera).catch(() => {});
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
    }
    this.wakeLoop();
    const cast = this.getCastSummaries();
    this.callbacks.onModelLoaded?.(model, cast, this.activeCharacterId!);
    return model;
  }

  loadBuiltinModel(variant: 'aria_idol' | 'luna_cyber', mode: 'replace' | 'add' = 'replace') {
    return this.mountModel((uniforms) => {
      const m = createStudioMMDCharacter(variant, uniforms);
      m.builtinVariant = variant;
      return m;
    }, mode);
  }

  loadBinaryModel(
    buffer: ArrayBuffer,
    fileName: string,
    textures: Map<string, THREE.Texture>,
    mode: 'replace' | 'add' = 'replace',
    cacheId?: string
  ) {
    return this.mountModel((uniforms) => {
      const m = parsePMXOrPMD(buffer, fileName, textures, uniforms);
      if (cacheId) m.cacheId = cacheId;
      return m;
    }, mode);
  }

  clearAllCharacters() {
    this.characters.forEach((slot) => this.disposeSlot(slot));
    this.characters = [];
    this.activeCharacterId = null;
    this.refreshLiveScreenMaterialList();
    this.syncTrioOptimizationBudget();
  }

  selectCharacter(characterId: string) {
    const slot = this.characters.find((c) => c.id === characterId);
    if (!slot) return;
    this.activeCharacterId = slot.id;
    this.hasPrevFollowPos = false;
    this.syncTrioOptimizationBudget();
    this.updateActiveSelectionRing();
    this.wakeLoop();
    this.callbacks.onCastChanged?.(this.getCastSummaries(), slot.id, slot.model);
  }

  removeCharacter(characterId: string) {
    if (this.characters.length <= 1) return;
    const idx = this.characters.findIndex((c) => c.id === characterId);
    if (idx === -1) return;
    const [removed] = this.characters.splice(idx, 1);
    this.disposeSlot(removed);
    this.refreshLiveScreenMaterialList();
    if (this.activeCharacterId === characterId) {
      this.activeCharacterId = this.characters[Math.max(0, idx - 1)]?.id ?? this.characters[0]?.id ?? null;
    }
    this.autoArrangeCast();
    this.syncTrioOptimizationBudget();
    this.updateActiveSelectionRing();
    this.shadowDirty = true;
    this.wakeLoop();
    const active = this.activeCharacter;
    if (active) {
      this.callbacks.onCastChanged?.(this.getCastSummaries(), active.id, active.model);
    }
  }

  setStageInteractionMode(mode: StageInteractionMode) {
    this.stageInteractionMode = mode;
    this.updateActiveSelectionRing();
    this.wakeLoop();
  }

  cloneCharacter(characterId?: string) {
    const src = characterId
      ? this.characters.find((c) => c.id === characterId)
      : this.activeCharacter;
    if (!src) return;

    const loaded = src.model.builtinVariant
      ? this.loadBuiltinModel(src.model.builtinVariant, 'add')
      : this.loadBuiltinModel('aria_idol', 'add');

    const newSlot = this.characters.find((c) => c.id === loaded.id);
    if (!newSlot) return;

    newSlot.bodyProportions = { ...src.bodyProportions };
    syncAnatomyUniforms(newSlot.uniforms, newSlot.model.anatomy, newSlot.model.modelHeight, newSlot.bodyProportions);
    syncMaterialShaderVariants(newSlot.model, newSlot.bodyProportions, this.hasBodyPartMaskActive());
    newSlot.posX = THREE.MathUtils.clamp(src.posX + 0.65, -4.0, 4.0);
    newSlot.posY = src.posY;
    newSlot.posZ = src.posZ;
    newSlot.rotationY = src.rotationY;
    newSlot.scale = src.scale;
    newSlot.visible = true;
    newSlot.manualPositioned = true;
    src.poseOverrides.forEach((v, k) => newSlot.poseOverrides.set(k, { ...v }));
    this.syncCompiledPoseOverrides(newSlot);
    src.morphOverrides.forEach((v, k) => newSlot.morphOverrides.set(k, v));
    this.syncCompiledMorphOverrides(newSlot);
    this.syncSlotWorldTransform(newSlot);
    this.shadowDirty = true;
    this.wakeLoop();
    this.callbacks.onCastChanged?.(this.getCastSummaries(), newSlot.id, newSlot.model);
  }

  applyCastFormation(formation: CastFormation) {
    const n = this.characters.length;
    if (n === 0) return;
    this.characters.forEach((slot, idx) => {
      slot.manualPositioned = true;
      slot.posY = 0;
      if (formation === 'solo') {
        slot.posX = idx === 0 ? 0 : (idx - 0.5) * 0.9;
        slot.posZ = idx === 0 ? 0 : -0.65;
        slot.rotationY = 0;
      } else if (formation === 'duo') {
        slot.posX = n === 1 ? 0 : idx % 2 === 0 ? -0.52 - Math.floor(idx / 2) * 0.55 : 0.52 + Math.floor(idx / 2) * 0.55;
        slot.posZ = -Math.floor(idx / 2) * 0.45;
        slot.rotationY = idx % 2 === 0 ? 0.14 : -0.14;
      } else if (formation === 'trio_v') {
        const mid = (n - 1) / 2;
        const offset = idx - mid;
        slot.posX = offset * 0.78;
        slot.posZ = 0.24 - Math.abs(offset) * 0.42;
        slot.rotationY = -offset * 0.12;
      } else if (formation === 'lineup') {
        slot.posX = (idx - (n - 1) / 2) * 0.80;
        slot.posZ = 0;
        slot.rotationY = 0;
      } else if (formation === 'circle') {
        const ang = (idx / n) * Math.PI * 2;
        const rad = Math.max(0.65, n * 0.28);
        slot.posX = Math.sin(ang) * rad;
        slot.posZ = Math.cos(ang) * rad;
        slot.rotationY = ang + Math.PI;
      }
      this.syncSlotWorldTransform(slot);
    });
    this.shadowDirty = true;
    this.wakeLoop();
    const active = this.activeCharacter;
    if (active) {
      this.callbacks.onCastChanged?.(this.getCastSummaries(), active.id, active.model);
    }
  }

  setBodyProportions(characterId: string, proportions: BodyProportions) {
    const slot = this.characters.find((c) => c.id === characterId) ?? this.activeCharacter;
    if (!slot) return;
    slot.bodyProportions = { ...proportions };
    syncAnatomyUniforms(slot.uniforms, slot.model.anatomy, slot.model.modelHeight, slot.bodyProportions);
    syncMaterialShaderVariants(slot.model, slot.bodyProportions, this.hasBodyPartMaskActive());
    this.syncSlotOutlineMeshes(slot);
    this.shadowDirty = true;
    this.wakeLoop();
    this.callbacks.onCastChanged?.(
      this.getCastSummaries(),
      this.activeCharacterId || slot.id,
      this.model
    );
  }

  setCharacterTransform(
    characterId: string,
    posX: number,
    posZ: number,
    rotationY: number,
    posY?: number,
    scale?: number
  ) {
    const slot = this.characters.find((c) => c.id === characterId) ?? this.activeCharacter;
    if (!slot) return;
    slot.posX = posX;
    slot.posZ = posZ;
    slot.rotationY = rotationY;
    if (typeof posY === 'number') slot.posY = posY;
    if (typeof scale === 'number') slot.scale = Math.max(0.35, Math.min(2.4, scale));
    slot.manualPositioned = true;
    this.syncSlotWorldTransform(slot);
    this.shadowDirty = true;
    this.wakeLoop();
    this.callbacks.onCastChanged?.(
      this.getCastSummaries(),
      this.activeCharacterId || slot.id,
      this.model
    );
  }

  setCharacterVisibility(characterId: string, visible: boolean) {
    const slot = this.characters.find((c) => c.id === characterId);
    if (!slot) return;
    slot.visible = visible;
    this.syncSlotWorldTransform(slot);
    this.syncTrioOptimizationBudget();
    this.shadowDirty = true;
    this.wakeLoop();
    this.callbacks.onCastChanged?.(
      this.getCastSummaries(),
      this.activeCharacterId || slot.id,
      this.model
    );
  }

  resetCharacterTransform(characterId?: string) {
    const slot = characterId
      ? this.characters.find((c) => c.id === characterId)
      : this.activeCharacter;
    if (!slot) return;
    slot.posX = 0;
    slot.posY = 0;
    slot.posZ = 0;
    slot.rotationY = 0;
    slot.scale = 1.0;
    slot.visible = true;
    slot.manualPositioned = false;
    this.syncSlotWorldTransform(slot);
    this.shadowDirty = true;
    this.wakeLoop();
    this.callbacks.onCastChanged?.(
      this.getCastSummaries(),
      this.activeCharacterId || slot.id,
      this.model
    );
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.isContextLost = true;
    if (this.frameId !== 0) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
    this.isLoopRunning = false;
    this.isSetTimeoutLoop = false;
    this.clearPendingGpuQueries(false);
    this.hasGpuTimerSample = false;
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = () => {
    this.isContextLost = false;
    this.lastTickMs = performance.now();
    this.lastRenderPacingMs = 0;
    this.lastRenderedTimestampMs = 0;
    this.pacerCadenceMisses = 0;
    this.dprStepUpStableWindows = 0;
    this.initGpuTimerExtension();
    this.shadowDirty = true;
    this.disposeComposer();
    this.releaseScreenCaptureTexture();
    if (this.scopeMaskTarget) {
      this.scopeMaskTarget.dispose();
      this.scopeMaskTarget = null;
    }
    if (this.hdrEnvTarget) {
      this.hdrEnvTarget.dispose();
      this.hdrEnvTarget = null;
      this.scene.environment = null;
    }
    if (this.advancedRender.lighting.hdrEnvEnabled) {
      this.ensureHdrEnvBaked(true);
    }
    this.stageBuilder.invalidateForContextRestore();
    this.syncStageModeEngines(true);
    for (const slot of this.characters) {
      slot.model.originalMaterials.forEach((_, mat) => {
        mat.needsUpdate = true;
      });
    }
    this.syncLiveScreenMaterials();
    this.ensureComposer();
    this.syncPostPassUniforms();
    this.callbacks.onContextLost?.(false);
    this.wakeLoop();
  };

  private onCameraControlStart = () => {
    this.camTransitionActive = false;
    this.wakeLoop();
  };

  private onCameraControlChange = () => {
    this.wakeLoop();
  };

  private onVisibilityChange = () => {
    if (this.disposed) return;
    if (this.engineOptimizer.visibilitySleepEnabled && document.hidden) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
      this.isLoopRunning = false;
      this.isSetTimeoutLoop = false;
      this.isIdleSleeping = true;
      audioSyncManager.stopProceduralGroove();
    } else if (!document.hidden) {
      this.lastTickMs = performance.now();
      this.lastRenderPacingMs = 0;
      this.wakeLoop();
    }
  };

  private projectRayToFloor(clientX: number, clientY: number, planeHeight: number, out: THREE.Vector3): boolean {
    const rect = this.cachedDragRect ?? this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    _floorDragPlane.set(_camUpWorldTmp, -planeHeight);
    const hit = _raycaster.ray.intersectPlane(_floorDragPlane, out);
    return Boolean(hit);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.wakeLoop();
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
    if (this.stageInteractionMode !== 'orbit' && this.characters.length > 0) {
      const hitSlot = this.findHitSlot(e.clientX, e.clientY);
      if (hitSlot) {
        if (hitSlot.id !== this.activeCharacterId) {
          this.selectCharacter(hitSlot.id);
        }
        const domRect = this.renderer.domElement.getBoundingClientRect();
        this.cachedDragRect = {
          left: domRect.left,
          top: domRect.top,
          width: domRect.width,
          height: domRect.height,
        };
        this.controls.enabled = false;
        this.activeDrag.active = true;
        this.activeDrag.pointerId = e.pointerId;
        this.activeDrag.slotId = hitSlot.id;
        this.activeDrag.startClientX = e.clientX;
        this.activeDrag.startRotY = hitSlot.rotationY;
        this.activeDrag.lastNotifyMs = performance.now();
        if (this.projectRayToFloor(e.clientX, e.clientY, hitSlot.posY, _floorDragHit)) {
          this.activeDrag.offsetX = hitSlot.posX - _floorDragHit.x;
          this.activeDrag.offsetZ = hitSlot.posZ - _floorDragHit.z;
        } else {
          this.activeDrag.offsetX = 0;
          this.activeDrag.offsetZ = 0;
        }
        try {
          this.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if synthetic pointer
        }
        return;
      }
    }
    if (this.cameraMode === 'walk' && !this.walkLookActive) {
      this.walkLookActive = true;
      this.walkLookPointerId = e.pointerId;
      this.walkLastPtrX = e.clientX;
      this.walkLastPtrY = e.clientY;
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if synthetic pointer
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.cameraMode === 'walk' && this.walkLookActive && e.pointerId === this.walkLookPointerId) {
      const dx = e.clientX - this.walkLastPtrX;
      const dy = e.clientY - this.walkLastPtrY;
      this.walkLastPtrX = e.clientX;
      this.walkLastPtrY = e.clientY;
      const sens = 0.0048;
      this.walkYaw -= dx * sens;
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - dy * sens, -1.25, 1.25);
      this.wakeLoop();
      return;
    }
    if (!this.activeDrag.active || e.pointerId !== this.activeDrag.pointerId) return;
    this.wakeLoop();
    const slot = this.characters.find((c) => c.id === this.activeDrag.slotId);
    if (!slot) return;

    if (this.stageInteractionMode === 'move_xz') {
      if (this.projectRayToFloor(e.clientX, e.clientY, slot.posY, _floorDragHit)) {
        slot.posX = THREE.MathUtils.clamp(_floorDragHit.x + this.activeDrag.offsetX, -4.5, 4.5);
        slot.posZ = THREE.MathUtils.clamp(_floorDragHit.z + this.activeDrag.offsetZ, -4.5, 4.5);
        slot.manualPositioned = true;
        this.syncSlotWorldTransform(slot);
        this.shadowDirty = true;
      }
    } else if (this.stageInteractionMode === 'rotate_y') {
      const dx = e.clientX - this.activeDrag.startClientX;
      let nextRot = this.activeDrag.startRotY + dx * 0.012;
      while (nextRot > Math.PI) nextRot -= Math.PI * 2;
      while (nextRot < -Math.PI) nextRot += Math.PI * 2;
      slot.rotationY = nextRot;
      slot.manualPositioned = true;
      this.syncSlotWorldTransform(slot);
      this.shadowDirty = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.wakeLoop();
    if (this.walkLookActive && e.pointerId === this.walkLookPointerId) {
      this.walkLookActive = false;
      this.walkLookPointerId = -1;
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release error
      }
    }
    if (this.activeDrag.active) {
      const slot = this.characters.find((c) => c.id === this.activeDrag.slotId);
      this.activeDrag.active = false;
      this.activeDrag.pointerId = -1;
      this.cachedDragRect = null;
      if (this.cameraMode === 'free360') {
        this.controls.enabled = true;
      }
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release error
      }
      if (slot) {
        this.callbacks.onCastChanged?.(
          this.getCastSummaries(),
          this.activeCharacterId || slot.id,
          this.model
        );
      }
      return;
    }

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const elapsed = performance.now() - this.pointerDownPos.time;
    if (elapsed >= 380 || dx * dx + dy * dy >= 169 || this.characters.length === 0) {
      return;
    }

    const hit = this.findHitSlotAndZone(e.clientX, e.clientY);
    if (!hit) return;

    if (hit.slot.id !== this.activeCharacterId) {
      this.selectCharacter(hit.slot.id);
    }

    if (this.isActivePhysicsEnabled() && !this.physicsFrozen) {
      const pokePower = this.bhhPhysics.touchPokePower ?? 1.0;
      const pokeStrength = THREE.MathUtils.clamp(pokePower * 1.45, 0.35, 3.0);
      hit.slot.bhhEngine.injectImpulse(hit.zone, pokeStrength);
      this.wakeLoop();
    }
  };

  private testSphereHit(
    ray: THREE.Ray,
    cx: number,
    cy: number,
    cz: number,
    radius: number
  ): number {
    _raySphereCenter.set(cx, cy, cz);
    _rayToCenter.subVectors(_raySphereCenter, ray.origin);
    const proj = _rayToCenter.dot(ray.direction);
    if (proj < 0) return Infinity;
    const distSq = _rayToCenter.lengthSq() - proj * proj;
    const rSq = radius * radius;
    if (distSq > rSq) return Infinity;
    return proj - Math.sqrt(rSq - distSq);
  }

  private findHitSlot(clientX: number, clientY: number): SceneCharacterSlot | null {
    return this.findHitSlotAndZone(clientX, clientY)?.slot ?? null;
  }

  private findHitSlotAndZone(
    clientX: number,
    clientY: number
  ): { slot: SceneCharacterSlot; zone: TapJiggleZone; hitPoint: THREE.Vector3 | null; rayDir: THREE.Vector3 } | null {
    if (this.characters.length === 0) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.near = 0;
    _raycaster.far = Infinity;
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const ray = _raycaster.ray;

    // Zero-allocation anatomical bone + dynamic strand capsule raycast (< 0.05 ms, ZERO CPU triangle skinning lag!)
    let bestSlot: SceneCharacterSlot | null = null;
    let bestZone: TapJiggleZone = 'all';
    let bestDist = Infinity;
    let hasBestHitPoint = false;

    const considerPoint = (
      slot: SceneCharacterSlot,
      cx: number,
      cy: number,
      cz: number,
      radius: number,
      zone: TapJiggleZone
    ) => {
      const t = testRayCapsuleHit(ray, cx, cy, cz, cx, cy, cz, radius, _tapCandHitPoint);
      if (t < bestDist) {
        bestDist = t;
        bestSlot = slot;
        bestZone = zone;
        _tapBestHitPoint.copy(_tapCandHitPoint);
        hasBestHitPoint = true;
      }
    };

    const considerCapsule = (
      slot: SceneCharacterSlot,
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      radius: number,
      zone: TapJiggleZone
    ) => {
      const t = testRayCapsuleHit(ray, ax, ay, az, bx, by, bz, radius, _tapCandHitPoint);
      if (t < bestDist) {
        bestDist = t;
        bestSlot = slot;
        bestZone = zone;
        _tapBestHitPoint.copy(_tapCandHitPoint);
        hasBestHitPoint = true;
      }
    };

    const considerBone = (
      slot: SceneCharacterSlot,
      bone: THREE.Bone | null,
      radius: number,
      zone: TapJiggleZone
    ) => {
      if (!bone) return;
      bone.getWorldPosition(_hitBoneWorld);
      considerPoint(slot, _hitBoneWorld.x, _hitBoneWorld.y, _hitBoneWorld.z, radius, zone);
    };

    const considerLimbSegment = (
      slot: SceneCharacterSlot,
      boneA: THREE.Bone | null,
      boneB: THREE.Bone | null,
      radius: number,
      zone: TapJiggleZone
    ) => {
      if (!boneA) return;
      boneA.getWorldPosition(_hitBoneWorld);
      if (boneB) {
        boneB.getWorldPosition(_hitBoneWorldB);
        considerCapsule(
          slot,
          _hitBoneWorld.x,
          _hitBoneWorld.y,
          _hitBoneWorld.z,
          _hitBoneWorldB.x,
          _hitBoneWorldB.y,
          _hitBoneWorldB.z,
          radius,
          zone
        );
      } else {
        considerPoint(slot, _hitBoneWorld.x, _hitBoneWorld.y, _hitBoneWorld.z, radius, zone);
      }
    };

    for (const slot of this.characters) {
      if (!slot.visible) continue;
      const h = (slot.model.modelHeight || 1.65) * Math.max(0.2, slot.scale || 1.0);
      const centerX = slot.posX;
      const centerY = slot.posY + slot.stageSurfaceY + h * 0.52;
      const centerZ = slot.posZ;
      if (this.testSphereHit(ray, centerX, centerY, centerZ, h * 0.85) === Infinity) {
        continue;
      }

      // 1. Dynamic strands & plates (hair strands, skirt/cape pleats, tail segments, chest/hip dynamic bones)
      const tNode = slot.bhhEngine.raycastDynamicNodes(ray, h, _tapCandHitPoint, _tapNodeZoneRef);
      if (tNode < bestDist) {
        bestDist = tNode;
        bestSlot = slot;
        bestZone = _tapNodeZoneRef.zone;
        _tapBestHitPoint.copy(_tapCandHitPoint);
        hasBestHitPoint = true;
      }

      const hb = slot.hitBones;

      // 2. Left / right chest (dedicated bust bones or posed chest-local spheres)
      if (hb.chestLeftBone) {
        considerBone(slot, hb.chestLeftBone, h * 0.072, 'chest_l');
      }
      if (hb.chestRightBone) {
        considerBone(slot, hb.chestRightBone, h * 0.072, 'chest_r');
      }
      if (hb.chestCenterBone) {
        hb.chestCenterBone.getWorldQuaternion(_gazeHeadQuat);
        hb.chestCenterBone.getWorldPosition(_hitBoneWorld);
        if (!hb.chestLeftBone && !hb.chestRightBone) {
          _hitBoneWorldB.set(h * 0.048, 0.008 * h, h * 0.068).applyQuaternion(_gazeHeadQuat).add(_hitBoneWorld);
          considerPoint(slot, _hitBoneWorldB.x, _hitBoneWorldB.y, _hitBoneWorldB.z, h * 0.070, 'chest_l');
          _hitBoneWorldB.set(-h * 0.048, 0.008 * h, h * 0.068).applyQuaternion(_gazeHeadQuat).add(_hitBoneWorld);
          considerPoint(slot, _hitBoneWorldB.x, _hitBoneWorldB.y, _hitBoneWorldB.z, h * 0.070, 'chest_r');
        }
        if (hb.hipCenterBone) {
          hb.hipCenterBone.getWorldPosition(_hitBoneWorldB);
          _hitBoneWorld.lerp(_hitBoneWorldB, 0.5);
          _hitBoneWorldB.set(0, 0, h * 0.032).applyQuaternion(_gazeHeadQuat).add(_hitBoneWorld);
          considerPoint(slot, _hitBoneWorldB.x, _hitBoneWorldB.y, _hitBoneWorldB.z, h * 0.095, 'belly');
        } else {
          considerPoint(slot, _hitBoneWorld.x, _hitBoneWorld.y - h * 0.09, _hitBoneWorld.z, h * 0.095, 'belly');
        }
      }

      // 3. Left / right glutes & front/rear pelvis
      if (hb.gluteLeftBone) {
        considerBone(slot, hb.gluteLeftBone, h * 0.082, 'ass_l');
      }
      if (hb.gluteRightBone) {
        considerBone(slot, hb.gluteRightBone, h * 0.082, 'ass_r');
      }
      if (hb.hipCenterBone) {
        hb.hipCenterBone.getWorldQuaternion(_gazeHeadQuat);
        hb.hipCenterBone.getWorldPosition(_hitBoneWorld);
        if (!hb.gluteLeftBone && !hb.gluteRightBone) {
          _hitBoneWorldB.set(h * 0.052, -0.022 * h, -h * 0.068).applyQuaternion(_gazeHeadQuat).add(_hitBoneWorld);
          considerPoint(slot, _hitBoneWorldB.x, _hitBoneWorldB.y, _hitBoneWorldB.z, h * 0.084, 'ass_l');
          _hitBoneWorldB.set(-h * 0.052, -0.022 * h, -h * 0.068).applyQuaternion(_gazeHeadQuat).add(_hitBoneWorld);
          considerPoint(slot, _hitBoneWorldB.x, _hitBoneWorldB.y, _hitBoneWorldB.z, h * 0.084, 'ass_r');
        }
        _gazeToCam.set(0, 0, 1).applyQuaternion(_gazeHeadQuat);
        const camDotFwd =
          (this.camera.position.x - _hitBoneWorld.x) * _gazeToCam.x +
          (this.camera.position.y - _hitBoneWorld.y) * _gazeToCam.y +
          (this.camera.position.z - _hitBoneWorld.z) * _gazeToCam.z;
        considerPoint(
          slot,
          _hitBoneWorld.x,
          _hitBoneWorld.y,
          _hitBoneWorld.z,
          h * 0.115,
          camDotFwd < -0.05 ? 'hips' : 'skirt'
        );
      } else {
        const mesh0 = slot.model.skinnedMeshes[0];
        const skel = mesh0?.skeleton;
        if (skel && skel.bones[0] && skel.boneInverses[0]) {
          _skelOffsetMatrix.multiplyMatrices(skel.bones[0].matrixWorld, skel.boneInverses[0]);
          _hitBoneWorld
            .set(slot.footprintOffsetX, slot.footprintCenterLocalY, slot.footprintOffsetZ)
            .applyMatrix4(_skelOffsetMatrix);
        } else {
          _hitBoneWorld
            .set(slot.footprintOffsetX, slot.footprintCenterLocalY, slot.footprintOffsetZ)
            .applyMatrix4(slot.model.root.matrixWorld);
        }
        const propRad = Math.max(0.24, slot.footprintRadius * 1.15) * slot.scale;
        considerPoint(slot, _hitBoneWorld.x, _hitBoneWorld.y, _hitBoneWorld.z, propRad, 'all');
      }

      // 4. Tight posed limb & head capsules
      considerLimbSegment(slot, hb.thighLeftBone, hb.kneeLeftBone, h * 0.078, 'thigh_l');
      considerLimbSegment(slot, hb.thighRightBone, hb.kneeRightBone, h * 0.078, 'thigh_r');
      considerLimbSegment(slot, hb.armLeftBone, hb.elbowLeftBone, h * 0.054, 'arm_l');
      considerLimbSegment(slot, hb.armRightBone, hb.elbowRightBone, h * 0.054, 'arm_r');

      if (hb.headBone) {
        considerBone(slot, hb.headBone, h * 0.112, 'head');
      } else {
        _hitBoneWorld.set(0, h * 0.88, 0).applyMatrix4(slot.model.root.matrixWorld);
        considerPoint(slot, _hitBoneWorld.x, _hitBoneWorld.y, _hitBoneWorld.z, h * 0.112, 'head');
      }
    }

    return bestSlot
      ? { slot: bestSlot, zone: bestZone, hitPoint: hasBestHitPoint ? _tapBestHitPoint : null, rayDir: ray.direction }
      : null;
  }



  private compileVMDForSlot(slot: SceneCharacterSlot) {
    slot.compiledVMD = this.activeVMD
      ? compileVMDForCharacter(
          this.activeVMD,
          slot.bonesByName,
          slot.restPositions,
          slot.restQuaternions,
          slot.model.skinnedMeshes,
          slot.model.movableBones,
          this.activeVMD.hasFootIKMotion ? slot.legIkLinkBones : undefined
        )
      : null;
  }

  private syncCompiledPoseOverrides(slot: SceneCharacterSlot) {
    const out: CompiledPoseOverrideEntry[] = [];
    slot.poseOverrides.forEach((offset, boneName) => {
      const bone = slot.bonesByName.get(boneName);
      if (bone) {
        _poseEuler.set(offset.rx, offset.ry, offset.rz, 'XYZ');
        const q = new THREE.Quaternion().setFromEuler(_poseEuler);
        out.push({ bone, quat: q });
      }
    });
    slot.compiledPoseOverrides = out;
    this.rebuildSlotDynamicBoneCache(slot);
  }

  private syncCompiledMorphOverrides(slot: SceneCharacterSlot) {
    const out: CompiledMorphOverrideEntry[] = [];
    slot.morphOverrides.forEach((weight, morphName) => {
      for (const mesh of slot.model.skinnedMeshes) {
        const idx = mesh.morphTargetDictionary?.[morphName];
        if (idx !== undefined && mesh.morphTargetInfluences) {
          out.push({ influences: mesh.morphTargetInfluences, index: idx, weight });
        }
      }
    });
    slot.compiledMorphOverrides = out;
  }

  setVMDMotion(vmd: ParsedVMD | null) {
    this.activeVMD = vmd;
    this.currentTime = 0;
    this.vmdGuardOffset.set(0, 0, 0);
    this.vmdGuardPullback = 0;
    this.hasLastVmdRawCamPos = false;
    audioSyncManager.markExplicitSeek();
    for (const slot of this.characters) {
      slot.floorAutoLiftY = 0;
      this.compileVMDForSlot(slot);
      this.rebuildSlotDynamicBoneCache(slot);
      this.resetSlotPhysicsOscillators(slot);
    }
    this.wakeLoop();
  }

  setCameraVMDMotion(vmd: ParsedVMD | null) {
    this.activeCameraVMD = vmd;
    this.vmdGuardOffset.set(0, 0, 0);
    this.vmdGuardPullback = 0;
    this.hasLastVmdRawCamPos = false;
    this.lastVmdEvalResult = null;
    if (vmd && vmd.hasCamera) {
      this.currentTime = 0;
      audioSyncManager.markExplicitSeek();
      for (const slot of this.characters) {
        slot.floorAutoLiftY = 0;
        this.resetSlotPhysicsOscillators(slot);
      }
    }
    this.wakeLoop();
  }

  getEffectiveCameraVMD(): ParsedVMD | null {
    if (this.activeCameraVMD && this.activeCameraVMD.hasCamera) {
      return this.activeCameraVMD;
    }
    if (this.activeVMD && this.activeVMD.hasCamera) {
      return this.activeVMD;
    }
    return null;
  }

  setVmdCameraAdapt(cfg: VmdCameraAdaptConfig) {
    this.vmdCameraAdapt = sanitizeVmdCameraAdaptConfig(cfg, this.vmdCameraAdapt);
    this.wakeLoop();
  }

  setFloorGrounding(cfg: FloorGroundingConfig) {
    this.floorGrounding = sanitizeFloorGroundingConfig(cfg, this.floorGrounding);
    if (!this.floorGrounding.enabled) {
      for (const slot of this.characters) {
        slot.floorAutoLiftY = 0;
      }
    }
    this.wakeLoop();
  }

  setBhhPhysics(cfg: BhhUnifiedJiggleConfig) {
    const prevEnabled = this.bhhPhysics.enabled;
    const prevPreset = this.bhhPhysics.presetId;
    this.bhhPhysics = cfg;
    if (prevEnabled !== cfg.enabled || prevPreset !== cfg.presetId) {
      for (const slot of this.characters) {
        if (!cfg.enabled) {
          this.resetDynamicBonesToRest(slot);
          this.clearSlotSoftBodyUniforms(slot);
        }
        slot.bhhEngine.resetOscillators();
      }
    }
    this.wakeLoop();
  }

  injectImpulseAll(target: TapJiggleZone = 'all', strength = 1.35) {
    if (!this.isActivePhysicsEnabled() || this.physicsFrozen) return;
    for (let i = 0; i < this.characters.length; i++) {
      this.characters[i].bhhEngine.injectImpulse(target, strength);
    }
    this.wakeLoop();
  }

  seekToTime(timeSec: number) {
    const hasCustomCamActive =
      this.customCameraEnabled &&
      this.customCameraPlaying &&
      this.customCameraKeyframes.length > 0;
    const dur = this.getEffectiveTimelineDuration(hasCustomCamActive);
    this.currentTime = THREE.MathUtils.clamp(timeSec, 0, dur);
    audioSyncManager.markExplicitSeek();
    for (const slot of this.characters) {
      slot.floorAutoLiftY = 0;
      this.resetSlotPhysicsOscillators(slot);
    }
    this.wakeLoop();
  }

  resetBonesToRest(slot?: SceneCharacterSlot) {
    const target = slot ?? this.activeCharacter;
    if (!target) return;
    const bones = target.model.bones;
    const restPosList = target.restPosList;
    const restQuatList = target.restQuatList;
    for (let i = 0, len = bones.length; i < len; i++) {
      const b = bones[i];
      const rp = restPosList[i];
      const rq = restQuatList[i];
      if (rp) b.position.copy(rp);
      if (rq) b.quaternion.copy(rq);
      b.scale.set(1, 1, 1);
    }
  }

  private buildSlotTopology(slot: SceneCharacterSlot) {
    const nodes: THREE.Object3D[] = [];
    const parentIndices: number[] = [];
    const nodeIndex = new Map<THREE.Object3D, number>();
    const visit = (obj: THREE.Object3D, pIdx: number) => {
      const idx = nodes.length;
      nodes.push(obj);
      parentIndices.push(pIdx);
      nodeIndex.set(obj, idx);
      const children = obj.children;
      for (let i = 0, len = children.length; i < len; i++) {
        visit(children[i], idx);
      }
    };
    visit(slot.model.root, -1);

    const seenSkels = new Set<THREE.Skeleton>();
    const skeletonBinders: SlotSkeletonBinder[] = [];
    for (const mesh of slot.model.skinnedMeshes) {
      const skel = mesh.skeleton;
      if (!skel || seenSkels.has(skel)) continue;
      seenSkels.add(skel);
      const boneTopoIndices = new Int32Array(skel.bones.length);
      for (let i = 0; i < skel.bones.length; i++) {
        const b = skel.bones[i];
        boneTopoIndices[i] = b ? (nodeIndex.get(b) ?? -1) : -1;
      }
      const rawUpdate = THREE.Skeleton.prototype.update.bind(skel);
      skel.update = () => {};
      skeletonBinders.push({ skeleton: skel, boneTopoIndices, rawUpdate });
    }

    slot.topoNodes = nodes;
    slot.topoParentIdx = Int32Array.from(parentIndices);
    slot.topoNodeIndex = nodeIndex;
    slot.topoDynamicMask = new Uint8Array(nodes.length);
    slot.topoDirtyScratch = new Uint8Array(nodes.length);
    slot.skeletonBinders = skeletonBinders;
    slot.hasRootMatrixCache = false;
    slot.skeletonSyncedOnce = false;
  }

  private syncSlotIkEnableTracks(slot: SceneCharacterSlot) {
    const ikEnables = this.activeVMD?.ikEnableFrames;
    const targetNames = slot.ikTargetNames;
    slot.ikEnableTracks = new Array(targetNames.length);
    if (slot.ikEnableCursors.length !== targetNames.length) {
      slot.ikEnableCursors = new Int32Array(targetNames.length);
    } else {
      slot.ikEnableCursors.fill(0);
    }
    for (let k = 0; k < targetNames.length; k++) {
      if (!ikEnables) {
        slot.ikEnableTracks[k] = null;
        continue;
      }
      const tn = targetNames[k];
      slot.ikEnableTracks[k] =
        ikEnables.get(tn) ||
        ikEnables.get(tn.replace(/ＩＫ/g, 'IK')) ||
        ikEnables.get(tn.replace(/IK/gi, 'ＩＫ')) ||
        null;
    }
  }

  private buildAncestorChain(
    slot: SceneCharacterSlot,
    targets: (THREE.Object3D | null | undefined)[]
  ): SlotChainStep[] {
    const neededIdx = new Set<number>();
    const parentIdx = slot.topoParentIdx;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t) continue;
      let idx = slot.topoNodeIndex.get(t);
      while (idx !== undefined && idx >= 0 && !neededIdx.has(idx)) {
        neededIdx.add(idx);
        idx = parentIdx[idx];
      }
    }
    if (neededIdx.size === 0) return [];
    const sorted = Array.from(neededIdx).sort((a, b) => a - b);
    const nodes = slot.topoNodes;
    const dynMask = slot.topoDynamicMask;
    return sorted.map((topoIdx) => {
      const pIdx = parentIdx[topoIdx];
      return {
        node: nodes[topoIdx],
        parent: pIdx >= 0 ? nodes[pIdx] : nodes[topoIdx].parent,
        isDynamic: dynMask[topoIdx] === 1,
      };
    });
  }

  private rebuildSlotDynamicBoneCache(slot: SceneCharacterSlot) {
    if (slot.topoNodes.length === 0) return;

    this.resetBonesToRest(slot);
    const nodes = slot.topoNodes;
    for (let i = 0, n = nodes.length; i < n; i++) {
      nodes[i].updateMatrix();
    }

    const dynBones = new Set<THREE.Bone>();
    if (slot.compiledVMD) {
      const tracks = slot.compiledVMD.boneTracks;
      for (let i = 0; i < tracks.length; i++) {
        dynBones.add(tracks[i].bone);
      }
    }
    for (let i = 0; i < slot.compiledPoseOverrides.length; i++) {
      dynBones.add(slot.compiledPoseOverrides[i].bone);
    }

    const preIkTargets: (THREE.Object3D | null | undefined)[] = [];
    if (slot.ikSolver) {
      const iks = slot.ikSolver.iks;
      const bones = slot.model.bones;
      for (let k = 0; k < iks.length; k++) {
        const ik = iks[k];
        const tb = bones[ik.target];
        const eb = bones[ik.effector];
        if (tb) {
          dynBones.add(tb);
          preIkTargets.push(tb);
        }
        if (eb) {
          dynBones.add(eb);
          preIkTargets.push(eb);
        }
        for (let li = 0; li < ik.links.length; li++) {
          const lb = bones[ik.links[li].index];
          if (lb) {
            dynBones.add(lb);
            preIkTargets.push(lb);
          }
        }
      }
    }

    const gr = slot.gazeRig;
    if (gr.neckBone) {
      dynBones.add(gr.neckBone);
      preIkTargets.push(gr.neckBone);
    }
    if (gr.headBone) {
      dynBones.add(gr.headBone);
      preIkTargets.push(gr.headBone);
    }
    if (gr.bothEyesBone) dynBones.add(gr.bothEyesBone);
    if (gr.leftEyeBone) dynBones.add(gr.leftEyeBone);
    if (gr.rightEyeBone) dynBones.add(gr.rightEyeBone);

    for (let i = 0; i < slot.compiledGrants.length; i++) {
      dynBones.add(slot.compiledGrants[i].bone);
    }

    const jiggleColliders = Array.from(slot.bhhEngine.getColliderBones());
    const jiggleDrivenSet = new Set<THREE.Bone>(slot.bhhEngine.getDrivenBones());
    jiggleDrivenSet.forEach((b) => dynBones.add(b));

    // Partition grants: helper bones driven by simulated cloth/hair/spring parents run AFTER physics
    const postGrantSources = new Set<THREE.Bone>(jiggleDrivenSet);
    const isPostGrant = new Uint8Array(slot.compiledGrants.length);
    let grantChainChanged = true;
    while (grantChainChanged) {
      grantChainChanged = false;
      for (let i = 0; i < slot.compiledGrants.length; i++) {
        if (isPostGrant[i]) continue;
        const g = slot.compiledGrants[i];
        if (postGrantSources.has(g.parent) && !jiggleDrivenSet.has(g.bone)) {
          isPostGrant[i] = 1;
          postGrantSources.add(g.bone);
          grantChainChanged = true;
        }
      }
    }
    const preGrants: CompiledGrantEntry[] = [];
    const postGrants: CompiledGrantEntry[] = [];
    for (let i = 0; i < slot.compiledGrants.length; i++) {
      if (isPostGrant[i]) postGrants.push(slot.compiledGrants[i]);
      else preGrants.push(slot.compiledGrants[i]);
    }
    slot.prePhysicsGrants = preGrants;
    slot.postPhysicsGrants = postGrants;

    slot.topoDynamicMask.fill(0);
    const resetEntries: { bone: THREE.Bone; restPos: THREE.Vector3; restQuat: THREE.Quaternion }[] = [];
    dynBones.forEach((b) => {
      const tIdx = slot.topoNodeIndex.get(b);
      if (tIdx !== undefined) {
        slot.topoDynamicMask[tIdx] = 1;
      }
      const rp = slot.restPositions.get(b);
      const rq = slot.restQuaternions.get(b);
      if (rp && rq) {
        resetEntries.push({ bone: b, restPos: rp, restQuat: rq });
      }
    });
    slot.dynamicResetEntries = resetEntries;
    const fcb = slot.floorContactBones;
    slot.preIkAndGazeChain = this.buildAncestorChain(slot, preIkTargets);
    slot.floorSyncChain = this.buildAncestorChain(slot, [
      ...fcb.ankles,
      ...fcb.toes,
      ...fcb.knees,
      ...fcb.pelvis,
      ...fcb.wrists,
      fcb.head,
    ]);
    slot.prePhysicsChain = this.buildAncestorChain(slot, jiggleColliders);
    this.syncSlotIkEnableTracks(slot);
    slot.hasRootMatrixCache = false;
    slot.skeletonSyncedOnce = false;
    this.updateSlotTopoMatrices(slot, true);
    this.syncSlotSkeletons(slot, true);
  }

  private applyFloorAntiClip(slot: SceneCharacterSlot, rawDt: number, effectiveFloorY: number) {
    const cfg = this.floorGrounding;
    if (!cfg.enabled) {
      slot.floorAutoLiftY = 0;
      return;
    }
    this.syncSlotChain(slot.floorSyncChain);

    const fcb = slot.floorContactBones;
    const safeScale = Number.isFinite(slot.scale) && slot.scale >= 0.05 ? slot.scale : 1.0;
    const hScale = THREE.MathUtils.clamp(((slot.model.modelHeight || 1.65) / 1.65) * safeScale, 0.35, 2.5);
    const ms = THREE.MathUtils.clamp(safeScale, 0.4, 2.2);

    let maxViolation = 0;

    const ankleFloorY = effectiveFloorY + fcb.ankleClearance * safeScale + cfg.footMargin * ms;
    for (let i = 0; i < fcb.ankles.length; i++) {
      const wy = fcb.ankles[i].matrixWorld.elements[13];
      if (wy < ankleFloorY) {
        const diff = ankleFloorY - wy;
        if (diff > maxViolation) maxViolation = diff;
      }
    }

    const toeFloorY = effectiveFloorY + fcb.toeClearance * safeScale + cfg.footMargin * ms;
    for (let i = 0; i < fcb.toes.length; i++) {
      const wy = fcb.toes[i].matrixWorld.elements[13];
      if (wy < toeFloorY) {
        const diff = toeFloorY - wy;
        if (diff > maxViolation) maxViolation = diff;
      }
    }

    const pelvisFloorY = effectiveFloorY + cfg.pelvisSitMargin * hScale;
    for (let i = 0; i < fcb.pelvis.length; i++) {
      const wy = fcb.pelvis[i].matrixWorld.elements[13];
      if (wy < pelvisFloorY) {
        const diff = pelvisFloorY - wy;
        if (diff > maxViolation) maxViolation = diff;
      }
    }

    const kneeFloorY = effectiveFloorY + cfg.kneeMargin * hScale;
    for (let i = 0; i < fcb.knees.length; i++) {
      const wy = fcb.knees[i].matrixWorld.elements[13];
      if (wy < kneeFloorY) {
        const diff = kneeFloorY - wy;
        if (diff > maxViolation) maxViolation = diff;
      }
    }

    if (cfg.preventHandsClip) {
      const handFloorY = effectiveFloorY + cfg.handMargin * ms;
      for (let i = 0; i < fcb.wrists.length; i++) {
        const wy = fcb.wrists[i].matrixWorld.elements[13];
        if (wy < handFloorY) {
          const diff = handFloorY - wy;
          if (diff > maxViolation) maxViolation = diff;
        }
      }
    }

    if (cfg.preventHeadClip && fcb.head) {
      const headFloorY = effectiveFloorY + 0.08 * hScale;
      const wy = fcb.head.matrixWorld.elements[13];
      if (wy < headFloorY) {
        const diff = headFloorY - wy;
        if (diff > maxViolation) maxViolation = diff;
      }
    }

    const rawLift = Math.max(0, maxViolation - cfg.sinkTolerance);
    const targetLift = THREE.MathUtils.clamp(rawLift, 0, cfg.maxAutoLift);
    if (targetLift >= slot.floorAutoLiftY) {
      slot.floorAutoLiftY = targetLift;
    } else {
      const alpha = 1 - Math.exp(-cfg.riseSmoothness * rawDt);
      slot.floorAutoLiftY += (targetLift - slot.floorAutoLiftY) * alpha;
      if (slot.floorAutoLiftY < 1e-4) slot.floorAutoLiftY = 0;
    }

    if (slot.floorAutoLiftY > 1e-4) {
      slot.model.root.position.y += slot.floorAutoLiftY;
    }
  }

  private resetDynamicBonesToRest(slot: SceneCharacterSlot) {
    const entries = slot.dynamicResetEntries;
    for (let i = 0, len = entries.length; i < len; i++) {
      const e = entries[i];
      e.bone.position.copy(e.restPos);
      e.bone.quaternion.copy(e.restQuat);
      e.bone.scale.set(1, 1, 1);
    }
  }

  private syncSlotChain(chain: SlotChainStep[]) {
    const len = chain.length;
    if (len === 0) return;
    const first = chain[0];
    first.node.updateMatrix();
    if (first.parent) {
      first.node.matrixWorld.multiplyMatrices(first.parent.matrixWorld, first.node.matrix);
    } else {
      first.node.matrixWorld.copy(first.node.matrix);
    }
    for (let i = 1; i < len; i++) {
      const step = chain[i];
      if (step.isDynamic) {
        step.node.updateMatrix();
      }
      if (step.parent) {
        step.node.matrixWorld.multiplyMatrices(step.parent.matrixWorld, step.node.matrix);
      } else {
        step.node.matrixWorld.copy(step.node.matrix);
      }
    }
  }

  private updateSlotTopoMatrices(slot: SceneCharacterSlot, forceAll = false) {
    const nodes = slot.topoNodes;
    const len = nodes.length;
    if (len === 0) return;

    const parentIdx = slot.topoParentIdx;
    const dynMask = slot.topoDynamicMask;
    const dirty = slot.topoDirtyScratch;

    const root = nodes[0];
    root.updateMatrix();
    const re = root.matrix.elements;
    const prev = slot.prevRootMatrix;
    let rootChanged = forceAll || !slot.hasRootMatrixCache;
    if (!rootChanged) {
      for (let k = 0; k < 16; k++) {
        if (re[k] !== prev[k]) {
          rootChanged = true;
          break;
        }
      }
    }
    if (rootChanged) {
      if (root.parent) {
        root.matrixWorld.multiplyMatrices(root.parent.matrixWorld, root.matrix);
      } else {
        root.matrixWorld.copy(root.matrix);
      }
      prev.set(re);
      slot.hasRootMatrixCache = true;
      dirty[0] = 1;
    } else {
      dirty[0] = 0;
    }

    for (let i = 1; i < len; i++) {
      const pDirty = dirty[parentIdx[i]] === 1;
      const isDyn = dynMask[i] === 1 || forceAll;
      if (isDyn) {
        const node = nodes[i];
        node.updateMatrix();
        node.matrixWorld.multiplyMatrices(nodes[parentIdx[i]].matrixWorld, node.matrix);
        dirty[i] = 1;
      } else if (pDirty) {
        const node = nodes[i];
        node.matrixWorld.multiplyMatrices(nodes[parentIdx[i]].matrixWorld, node.matrix);
        dirty[i] = 1;
      } else {
        dirty[i] = 0;
      }
    }
    if (slot.outlineMeshes.length > 0 && this.isHdOutlineOverlayActive()) {
      for (let oi = 0; oi < slot.outlineMeshes.length; oi++) {
        const pair = slot.outlineMeshes[oi];
        pair.outline.matrixWorld.copy(pair.main.matrixWorld);
        if (pair.depthMesh) {
          pair.depthMesh.matrixWorld.copy(pair.main.matrixWorld);
        }
      }
    }
  }

  private syncSlotSkeletons(slot: SceneCharacterSlot, forceAll = false) {
    const binders = slot.skeletonBinders;
    const bLen = binders.length;
    if (bLen === 0) return;

    if (forceAll || !slot.skeletonSyncedOnce) {
      for (let i = 0; i < bLen; i++) {
        binders[i].rawUpdate();
      }
      slot.skeletonSyncedOnce = true;
      return;
    }

    const dirty = slot.topoDirtyScratch;
    for (let i = 0; i < bLen; i++) {
      const { skeleton, boneTopoIndices } = binders[i];
      const bones = skeleton.bones;
      const boneInverses = skeleton.boneInverses;
      const boneMatrices = skeleton.boneMatrices;
      if (!boneMatrices) continue;
      let anyChanged = false;
      for (let j = 0, jl = bones.length; j < jl; j++) {
        const tIdx = boneTopoIndices[j];
        if (tIdx < 0 || dirty[tIdx] === 1) {
          const bone = bones[j];
          if (bone) {
            _skelOffsetMatrix.multiplyMatrices(bone.matrixWorld, boneInverses[j]);
          } else {
            _skelOffsetMatrix.copy(boneInverses[j]);
          }
          _skelOffsetMatrix.toArray(boneMatrices, j * 16);
          anyChanged = true;
        }
      }
      if (anyChanged && skeleton.boneTexture !== null) {
        skeleton.boneTexture.needsUpdate = true;
      }
    }
  }

  private applyGrants(grants: CompiledGrantEntry[]) {
    const len = grants.length;
    if (len === 0) return;

    // Snapshot pre-grant parent rotations when localGrant (0x0080) is used
    for (let i = 0; i < len; i++) {
      const g = grants[i];
      if (g.localGrant) {
        g.preGrantParentQuat.copy(g.parent.quaternion);
      }
    }

    for (let i = 0; i < len; i++) {
      const grant = grants[i];
      const bone = grant.bone;
      const parent = grant.parent;

      if (grant.grantRotation) {
        const srcQuat = grant.localGrant ? grant.preGrantParentQuat : parent.quaternion;
        if (grant.restParentQuat) {
          _grantDeltaQ.copy(grant.restParentQuat).invert().multiply(srcQuat);
        } else {
          _grantDeltaQ.copy(srcQuat);
        }
        if (grant.ratio < 0) _grantDeltaQ.invert();
        if (_grantDeltaQ.w < 0) {
          _grantDeltaQ.set(-_grantDeltaQ.x, -_grantDeltaQ.y, -_grantDeltaQ.z, -_grantDeltaQ.w);
        }
        const absRatio = Math.abs(grant.ratio);
        if (absRatio <= 1.0) {
          _grantLerpQ.identity().slerp(_grantDeltaQ, absRatio);
        } else {
          const halfAngle = Math.acos(THREE.MathUtils.clamp(_grantDeltaQ.w, -1, 1));
          const sinHalf = Math.sqrt(Math.max(0, 1 - _grantDeltaQ.w * _grantDeltaQ.w));
          if (sinHalf > 1e-5) {
            _grantAxis.set(_grantDeltaQ.x / sinHalf, _grantDeltaQ.y / sinHalf, _grantDeltaQ.z / sinHalf);
            _grantLerpQ.setFromAxisAngle(_grantAxis, halfAngle * 2 * absRatio);
          } else {
            _grantLerpQ.identity();
          }
        }
        bone.quaternion.multiply(_grantLerpQ);
      }

      if (grant.grantTranslation && grant.restParentPos) {
        _grantVec.copy(parent.position).sub(grant.restParentPos).multiplyScalar(grant.ratio);
        bone.position.add(_grantVec);
      }
    }
  }

  setShader(id: ShaderId, params: ShaderParams) {
    const prevShaderId = this.shaderId;
    this.shaderId = id;
    this.shaderParams = params;
    this.shadowDirty = true;
    const azRad = THREE.MathUtils.degToRad(params.lightAzimuth);
    const elRad = THREE.MathUtils.degToRad(params.lightElevation ?? 42);
    const rHoriz = Math.cos(elRad) * 5.2;
    this.keyLight.position.set(Math.sin(azRad) * rHoriz, Math.max(0.6, Math.sin(elRad) * 5.8), Math.cos(azRad) * rHoriz);
    this.keyLight.color.set(params.keyLightTint || '#fff5ea');
    this.cachedKeyLightColor.set(params.keyLightTint || '#fff5ea');
    for (const slot of this.characters) {
      applyShaderPresetToModel(slot.model, id, params, slot.uniforms);
      slot.uniforms.uLightDirView.value
        .copy(slot.uniforms.uLightDir.value)
        .transformDirection(this.camera.matrixWorldInverse);
      if (slot.uniforms.uLightDirView.value.lengthSq() > 1e-6) {
        slot.uniforms.uLightDirView.value.normalize();
      } else {
        slot.uniforms.uLightDirView.value.set(0.4, 0.7, 0.6).normalize();
      }
      this.syncSlotOutlineMeshes(slot);
    }
    if (id === 'wet_clearcoat' && prevShaderId !== 'wet_clearcoat') {
      this.applyWetCoatLightingRig();
    } else if (id === 'unified_mmd' && prevShaderId === 'wet_clearcoat') {
      this.hemiLight.intensity = 0.62;
      this.prevLightingKeySig = '';
      this.setAdvancedRenderConfig(this.advancedRender);
    }
    this.wakeLoop();
  }

  private applyModularBackdrop(backdrop: StageBackdrop) {
    if (backdrop === 'transparent_dark' || backdrop === 'nothing_at_all') {
      this.scene.background = new THREE.Color(0x0b0d12);
      this.scene.fog = null;
      this.stageBuilder.stageGroup.visible = false;
      this.gridHelper.visible = false;
      return;
    }

    const envMood = this.stageConfig.envMood;
    if (envMood === 'pearl_studio') {
      this.scene.background = new THREE.Color(0xe6e4e1);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0xe6e4e1, 0.022) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
      return;
    }
    if (envMood === 'warm_champagne') {
      this.scene.background = new THREE.Color(0x1b1615);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x261d19, 0.030) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
      return;
    }
    if (envMood === 'twilight_rose') {
      this.scene.background = new THREE.Color(0x221420);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x2e1a2a, 0.030) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
      return;
    }
    if (envMood === 'velvet_indigo') {
      this.scene.background = new THREE.Color(0x0c1020);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x141a33, 0.032) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
      return;
    }
    if (envMood === 'emerald_glass') {
      this.scene.background = new THREE.Color(0x091619);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x0e2327, 0.032) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
      return;
    }

    if (backdrop === 'midnight_cyclorama' || backdrop === 'midnight_galaxy') {
      this.scene.background = new THREE.Color(0x070a12);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x070a12, 0.038) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = false;
    } else if (backdrop === 'idol_concert' || backdrop === 'sunset_idol') {
      this.scene.background = new THREE.Color(0x150a1e);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x1a0c26, 0.034) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
    } else if (backdrop === 'cyberpunk_arena' || backdrop === 'neon_light' || backdrop === 'aurora_borealis') {
      this.scene.background = new THREE.Color(0x06121b);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x081824, 0.036) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
    } else if (backdrop === 'sakura_shrine' || backdrop === 'sakura_dream' || backdrop === 'butterfly_fairy') {
      this.scene.background = new THREE.Color(0x1d111b);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x261523, 0.032) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
    } else if (backdrop === 'studio_grid' || backdrop === 'crystal_prism') {
      this.scene.background = new THREE.Color(0x0c0f16);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x0c0f16, 0.034) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
    } else {
      this.scene.background = new THREE.Color(0x0b0d12);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x0b0d12, 0.034) : null;
      this.stageBuilder.stageGroup.visible = true;
      this.gridHelper.visible = this.showGrid;
    }
  }

  setBackdrop(backdrop: StageBackdrop) {
    this.currentBackdrop = backdrop;
    if (this.stageBuilder.hasImportedStage()) {
      this.kawaiiStage.setActive(false);
      this.stageBuilder.stageGroup.visible = false;
      this.gridHelper.visible = false;
      if (this.stageConfig.stageAutoLuminous?.preserveOriginalColors !== false) {
        this.scene.fog = null;
      }
      this.wakeLoop();
      return;
    }
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      this.stageBuilder.stageGroup.visible = false;
      this.gridHelper.visible = false;
      this.kawaiiStage.setActive(true);
      this.kawaiiStage.setBackdrop(backdrop);
      this.kawaiiStage.setStageProperties(this.stageConfig.kawaiiProperties ?? DEFAULT_STAGE_PROPERTIES);
      const l = this.advancedRender.lighting;
      const kAz = THREE.MathUtils.degToRad(l.keyAzimuthDeg);
      const kEl = THREE.MathUtils.degToRad(l.keyElevationDeg);
      const rH = Math.cos(kEl) * 5.4;
      this.keyLight.position.set(Math.sin(kAz) * rH, Math.max(0.6, Math.sin(kEl) * 5.8), Math.cos(kAz) * rH);
      this.keyLight.color.set(l.keyColor);
      this.keyLight.intensity = l.keyIntensity;
      this.wakeLoop();
      return;
    }
    this.kawaiiStage.setActive(false);
    this.applyModularBackdrop(backdrop);
    this.wakeLoop();
  }

  setShowGrid(show: boolean) {
    this.showGrid = show;
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      this.gridHelper.visible = false;
      this.wakeLoop();
      return;
    }
    if (this.currentBackdrop !== 'transparent_dark' && this.currentBackdrop !== 'midnight_cyclorama') {
      this.gridHelper.visible = show;
    }
    this.wakeLoop();
  }

  setShowAxes(show: boolean) {
    this.showAxes = show;
    this.axesHelper.visible = show;
    this.wakeLoop();
  }

  setShadowsEnabled(enabled: boolean) {
    this.shadowsEnabled = enabled;
    const activeShadow = enabled && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = activeShadow;
    this.keyLight.castShadow = activeShadow;
    this.floorMesh.receiveShadow = activeShadow;
    for (const slot of this.characters) {
      slot.contactShadow.visible = enabled && slot.visible;
      for (const mesh of slot.model.skinnedMeshes) {
        mesh.castShadow = activeShadow;
      }
    }
    this.shadowDirty = true;
    this.wakeLoop();
  }

  setFogEnabled(enabled: boolean) {
    this.fogEnabled = enabled;
    if (this.stageBuilder.hasImportedStage() && this.stageConfig.stageAutoLuminous?.preserveOriginalColors !== false) {
      this.scene.fog = null;
      this.wakeLoop();
      return;
    }
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      this.kawaiiStage.setSceneFogEnabled(enabled);
      this.wakeLoop();
      return;
    }
    this.applyModularBackdrop(this.currentBackdrop);
    this.wakeLoop();
  }

  setLoopPlayback(enabled: boolean) {
    this.loopPlayback = enabled;
  }

  setSmoothMotion(enabled: boolean, strength: number) {
    this.smoothMotionEnabled = Boolean(enabled);
    this.smoothMotionStrength = THREE.MathUtils.clamp(strength, 0, 2.0);
    this.wakeLoop();
  }

  setPhysicsFrozen(frozen: boolean) {
    this.physicsFrozen = frozen;
    if (frozen) {
      if (this.freeViewSwipeActive) {
        this.freeViewSwipeActive = false;
        for (let i = 0; i < this.characters.length; i++) {
          this.characters[i].bhhEngine.setExternalHoldDrive(false, 'all', 0, 0, 0, 0, false);
        }
      }
    }
    this.wakeLoop();
  }

  setLipSyncEnabled(enabled: boolean) {
    this.lipSyncEnabled = enabled;
  }

  setAudioOffset(offsetSec: number) {
    this.audioOffsetSec = THREE.MathUtils.clamp(offsetSec, -1.0, 1.0);
    audioSyncManager.markExplicitSeek();
  }

  private getEffectiveTimelineDuration(hasCustomCamActive: boolean): number {
    const camDur = this.getEffectiveCameraVMD()?.duration || 0;
    const boneDur = this.activeVMD?.duration || 0;
    const audioDur = audioSyncManager.getActiveTrackDuration() || 0;
    const best = Math.max(
      boneDur,
      camDur,
      hasCustomCamActive ? this.getCustomCameraDuration() : 0,
      audioDur
    );
    return Math.max(0.1, best || 8.0);
  }

  stepFrame(deltaFrames: number) {
    const hasCustomCamActive =
      this.customCameraEnabled &&
      this.customCameraPlaying &&
      this.customCameraKeyframes.length > 0;
    const dur = this.getEffectiveTimelineDuration(hasCustomCamActive);
    const stepSec = deltaFrames / 30;
    let next = this.currentTime + stepSec;
    if (next < 0) next = dur + (next % dur);
    if (next >= dur) next = next % dur;
    this.currentTime = next;
    audioSyncManager.markExplicitSeek();
    for (const slot of this.characters) {
      this.resetSlotPhysicsOscillators(slot);
    }
    this.callbacks.onTimeUpdate?.(this.currentTime, dur);
    this.wakeLoop();
  }

  setShowSkeleton(show: boolean) {
    this.showSkeleton = show;
    for (const slot of this.characters) {
      if (show && !slot.skeletonHelper) {
        slot.skeletonHelper = new THREE.SkeletonHelper(slot.model.root);
        this.scene.add(slot.skeletonHelper);
      }
      if (slot.skeletonHelper) {
        slot.skeletonHelper.visible = show && slot.visible;
      }
    }
    this.wakeLoop();
  }

  setEyeTracking(enabled: boolean) {
    this.eyeTracking = enabled;
  }

  setAutoBlink(enabled: boolean) {
    this.autoBlink = enabled;
  }

  private syncSlotClothesCover(slot: SceneCharacterSlot) {
    const clothingParts = slot.model.parts.filter((p) => p.category === 'clothing');
    const allOpaqueClothingVisible =
      clothingParts.length > 0 && clothingParts.every((p) => p.visible);
    slot.uniforms.uClothesCoverActive.value = allOpaqueClothingVisible ? 1.0 : 0.0;
  }

  setPartVisibility(partId: string, visible: boolean) {
    const slot = this.activeCharacter;
    if (!slot) return;
    const part = slot.model.parts.find((p) => p.id === partId);
    if (!part) return;
    part.visible = visible;
    const mesh = slot.model.skinnedMeshes[part.meshIndex];
    if (!mesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const mat = mats[part.materialIndex];
    if (mat) mat.visible = visible;
    this.syncSlotClothesCover(slot);
    this.syncSlotOutlineMeshes(slot);
    this.shadowDirty = true;
    this.wakeLoop();
  }

  setAllPartsVisible(visible: boolean) {
    const slot = this.activeCharacter;
    if (!slot) return;
    for (const part of slot.model.parts) {
      part.visible = visible;
      const mesh = slot.model.skinnedMeshes[part.meshIndex];
      const mats = mesh ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      const mat = mats[part.materialIndex];
      if (mat) mat.visible = visible;
    }
    this.syncSlotClothesCover(slot);
    this.syncSlotOutlineMeshes(slot);
    this.shadowDirty = true;
    this.wakeLoop();
  }

  setBonePoseOffset(boneName: string, offset: BonePoseOffset) {
    const slot = this.activeCharacter;
    if (!slot) return;
    slot.poseOverrides.set(boneName, offset);
    this.syncCompiledPoseOverrides(slot);
    this.shadowDirty = true;
    this.wakeLoop();
  }

  resetSingleBoneOffset(boneName: string) {
    const slot = this.activeCharacter;
    if (!slot || !boneName) return;
    slot.poseOverrides.delete(boneName);
    this.syncCompiledPoseOverrides(slot);
    this.shadowDirty = true;
    this.wakeLoop();
  }

  clearPoseOverrides() {
    const slot = this.activeCharacter;
    if (!slot) return;
    slot.poseOverrides.clear();
    slot.compiledPoseOverrides = [];
    this.rebuildSlotDynamicBoneCache(slot);
    this.shadowDirty = true;
    this.wakeLoop();
  }

  mirrorActivePose(): Record<string, BonePoseOffset> {
    const slot = this.activeCharacter;
    if (!slot) return {};
    const swapLR = (name: string): string => {
      if (name.startsWith('左')) return '右' + name.slice(1);
      if (name.startsWith('右')) return '左' + name.slice(1);
      if (/_l\b/i.test(name)) return name.replace(/_l\b/i, '_r');
      if (/_r\b/i.test(name)) return name.replace(/_r\b/i, '_l');
      return name;
    };
    const nextMap = new Map<string, BonePoseOffset>();
    slot.poseOverrides.forEach((off, bName) => {
      const targetName = swapLR(bName);
      nextMap.set(targetName, { rx: off.rx, ry: -off.ry, rz: -off.rz });
    });
    slot.poseOverrides = nextMap;
    this.syncCompiledPoseOverrides(slot);
    this.shadowDirty = true;
    this.wakeLoop();
    const out: Record<string, BonePoseOffset> = {};
    slot.poseOverrides.forEach((v, k) => { out[k] = v; });
    return out;
  }

  copyActivePose(): boolean {
    const slot = this.activeCharacter;
    if (!slot) return false;
    const copy: Record<string, BonePoseOffset> = {};
    slot.poseOverrides.forEach((v, k) => { copy[k] = { ...v }; });
    this.copiedPoseClipboard = copy;
    return true;
  }

  pastePoseToActive(): Record<string, BonePoseOffset> | null {
    const slot = this.activeCharacter;
    if (!slot || !this.copiedPoseClipboard) return null;
    slot.poseOverrides.clear();
    Object.entries(this.copiedPoseClipboard).forEach(([k, v]) => {
      slot.poseOverrides.set(k, { ...v });
    });
    this.syncCompiledPoseOverrides(slot);
    this.shadowDirty = true;
    this.wakeLoop();
    return { ...this.copiedPoseClipboard };
  }

  setMorphWeight(morphName: string, weight: number) {
    const slot = this.activeCharacter;
    if (!slot) return;
    slot.morphOverrides.set(morphName, weight);
    this.syncCompiledMorphOverrides(slot);
    this.wakeLoop();
  }

  applyMorphPreset(preset: MorphQuickPreset): Record<string, number> {
    const slot = this.activeCharacter;
    if (!slot) return {};
    slot.morphOverrides.clear();
    const setMatching = (pattern: RegExp, weight: number) => {
      for (const mn of slot.model.morphNames) {
        if (pattern.test(mn.trim())) {
          slot.morphOverrides.set(mn, weight);
        }
      }
    };
    if (preset === 'smile') {
      setMatching(/^(笑い|にこり|smile|happy|にやり|あ|mouth_?smile)$/i, 0.85);
    } else if (preset === 'wink') {
      setMatching(/^(ウィンク|ウィンク左|wink|wink_l|笑い)$/i, 0.95);
    } else if (preset === 'surprised') {
      setMatching(/^(びっくり|驚き|surprise|お|o|見開き)$/i, 0.9);
    } else if (preset === 'shy') {
      setMatching(/^(照れ|赤面|blush|困る|shy|にこり)$/i, 0.85);
    }
    this.syncCompiledMorphOverrides(slot);
    this.wakeLoop();
    const out: Record<string, number> = {};
    slot.morphOverrides.forEach((v, k) => { out[k] = v; });
    return out;
  }

  applyPosePreset(preset: ExtendedPosePreset) {
    const slot = this.activeCharacter;
    if (!slot) return;
    this.shadowDirty = true;
    slot.poseOverrides.clear();
    if (preset === 't_pose') {
      slot.compiledPoseOverrides = [];
      this.wakeLoop();
      return;
    }

    if (preset === 'model_pose') {
      slot.poseOverrides.set('腰', { rx: 0, ry: 0.22, rz: 0.08 });
      slot.poseOverrides.set('上半身', { rx: -0.05, ry: -0.18, rz: -0.06 });
      slot.poseOverrides.set('頭', { rx: 0.05, ry: -0.08, rz: 0.08 });
      slot.poseOverrides.set('左腕', { rx: 0.15, ry: 0, rz: 0.95 });
      slot.poseOverrides.set('左ひじ', { rx: 0, ry: 0, rz: 0.55 });
      slot.poseOverrides.set('右腕', { rx: 0.2, ry: 0, rz: -1.1 });
      slot.poseOverrides.set('右ひじ', { rx: -0.3, ry: 0, rz: -0.45 });
      slot.poseOverrides.set('左足', { rx: -0.08, ry: 0, rz: -0.04 });
      slot.poseOverrides.set('右足', { rx: 0.08, ry: 0, rz: 0.07 });
    } else if (preset === 'hip_sway') {
      slot.poseOverrides.set('腰', { rx: 0.06, ry: -0.25, rz: -0.22 });
      slot.poseOverrides.set('上半身', { rx: -0.06, ry: 0.22, rz: 0.18 });
      slot.poseOverrides.set('左腕', { rx: 0.25, ry: 0, rz: 0.85 });
      slot.poseOverrides.set('右腕', { rx: -0.1, ry: 0, rz: -0.95 });
    } else if (preset === 'sit') {
      slot.poseOverrides.set('センター', { rx: 0, ry: 0, rz: 0 });
      slot.poseOverrides.set('下半身', { rx: 0.2, ry: 0, rz: 0 });
      slot.poseOverrides.set('左足', { rx: -1.35, ry: 0, rz: -0.08 });
      slot.poseOverrides.set('右足', { rx: -1.35, ry: 0, rz: 0.08 });
      slot.poseOverrides.set('左ひざ', { rx: 1.4, ry: 0, rz: 0 });
      slot.poseOverrides.set('右ひざ', { rx: 1.4, ry: 0, rz: 0 });
      slot.poseOverrides.set('左腕', { rx: 0.15, ry: 0, rz: -0.85 });
      slot.poseOverrides.set('右腕', { rx: 0.15, ry: 0, rz: 0.85 });
    } else if (preset === 'jump') {
      slot.poseOverrides.set('上半身', { rx: -0.12, ry: 0, rz: 0 });
      slot.poseOverrides.set('頭', { rx: -0.08, ry: 0, rz: 0 });
      slot.poseOverrides.set('左腕', { rx: -0.2, ry: 0, rz: 0.65 });
      slot.poseOverrides.set('右腕', { rx: -0.2, ry: 0, rz: -0.65 });
      slot.poseOverrides.set('左ひじ', { rx: 0.35, ry: 0, rz: 0.4 });
      slot.poseOverrides.set('右ひじ', { rx: 0.35, ry: 0, rz: -0.4 });
      slot.poseOverrides.set('左足', { rx: -0.45, ry: 0, rz: -0.12 });
      slot.poseOverrides.set('右足', { rx: 0.28, ry: 0, rz: 0.12 });
      slot.poseOverrides.set('左ひざ', { rx: 1.15, ry: 0, rz: 0 });
      slot.poseOverrides.set('右ひざ', { rx: 0.45, ry: 0, rz: 0 });
    } else {
      slot.poseOverrides.set('左腕', { rx: 0.05, ry: 0, rz: -1.05 });
      slot.poseOverrides.set('右腕', { rx: 0.05, ry: 0, rz: 1.05 });
    }
    this.syncCompiledPoseOverrides(slot);
    this.wakeLoop();
  }

  private onWalkKeyDown = (e: KeyboardEvent) => {
    if (this.cameraMode !== 'walk') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyQ' ||
      code === 'KeyE' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    ) {
      this.walkKeys.add(code);
      this.wakeLoop();
    }
  };

  private onWalkKeyUp = (e: KeyboardEvent) => {
    this.walkKeys.delete(e.code);
  };

  private onWalkWindowBlur = () => {
    this.walkKeys.clear();
    this.walkInputX = 0;
    this.walkInputZ = 0;
    this.walkInputY = 0;
    this.walkLookActive = false;
    this.walkLookPointerId = -1;
  };

  setWalkInput(strafeX: number, moveZ: number, vertY = 0, sprint = false) {
    this.walkInputX = THREE.MathUtils.clamp(strafeX, -1, 1);
    this.walkInputZ = THREE.MathUtils.clamp(moveZ, -1, 1);
    this.walkInputY = THREE.MathUtils.clamp(vertY, -1, 1);
    this.walkSprint = Boolean(sprint);
    if (Math.abs(this.walkInputX) > 0.01 || Math.abs(this.walkInputZ) > 0.01 || Math.abs(this.walkInputY) > 0.01) {
      this.wakeLoop();
    }
  }

  adjustWalkEyeHeight(delta: number) {
    this.walkEyeHeight = THREE.MathUtils.clamp(this.walkEyeHeight + delta, 0.55, 3.8);
    this.wakeLoop();
  }

  resetWalkCamera() {
    const active = this.activeCharacter;
    const h = active?.model.modelHeight || this.model?.modelHeight || 1.65;
    this.walkEyeHeight = THREE.MathUtils.clamp(h * 0.88, 1.1, 1.8);
    const tx = active?.posX ?? 0;
    const tz = active?.posZ ?? 0;
    const floorY = active?.posY ?? 0;
    const rotY = active?.rotationY ?? 0;
    this.walkFloorY = floorY;
    this.walkPos.set(
      tx + Math.sin(rotY) * 2.8,
      floorY + this.walkEyeHeight,
      tz + Math.cos(rotY) * 2.8
    );
    this.walkYaw = rotY;
    this.walkPitch = -0.04;
    this.walkBobPhase = 0;
    this.lastWalkRayX = NaN;
    this.lastWalkRayZ = NaN;
    this.lastWalkSampleY = null;
    this.wakeLoop();
  }

  setCameraMode(mode: CameraViewMode) {
    const prevMode = this.cameraMode;
    this.camTransitionActive = false;
    this.cameraMode = mode;
    this.useVMDCamera = mode === 'vmd';

    if (prevMode === 'walk' && mode !== 'walk') {
      this.walkKeys.clear();
      this.walkInputX = 0;
      this.walkInputZ = 0;
      this.walkInputY = 0;
      this.walkLookActive = false;
      this.walkLookPointerId = -1;
      if (mode === 'free360') {
        this.camera.getWorldDirection(this._walkDirTmp);
        this.controls.target.copy(this.camera.position).addScaledVector(this._walkDirTmp, 2.8);
      }
    }

    if (mode === 'free360') {
      this.camera.up.set(0, 1, 0);
      this.controls.enabled = true;
      this.controls.update();
    } else if (mode === 'walk') {
      this.controls.enabled = false;
      this.camera.up.set(0, 1, 0);
      // Preserve current camera look direction & XZ position for zero-jump entry
      this.camera.getWorldDirection(this._walkDirTmp);
      this.walkYaw = Math.atan2(-this._walkDirTmp.x, -this._walkDirTmp.z);
      this.walkPitch = THREE.MathUtils.clamp(
        Math.asin(THREE.MathUtils.clamp(this._walkDirTmp.y, -0.98, 0.98)),
        -1.25,
        1.25
      );
      const baseFloor = this.activeCharacter?.posY ?? 0;
      this.walkFloorY = baseFloor;
      this.lastWalkRayX = NaN;
      this.lastWalkRayZ = NaN;
      this.lastWalkSampleY = null;
      this.walkPos.copy(this.camera.position);
      const relH = this.walkPos.y - baseFloor;
      if (relH < 0.55 || relH > 3.6) {
        this.walkEyeHeight = THREE.MathUtils.clamp(
          (this.activeCharacter?.model.modelHeight || 1.65) * 0.88,
          1.15,
          1.75
        );
        this.walkPos.y = baseFloor + this.walkEyeHeight;
      } else {
        this.walkEyeHeight = relH;
      }
      this.walkBobPhase = 0;
    } else {
      this.controls.enabled = false;
    }
    this.wakeLoop();
  }

  setAutoOrbit360(enabled: boolean) {
    this.autoOrbit360 = enabled;
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 2.0;
    this.wakeLoop();
  }

  setCameraFov(fovDeg: number) {
    this.camera.fov = THREE.MathUtils.clamp(fovDeg, 16, 85);
    this.camera.updateProjectionMatrix();
    this.wakeLoop();
  }

  setCameraFollowActive(enabled: boolean) {
    this.followActiveChar = enabled;
    this.hasPrevFollowPos = false;
    this.wakeLoop();
  }

  setAutoCenterMode(mode: AutoCenterMode) {
    this.autoCenterMode = mode;
    this.controls.enablePan = true;
    this.hasPrevAutoCenter = false;
    this.activePresetOffsetX = 0;
    if (mode !== 'off') {
      const center = this.computeLiveStageCenter(_liveCenter);
      if (center) {
        const dx = center.x - this.controls.target.x;
        const dy = center.y - this.controls.target.y;
        const dz = center.z - this.controls.target.z;
        this.controls.target.set(center.x, center.y, center.z);
        this.camera.position.x += dx;
        this.camera.position.y += dy;
        this.camera.position.z += dz;
        this.controls.update();
        this.prevAutoCenter.copy(center);
        this.hasPrevAutoCenter = true;
      }
    }
    this.wakeLoop();
  }

  setCameraPresetConfigs(configs: Record<CameraPreset, CameraPresetConfig>) {
    this.cameraPresetConfigs = configs;
  }

  setCustomCameraTrack(enabled: boolean, playing: boolean, keyframes: CustomCameraKeyframe[]) {
    this.customCameraEnabled = enabled;
    this.customCameraPlaying = playing;
    this.customCameraKeyframes = [...keyframes].sort((a, b) => a.frame - b.frame);
    if (enabled && playing && this.cameraMode === 'free360') {
      this.controls.enabled = false;
    } else if (this.cameraMode === 'free360') {
      this.controls.enabled = true;
    }
    this.wakeLoop();
  }

  private getCustomCameraDuration(): number {
    const kfs = this.customCameraKeyframes;
    if (!kfs || kfs.length === 0) return 8.0;
    return Math.max(2.0, kfs[kfs.length - 1].frame / 30);
  }

  private computeLiveStageCenter(out: THREE.Vector3): THREE.Vector3 | null {
    if (this.characters.length === 0) return null;
    if (this.autoCenterMode === 'all' && this.characters.length > 1) {
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let count = 0;
      for (let i = 0; i < this.characters.length; i++) {
        const s = this.characters[i];
        if (!s.visible) continue;
        const h = (s.model.modelHeight || 1.65) * s.scale;
        const hipBone = s.hitBones.hipCenterBone;
        if (hipBone) {
          hipBone.getWorldPosition(_pelvisWorld);
          sx += _pelvisWorld.x;
          sy += _pelvisWorld.y + h * 0.04;
          sz += _pelvisWorld.z;
        } else {
          sx += s.posX;
          sy += s.stageSurfaceY + s.posY + h * 0.56;
          sz += s.posZ;
        }
        count++;
      }
      if (count === 0) return null;
      out.set(sx / count, sy / count, sz / count);
      return out;
    }

    const slot = this.activeCharacter;
    if (!slot || !slot.visible) return null;
    const h = (slot.model.modelHeight || 1.65) * slot.scale;
    const hipBone = slot.hitBones.hipCenterBone;
    if (hipBone) {
      hipBone.getWorldPosition(_pelvisWorld);
      out.set(_pelvisWorld.x, _pelvisWorld.y + h * 0.04, _pelvisWorld.z);
    } else {
      out.set(slot.posX, slot.stageSurfaceY + slot.posY + h * 0.56, slot.posZ);
    }
    return out;
  }

  private slerpCameraAimPreservingRoll(
    aimPoint: THREE.Vector3,
    blend: number,
    rollAngle: number
  ) {
    if (blend <= 1e-4) return;
    const dx = aimPoint.x - this.camera.position.x;
    const dy = aimPoint.y - this.camera.position.y;
    const dz = aimPoint.z - this.camera.position.z;
    if (dx * dx + dy * dy + dz * dz < 0.04) return;
    if (dx * dx + dz * dz < 0.0004) return;

    _camAimMat.lookAt(this.camera.position, aimPoint, _camUpWorldTmp);
    _camAimQuat.setFromRotationMatrix(_camAimMat);
    if (Math.abs(rollAngle) > 1e-4) {
      _camRollRestoreQ.setFromAxisAngle(_camAxisZTmp, rollAngle);
      _camAimQuat.multiply(_camRollRestoreQ);
    }
    this.camera.quaternion.slerp(_camAimQuat, THREE.MathUtils.clamp(blend, 0, 1));
    this.camera.up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
  }

  private snapshotCurrentCameraParams() {
    const active = this.activeCharacter;
    const h = (active?.model.modelHeight || 1.65) * (active?.scale || 1);
    const cx = active?.posX || 0;
    const cy = active?.posY || 0;
    const cz = active?.posZ || 0;
    const charRotY = active?.rotationY || 0;

    const tgt = this.controls.target;
    const relX = this.camera.position.x - tgt.x;
    const relY = this.camera.position.y - tgt.y;
    const relZ = this.camera.position.z - tgt.z;
    const rawDist = Math.max(0.16, Math.hypot(relX, relY, relZ));
    const normDist = THREE.MathUtils.clamp(rawDist / Math.max(0.45, h / 1.65), 0.16, 7.0);

    let yawDeg = ((Math.atan2(relX, relZ) - charRotY) * 180) / Math.PI;
    while (yawDeg > 180) yawDeg -= 360;
    while (yawDeg < -180) yawDeg += 360;
    const horiz = Math.max(1e-4, Math.hypot(relX, relZ));
    const pitchDeg = THREE.MathUtils.clamp((Math.atan2(relY, horiz) * 180) / Math.PI, -88, 88);
    const targetYFrac = THREE.MathUtils.clamp((tgt.y - cy) / Math.max(0.4, h), -0.2, 1.3);

    const dxT = tgt.x - cx;
    const dzT = tgt.z - cz;
    const targetOffsetX = THREE.MathUtils.clamp(
      dxT * Math.cos(charRotY) - dzT * Math.sin(charRotY),
      -1.5,
      1.5
    );

    return {
      yawDeg: Math.round(yawDeg),
      pitchDeg: Math.round(pitchDeg),
      distance: +normDist.toFixed(2),
      targetYFrac: +targetYFrac.toFixed(2),
      targetOffsetX: +targetOffsetX.toFixed(2),
      fov: Math.round(this.camera.fov),
    };
  }

  captureCurrentViewAsPreset(presetId: CameraPreset): CameraPresetConfig {
    const prev = this.cameraPresetConfigs[presetId];
    const snap = this.snapshotCurrentCameraParams();
    const updated: CameraPresetConfig = {
      ...prev,
      ...snap,
    };
    this.cameraPresetConfigs[presetId] = updated;
    return updated;
  }

  captureCurrentViewAsKeyframe(
    frame: number,
    curve: CameraKeyframeCurve = 'smooth',
    presetTag?: CameraPreset
  ): CustomCameraKeyframe {
    const snap = this.snapshotCurrentCameraParams();
    return {
      id: `ckf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      frame: Math.max(0, Math.round(frame)),
      yawDeg: snap.yawDeg,
      pitchDeg: snap.pitchDeg,
      rollDeg: 0,
      distance: snap.distance,
      targetYFrac: snap.targetYFrac,
      targetOffsetX: snap.targetOffsetX,
      fov: snap.fov,
      curve,
      presetTag,
    };
  }

  previewCustomKeyframe(kf: CustomCameraKeyframe) {
    const active = this.activeCharacter;
    const h = (active?.model.modelHeight || 1.65) * (active?.scale || 1);
    const cx = active?.posX || 0;
    const cy = active?.posY || 0;
    const cz = active?.posZ || 0;
    const charRotY = active?.rotationY || 0;

    if (this.cameraMode === 'vmd') {
      this.setCameraMode('free360');
    }

    const dist = kf.distance * (h / 1.65);
    const yawRad = (kf.yawDeg * Math.PI) / 180 + charRotY;
    const pitchRad = THREE.MathUtils.clamp((kf.pitchDeg * Math.PI) / 180, -1.53, 1.53);
    const targetY = cy + h * kf.targetYFrac;

    const cosC = Math.cos(charRotY);
    const sinC = Math.sin(charRotY);
    this.activePresetOffsetX = kf.targetOffsetX * cosC;

    _camGoalTarget.set(cx + kf.targetOffsetX * cosC, targetY, cz - kf.targetOffsetX * sinC);
    const horiz = dist * Math.cos(pitchRad);
    _camGoalPos.set(
      _camGoalTarget.x + Math.sin(yawRad) * horiz,
      Math.max(-0.42, _camGoalTarget.y + Math.sin(pitchRad) * dist),
      _camGoalTarget.z + Math.cos(yawRad) * horiz
    );
    this.setCameraFov(kf.fov);
    this.camTransitionActive = true;
    this.wakeLoop();
  }

  focusCharacterFace(characterId?: string) {
    const slot = characterId
      ? this.characters.find((c) => c.id === characterId)
      : this.activeCharacter;
    if (!slot) return;
    if (this.cameraMode === 'vmd') {
      this.setCameraMode('free360');
    }
    const h = (slot.model.modelHeight || 1.65) * slot.scale;
    const headY = slot.posY + h * 0.85;
    this.activePresetOffsetX = 0;
    _camGoalTarget.set(slot.posX, headY, slot.posZ);
    const sinY = Math.sin(slot.rotationY);
    const cosY = Math.cos(slot.rotationY);
    _camGoalPos.set(slot.posX + sinY * 0.72, headY + 0.04, slot.posZ + cosY * 0.72);
    this.camTransitionActive = true;
    this.wakeLoop();
  }

  setCameraPreset(preset: CameraPreset) {
    const cfg = this.cameraPresetConfigs[preset] || cloneDefaultCameraPresets()[preset];
    const active = this.activeCharacter;
    const h = (active?.model.modelHeight || 1.65) * (active?.scale || 1);
    const cx = active?.posX || 0;
    const cy = active?.posY || 0;
    const cz = active?.posZ || 0;
    const charRotY = active?.rotationY || 0;
    const spread =
      this.characters.length > 1 && (preset === 'front' || preset === 'back' || preset === 'top')
        ? 1 + (this.characters.length - 1) * 0.2
        : 1;
    const dist = cfg.distance * (h / 1.65) * spread;
    const targetY = cy + h * cfg.targetYFrac;

    if (this.cameraMode === 'vmd') {
      this.setCameraMode('free360');
    }

    const cosC = Math.cos(charRotY);
    const sinC = Math.sin(charRotY);
    this.activePresetOffsetX = cfg.targetOffsetX * cosC;

    _camGoalTarget.set(cx + cfg.targetOffsetX * cosC, targetY, cz - cfg.targetOffsetX * sinC);
    this.camera.up.set(0, 1, 0);

    const yawRad = (cfg.yawDeg * Math.PI) / 180 + charRotY;
    const pitchRad = THREE.MathUtils.clamp((cfg.pitchDeg * Math.PI) / 180, -1.53, 1.53);
    const horiz = dist * Math.cos(pitchRad);

    _camGoalPos.set(
      _camGoalTarget.x + Math.sin(yawRad) * horiz,
      Math.max(-0.42, _camGoalTarget.y + Math.sin(pitchRad) * dist),
      _camGoalTarget.z + Math.cos(yawRad) * horiz
    );

    this.setCameraFov(cfg.fov);
    this.camTransitionActive = true;
    this.wakeLoop();
  }

  resetCameraView() {
    const h = this.model?.modelHeight || 1.65;
    const spread = this.characters.length > 1 ? 1 + (this.characters.length - 1) * 0.24 : 1;
    this.camTransitionActive = false;
    this.activePresetOffsetX = 0;
    this.setCameraMode('free360');
    this.camera.fov = 40;
    this.camera.up.set(0, 1, 0);
    this.camera.updateProjectionMatrix();
    const center = this.computeLiveStageCenter(_liveCenter);
    const tx = center?.x ?? 0;
    const ty = center?.y ?? h * 0.56;
    const tz = center?.z ?? 0;
    this.controls.target.set(tx, ty, tz);
    this.camera.position.set(tx, ty + h * 0.12, tz + h * 1.68 * spread);
    this.controls.update();
    this.wakeLoop();
  }

  private syncOutlineViewportUniforms(physW: number, physH: number, dpr: number) {
    for (let i = 0; i < this.characters.length; i++) {
      const slot = this.characters[i];
      if (!slot.visible) continue;
      slot.uniforms.uOutlineViewport.value.set(
        Math.max(64, physW),
        Math.max(64, physH),
        Math.max(0.5, dpr),
        0
      );
    }
  }

  private isLiveScreenEnabled(): boolean {
    return (this.stageConfig.tvScreenMode ?? 'live') !== 'original';
  }

  private hasActiveLiveScreens(): boolean {
    return this.isLiveScreenEnabled() && this.liveScreenMaterials.length > 0;
  }

  private getScreenCaptureBlackTexture(): THREE.DataTexture {
    if (!this.screenCaptureBlackTex) {
      const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.NoColorSpace;
      tex.userData.isSharedDummy = true;
      tex.needsUpdate = true;
      this.screenCaptureBlackTex = tex;
    }
    return this.screenCaptureBlackTex;
  }

  private releaseScreenCaptureTexture() {
    if (this.screenCaptureTex) {
      this.screenCaptureTex.dispose();
      this.screenCaptureTex = null;
    }
    this.screenCaptureTexW = 0;
    this.screenCaptureTexH = 0;
    this.screenCaptureHasValidFrame = false;
  }

  private resetScreenCaptureForResize() {
    const domW = Math.max(1, this.renderer.domElement.width);
    const domH = Math.max(1, this.renderer.domElement.height);
    if (this.screenCaptureTex && (this.screenCaptureTexW !== domW || this.screenCaptureTexH !== domH)) {
      this.releaseScreenCaptureTexture();
    }
    if (this.liveScreenMaterials.length > 0) {
      this.syncLiveScreenMaterials();
    }
  }

  private computeMaterialScreenUvAspect(targetMat: THREE.Material): number {
    let weightedAspect = 0;
    let totalWeight = 0;
    const roots: THREE.Object3D[] = [];
    const stObj = this.stageBuilder.getImportedStageObject();
    if (stObj) {
      this.stageBuilder.importedStageGroup.updateMatrixWorld(true);
      roots.push(stObj);
    }
    for (let c = 0; c < this.characters.length; c++) {
      this.characters[c].model.root.updateMatrixWorld(true);
      roots.push(this.characters[c].model.root);
    }

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const dp1 = new THREE.Vector3();
    const dp2 = new THREE.Vector3();
    const dPdu = new THREE.Vector3();
    const dPdv = new THREE.Vector3();
    const cross = new THREE.Vector3();
    const uv0 = new THREE.Vector2();
    const uv1 = new THREE.Vector2();
    const uv2 = new THREE.Vector2();
    const bbox = new THREE.Box3();
    const bSize = new THREE.Vector3();

    for (let r = 0; r < roots.length; r++) {
      roots[r].traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
        const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const matSlot = arr.indexOf(targetMat);
        if (matSlot < 0) return;

        const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
        if (!posAttr || posAttr.count < 3) return;
        const indexAttr = mesh.geometry.getIndex();
        const totalIdx = indexAttr ? indexAttr.count : posAttr.count;
        const groups = mesh.geometry.groups;

        const scanRange = (start: number, count: number) => {
          const end = Math.min(totalIdx, start + count);
          for (let k = start; k + 2 < end; k += 3) {
            const i0 = indexAttr ? indexAttr.getX(k) : k;
            const i1 = indexAttr ? indexAttr.getX(k + 1) : k + 1;
            const i2 = indexAttr ? indexAttr.getX(k + 2) : k + 2;
            if (i0 >= posAttr.count || i1 >= posAttr.count || i2 >= posAttr.count) continue;
            p0.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
            p1.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
            p2.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);
            bbox.expandByPoint(p0).expandByPoint(p1).expandByPoint(p2);
            if (!uvAttr || i0 >= uvAttr.count || i1 >= uvAttr.count || i2 >= uvAttr.count) continue;
            uv0.fromBufferAttribute(uvAttr, i0);
            uv1.fromBufferAttribute(uvAttr, i1);
            uv2.fromBufferAttribute(uvAttr, i2);
            const du1 = uv1.x - uv0.x;
            const dv1 = uv1.y - uv0.y;
            const du2 = uv2.x - uv0.x;
            const dv2 = uv2.y - uv0.y;
            const det = du1 * dv2 - du2 * dv1;
            if (Math.abs(det) < 1e-7) continue;
            dp1.subVectors(p1, p0);
            dp2.subVectors(p2, p0);
            const invDet = 1 / det;
            dPdu.set(
              (dp1.x * dv2 - dp2.x * dv1) * invDet,
              (dp1.y * dv2 - dp2.y * dv1) * invDet,
              (dp1.z * dv2 - dp2.z * dv1) * invDet
            );
            dPdv.set(
              (dp2.x * du1 - dp1.x * du2) * invDet,
              (dp2.y * du1 - dp1.y * du2) * invDet,
              (dp2.z * du1 - dp1.z * du2) * invDet
            );
            const wLen = dPdu.length();
            const hLen = dPdv.length();
            if (wLen > 1e-4 && hLen > 1e-4) {
              const area = cross.crossVectors(dp1, dp2).length() * 0.5;
              if (area > 1e-7) {
                weightedAspect += THREE.MathUtils.clamp(wLen / hLen, 0.25, 4.0) * area;
                totalWeight += area;
              }
            }
          }
        };

        if (arr.length > 1 && groups.length > 0) {
          for (let g = 0; g < groups.length; g++) {
            if ((groups[g].materialIndex ?? 0) === matSlot) {
              scanRange(groups[g].start, groups[g].count);
            }
          }
        } else {
          scanRange(0, totalIdx);
        }
      });
    }

    if (totalWeight > 1e-6) {
      return THREE.MathUtils.clamp(weightedAspect / totalWeight, 0.25, 4.0);
    }
    if (!bbox.isEmpty()) {
      bbox.getSize(bSize);
      const horiz = Math.max(bSize.x, bSize.z);
      if (bSize.y > 1e-4 && horiz > 1e-4) {
        return THREE.MathUtils.clamp(horiz / bSize.y, 0.25, 4.0);
      }
    }
    return 16 / 9;
  }

  private refreshLiveScreenMaterialList() {
    this.liveScreenMaterials.length = 0;
    const stageMats = this.stageBuilder.getImportedStageMaterials();
    for (let i = 0; i < stageMats.length; i++) {
      const m = stageMats[i];
      if (m?.userData?.isLiveScreenBmp) {
        m.userData.liveScreenQuadAspect = this.computeMaterialScreenUvAspect(m);
        this.liveScreenMaterials.push(m);
      }
    }
    for (let c = 0; c < this.characters.length; c++) {
      this.characters[c].model.originalMaterials.forEach((_, mat) => {
        if (mat.userData?.isLiveScreenBmp) {
          mat.userData.liveScreenQuadAspect = this.computeMaterialScreenUvAspect(mat);
          this.liveScreenMaterials.push(mat);
        }
      });
    }
    if (this.liveScreenMaterials.length === 0 || !this.isLiveScreenEnabled()) {
      this.releaseScreenCaptureTexture();
    }
    this.syncLiveScreenMaterials();
  }

  private syncLiveScreenMaterials() {
    if (this.liveScreenMaterials.length === 0) return;
    const liveMode = this.isLiveScreenEnabled();
    const coverFit = (this.stageConfig.tvScreenFit ?? 'cover') !== 'stretch';
    const domW = Math.max(1, this.renderer.domElement.width);
    const domH = Math.max(1, this.renderer.domElement.height);
    const viewAspect = domW / domH;
    const activeTex = liveMode
      ? this.screenCaptureHasValidFrame && this.screenCaptureTex
        ? this.screenCaptureTex
        : this.getScreenCaptureBlackTexture()
      : null;

    for (let i = 0; i < this.liveScreenMaterials.length; i++) {
      const std = this.liveScreenMaterials[i] as THREE.MeshStandardMaterial;
      if (!std) continue;
      if (std.userData.liveScreenOrigAlphaTest === undefined) {
        std.userData.liveScreenOrigAlphaTest = std.alphaTest;
      }
      if (!std.userData.liveScreenOrigColor && std.color) {
        std.userData.liveScreenOrigColor = std.color.clone();
      }
      const prevHasMap = Boolean(std.map);
      const prevAlphaCut = std.alphaTest > 0;
      const stLu = std.userData.stageMatUniforms as StageMaterialLocalUniforms | undefined;
      const chLu = std.userData.localUniforms as CharacterMaterialLocalUniforms | undefined;

      if (liveMode) {
        if (std.map !== activeTex) {
          std.map = activeTex;
        }
        if (std.color) std.color.setRGB(1, 1, 1);
        std.alphaTest = 0;

        let scaleX = 1.0;
        let scaleY = 1.0;
        let offX = 0.0;
        let offY = 0.0;
        if (coverFit) {
          const quadAspect =
            typeof std.userData.liveScreenQuadAspect === 'number' && std.userData.liveScreenQuadAspect > 0.05
              ? (std.userData.liveScreenQuadAspect as number)
              : 16 / 9;
          if (viewAspect > quadAspect) {
            scaleX = quadAspect / viewAspect;
            offX = (1.0 - scaleX) * 0.5;
          } else {
            scaleY = viewAspect / quadAspect;
            offY = (1.0 - scaleY) * 0.5;
          }
        }
        if (stLu) {
          stLu.uMatHasMap.value = 1.0;
          stLu.uMatLiveScreen.value = 1.0;
          stLu.uMatScreenUvTransform.value.set(scaleX, scaleY, offX, offY);
        }
        if (chLu) {
          chLu.uMatLiveScreen.value = 1.0;
          chLu.uMatScreenUvTransform.value.set(scaleX, scaleY, offX, offY);
        }
        if (!prevHasMap || prevAlphaCut) {
          std.needsUpdate = true;
        }
      } else {
        const origMap = (std.userData.originalScreenMap as THREE.Texture | null | undefined) ?? null;
        if (std.map !== origMap) {
          std.map = origMap;
        }
        if (std.userData.liveScreenOrigColor && std.color) {
          std.color.copy(std.userData.liveScreenOrigColor as THREE.Color);
        }
        if (typeof std.userData.liveScreenOrigAlphaTest === 'number') {
          std.alphaTest = std.userData.liveScreenOrigAlphaTest;
        }
        if (stLu) {
          stLu.uMatHasMap.value = origMap ? 1.0 : 0.0;
          stLu.uMatLiveScreen.value = 0.0;
          stLu.uMatScreenUvTransform.value.set(1, 1, 0, 0);
        }
        if (chLu) {
          chLu.uMatLiveScreen.value = 0.0;
          chLu.uMatScreenUvTransform.value.set(1, 1, 0, 0);
        }
        const nextAlphaCut = std.alphaTest > 0;
        if (prevHasMap !== Boolean(origMap) || prevAlphaCut !== nextAlphaCut) {
          std.needsUpdate = true;
        }
      }
    }
  }

  private captureScreenCaptureTexture() {
    if (this.disposed || this.isContextLost || !this.hasActiveLiveScreens()) return;
    const domW = Math.max(1, this.renderer.domElement.width);
    const domH = Math.max(1, this.renderer.domElement.height);
    if (this.screenCaptureTex && (this.screenCaptureTexW !== domW || this.screenCaptureTexH !== domH)) {
      this.releaseScreenCaptureTexture();
    }
    if (!this.screenCaptureTex) {
      const tex = new THREE.FramebufferTexture(domW, domH);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.flipY = false;
      tex.colorSpace = THREE.NoColorSpace;
      tex.userData.isSharedDummy = true;
      this.screenCaptureTex = tex;
      this.screenCaptureTexW = domW;
      this.screenCaptureTexH = domH;
    }

    const prevRt = this.renderer.getRenderTarget();
    if (prevRt !== null) {
      this.renderer.setRenderTarget(null);
    }
    this.renderer.copyFramebufferToTexture(this.screenCaptureTex);
    if (prevRt !== null) {
      this.renderer.setRenderTarget(prevRt);
    }
    this.screenCaptureHasValidFrame = true;
    this.syncLiveScreenMaterials();
  }

  private renderGizmosOverlayPass(
    showGrid: boolean,
    showAxes: boolean,
    showRing: boolean
  ) {
    const charCount = this.characters.length;
    while (this._hdSavedCharVis.length < charCount) {
      this._hdSavedCharVis.push({
        rootVis: true,
        shadowVis: true,
        skelVis: false,
        mainVis: [],
        outlineVis: [],
      });
    }

    const prevRt = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    const prevBg = this.scene.background;
    const prevFog = this.scene.fog;
    const prevStage = this.stageBuilder.stageGroup.visible;
    const prevImported = this.stageBuilder.importedStageGroup.visible;
    const prevReflector = this.stageBuilder.stageReflectorGroup.visible;
    const prevKawaii = this.kawaiiStage.getStageGroup().visible;

    for (let i = 0; i < charCount; i++) {
      const slot = this.characters[i];
      const saved = this._hdSavedCharVis[i];
      saved.rootVis = slot.model.root.visible;
      saved.shadowVis = slot.contactShadow.visible;
      saved.outlineVis.length = slot.outlineMeshes.length;
      for (let oi = 0; oi < slot.outlineMeshes.length; oi++) {
        saved.outlineVis[oi] = slot.outlineMeshes[oi].outline.visible;
        slot.outlineMeshes[oi].outline.visible = false;
      }
      slot.model.root.visible = false;
      slot.contactShadow.visible = false;
    }

    try {
      this.scene.background = null;
      this.scene.fog = null;
      this.stageBuilder.stageGroup.visible = false;
      this.stageBuilder.importedStageGroup.visible = false;
      this.stageBuilder.stageReflectorGroup.visible = false;
      this.kawaiiStage.getStageGroup().visible = false;
      this.gridHelper.visible = showGrid;
      this.axesHelper.visible = showAxes;
      this.activeCharRing.visible = showRing;
      this.renderer.setRenderTarget(null);
      this.renderer.autoClear = false;
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.renderer.autoClear = prevAutoClear;
      this.renderer.setRenderTarget(prevRt);
      this.scene.background = prevBg;
      this.scene.fog = prevFog;
      this.stageBuilder.stageGroup.visible = prevStage;
      this.stageBuilder.importedStageGroup.visible = prevImported;
      this.stageBuilder.stageReflectorGroup.visible = prevReflector;
      this.kawaiiStage.getStageGroup().visible = prevKawaii;
      for (let i = 0; i < charCount; i++) {
        const slot = this.characters[i];
        const saved = this._hdSavedCharVis[i];
        slot.model.root.visible = saved.rootVis;
        slot.contactShadow.visible = saved.shadowVis;
        for (let oi = 0; oi < slot.outlineMeshes.length; oi++) {
          slot.outlineMeshes[oi].outline.visible = saved.outlineVis[oi] ?? true;
        }
      }
    }
  }

  private renderMainFrameWithCapture(usePostFX: boolean) {
    if (!this.hasActiveLiveScreens()) {
      this.renderSceneWithActivePipeline(usePostFX);
      return;
    }

    this.resetScreenCaptureForResize();
    this.syncLiveScreenMaterials();

    const prevGrid = this.gridHelper.visible;
    const prevAxes = this.axesHelper.visible;
    const prevRing = this.activeCharRing.visible;
    let anySkelVis = false;
    const charCount = this.characters.length;
    this._savedLiveSkelVis.length = charCount;
    for (let i = 0; i < charCount; i++) {
      const sk = this.characters[i].skeletonHelper;
      const vis = sk ? sk.visible : false;
      this._savedLiveSkelVis[i] = vis;
      if (vis) {
        anySkelVis = true;
        sk!.visible = false;
      }
    }
    const hasGizmos = prevGrid || prevAxes || prevRing || anySkelVis;
    if (hasGizmos) {
      this.gridHelper.visible = false;
      this.axesHelper.visible = false;
      this.activeCharRing.visible = false;
    }

    try {
      this.renderSceneWithActivePipeline(usePostFX);
      const shouldCaptureThisFrame =
        !this.isExportRecording || this.recordingTargetFps >= 60 || this.recordingFrameSkip;
      if (shouldCaptureThisFrame) {
        this.captureScreenCaptureTexture();
      }
    } finally {
      this.gridHelper.visible = prevGrid;
      this.axesHelper.visible = prevAxes;
      this.activeCharRing.visible = prevRing;
      for (let i = 0; i < charCount; i++) {
        const sk = this.characters[i].skeletonHelper;
        if (sk && this._savedLiveSkelVis[i] !== undefined) {
          sk.visible = this._savedLiveSkelVis[i];
        }
      }
    }

    if (hasGizmos) {
      this.renderGizmosOverlayPass(prevGrid, prevAxes, prevRing);
    }
  }

  private renderSceneWithActivePipeline(usePostFX: boolean) {
    const hdOverlay = this.isHdOutlineOverlayActive();
    const useComposer = (usePostFX || hdOverlay) && !this.isSoftwareGl;
    const w = this.lastViewportW || this.container.clientWidth || window.innerWidth;
    const h = this.lastViewportH || this.container.clientHeight || window.innerHeight;
    const sceneDpr = this.isExportRecording ? this.renderer.getPixelRatio() : this.computeScenePixelRatio();
    const scenePhysW = Math.max(1, Math.round(w * sceneDpr));
    const scenePhysH = Math.max(1, Math.round(h * sceneDpr));

    if (useComposer) {
      this.ensureComposer();
      if (hdOverlay && this.composer && this.uberPostPass) {
        this.renderHdOutlineOverlayFrame(scenePhysW, scenePhysH);
        return;
      }
      if (this.composer) {
        this.composer.renderToScreen = true;
        if (this.uberPostPass) this.uberPostPass.needsSwap = false;
        this.syncOutlineViewportUniforms(scenePhysW, scenePhysH, sceneDpr);
        this.composer.render();
        return;
      }
    }

    const domW = Math.max(1, this.renderer.domElement.width);
    const domH = Math.max(1, this.renderer.domElement.height);
    this.renderer.toneMappingExposure = this.advancedRender.colorGrading.exposure;
    this.syncOutlineViewportUniforms(domW, domH, this.renderer.getPixelRatio());
    this.renderer.render(this.scene, this.camera);
  }

  private renderHdOutlineOverlayFrame(_scenePhysW: number, _scenePhysH: number) {
    if (!this.composer || !this.uberPostPass) return;

    const charCount = this.characters.length;
    while (this._hdSavedCharVis.length < charCount) {
      this._hdSavedCharVis.push({
        rootVis: true,
        shadowVis: true,
        skelVis: false,
        mainVis: [],
        outlineVis: [],
      });
    }

    const prevBg = this.scene.background;
    const prevFog = this.scene.fog;
    const prevAutoClear = this.renderer.autoClear;
    const prevRt = this.renderer.getRenderTarget();
    const prevGrid = this.gridHelper.visible;
    const prevAxes = this.axesHelper.visible;
    const prevRing = this.activeCharRing.visible;
    const prevStage = this.stageBuilder.stageGroup.visible;
    const prevImported = this.stageBuilder.importedStageGroup.visible;
    const prevReflector = this.stageBuilder.stageReflectorGroup.visible;
    const prevKawaii = this.kawaiiStage.getStageGroup().visible;

    for (let i = 0; i < charCount; i++) {
      const slot = this.characters[i];
      const saved = this._hdSavedCharVis[i];
      saved.rootVis = slot.model.root.visible;
      saved.shadowVis = slot.contactShadow.visible;
      saved.skelVis = slot.skeletonHelper ? slot.skeletonHelper.visible : false;

      const meshes = slot.model.skinnedMeshes;
      saved.mainVis.length = meshes.length;
      for (let mi = 0; mi < meshes.length; mi++) {
        saved.mainVis[mi] = meshes[mi].visible;
      }

      const outs = slot.outlineMeshes;
      saved.outlineVis.length = outs.length;
      for (let oi = 0; oi < outs.length; oi++) {
        saved.outlineVis[oi] = outs[oi].outline.visible;
        outs[oi].outline.visible = false;
        if (outs[oi].depthMesh) outs[oi].depthMesh!.visible = false;
      }
    }

    try {
      // 1. Render low-res scene + stage + PostFX into composer.readBuffer without outlines
      this.composer.renderToScreen = false;
      this.uberPostPass.needsSwap = true;
      this.composer.render();
      this.composer.renderToScreen = true;
      this.uberPostPass.needsSwap = false;

      // 2. Upscale low-res PostFX result onto native HD backbuffer
      this.renderer.setRenderTarget(null);
      this.renderer.autoClear = false;
      this.renderer.clear(true, true, false);
      const quad = this.ensureHdBlitQuad();
      this.hdBlitMat!.uniforms.tDiffuse.value = this.composer.readBuffer.texture;
      quad.render(this.renderer);

      // 3. HD Character Depth Prepass (colorWrite=false) at full native DPI
      this.scene.background = null;
      this.scene.fog = null;
      this.stageBuilder.stageGroup.visible = false;
      this.stageBuilder.importedStageGroup.visible = false;
      this.stageBuilder.stageReflectorGroup.visible = false;
      this.kawaiiStage.getStageGroup().visible = false;
      this.gridHelper.visible = false;
      this.axesHelper.visible = false;
      this.activeCharRing.visible = false;

      for (let i = 0; i < charCount; i++) {
        const slot = this.characters[i];
        const saved = this._hdSavedCharVis[i];
        slot.contactShadow.visible = false;
        if (slot.skeletonHelper) slot.skeletonHelper.visible = false;
        const outs = slot.outlineMeshes;
        for (let oi = 0; oi < outs.length; oi++) {
          if (outs[oi].depthMesh) {
            outs[oi].depthMesh!.visible =
              slot.visible &&
              saved.rootVis &&
              outs[oi].main.parent !== null &&
              (saved.outlineVis[oi] || outs[oi].main.visible);
          }
        }
        const meshes = slot.model.skinnedMeshes;
        for (let mi = 0; mi < meshes.length; mi++) {
          meshes[mi].visible = false;
        }
      }
      this.renderer.render(this.scene, this.camera);

      // 4. Crisp HD Ink Outlines pass tested against HD character depth
      const hdPhysW = Math.max(1, this.renderer.domElement.width);
      const hdPhysH = Math.max(1, this.renderer.domElement.height);
      const hdDpr = this.renderer.getPixelRatio();
      this.syncOutlineViewportUniforms(hdPhysW, hdPhysH, hdDpr);
      for (let i = 0; i < charCount; i++) {
        const slot = this.characters[i];
        const saved = this._hdSavedCharVis[i];
        const outs = slot.outlineMeshes;
        for (let oi = 0; oi < outs.length; oi++) {
          if (outs[oi].depthMesh) outs[oi].depthMesh!.visible = false;
          outs[oi].outline.visible = saved.outlineVis[oi];
        }
      }
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.composer.renderToScreen = true;
      this.uberPostPass.needsSwap = false;
      this.renderer.autoClear = prevAutoClear;
      this.renderer.setRenderTarget(prevRt);
      this.scene.background = prevBg;
      this.scene.fog = prevFog;
      this.stageBuilder.stageGroup.visible = prevStage;
      this.stageBuilder.importedStageGroup.visible = prevImported;
      this.stageBuilder.stageReflectorGroup.visible = prevReflector;
      this.kawaiiStage.getStageGroup().visible = prevKawaii;
      this.gridHelper.visible = prevGrid;
      this.axesHelper.visible = prevAxes;
      this.activeCharRing.visible = prevRing;

      for (let i = 0; i < charCount; i++) {
        const slot = this.characters[i];
        const saved = this._hdSavedCharVis[i];
        slot.model.root.visible = saved.rootVis;
        slot.contactShadow.visible = saved.shadowVis;
        if (slot.skeletonHelper) slot.skeletonHelper.visible = saved.skelVis;
        const meshes = slot.model.skinnedMeshes;
        for (let mi = 0; mi < meshes.length; mi++) {
          meshes[mi].visible = saved.mainVis[mi];
        }
        const outs = slot.outlineMeshes;
        for (let oi = 0; oi < outs.length; oi++) {
          if (outs[oi].depthMesh) outs[oi].depthMesh!.visible = false;
          outs[oi].outline.visible = saved.outlineVis[oi];
        }
      }
    }
  }

  capturePNG(transparentBg: boolean): string {
    if (!transparentBg) {
      const usePostFX = this.needsAnyPostFX();
      this.renderSceneWithActivePipeline(usePostFX);
      return this.renderer.domElement.toDataURL('image/png');
    }

    const prevBg = this.scene.background;
    const prevFog = this.scene.fog;
    const prevStage = this.stageBuilder.stageGroup.visible;
    const prevKawaii = this.kawaiiStage.getStageGroup().visible;
    const prevGrid = this.gridHelper.visible;
    const prevRing = this.activeCharRing.visible;
    const prevShadows = this.characters.map((c) => c.contactShadow.visible);
    const prevRt = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    const prevClearAlpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(_prevClearColTmp);

    const w = Math.max(1, this.renderer.domElement.width);
    const h = Math.max(1, this.renderer.domElement.height);
    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    let dataUrl = '';
    try {
      this.scene.background = null;
      this.scene.fog = null;
      this.stageBuilder.stageGroup.visible = false;
      this.kawaiiStage.getStageGroup().visible = false;
      this.gridHelper.visible = false;
      this.activeCharRing.visible = false;
      this.characters.forEach((c) => {
        c.contactShadow.visible = false;
      });
      this.syncOutlineViewportUniforms(w, h, this.renderer.getPixelRatio());

      this.renderer.setRenderTarget(rt);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.autoClear = true;
      this.renderer.clear(true, true, true);
      this.renderer.render(this.scene, this.camera);

      const pixels = new Uint8Array(w * h * 4);
      this.renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);

      const srgbLut = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        const lin = i / 255;
        const srgb = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
        srgbLut[i] = Math.min(255, Math.max(0, Math.round(srgb * 255)));
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = w;
      outCanvas.height = h;
      const ctx = outCanvas.getContext('2d');
      if (ctx) {
        const imgData = ctx.createImageData(w, h);
        const dst = imgData.data;
        const rowBytes = w * 4;
        for (let y = 0; y < h; y++) {
          const srcOff = (h - 1 - y) * rowBytes;
          const dstOff = y * rowBytes;
          for (let x = 0; x < rowBytes; x += 4) {
            const a = pixels[srcOff + x + 3];
            dst[dstOff + x] = srgbLut[pixels[srcOff + x]];
            dst[dstOff + x + 1] = srgbLut[pixels[srcOff + x + 1]];
            dst[dstOff + x + 2] = srgbLut[pixels[srcOff + x + 2]];
            dst[dstOff + x + 3] = a;
          }
        }
        ctx.putImageData(imgData, 0, 0);
        dataUrl = outCanvas.toDataURL('image/png');
      }
    } finally {
      this.renderer.setRenderTarget(prevRt);
      this.renderer.setClearColor(_prevClearColTmp, prevClearAlpha);
      this.renderer.autoClear = prevAutoClear;
      rt.dispose();

      this.scene.background = prevBg;
      this.scene.fog = prevFog;
      this.stageBuilder.stageGroup.visible = prevStage;
      this.kawaiiStage.getStageGroup().visible = prevKawaii;
      this.gridHelper.visible = prevGrid;
      this.activeCharRing.visible = prevRing;
      this.characters.forEach((c, idx) => {
        c.contactShadow.visible = prevShadows[idx];
      });
    }
    return dataUrl || this.renderer.domElement.toDataURL('image/png');
  }

  start60FPSRecording(
    quality: VideoExportQuality,
    onComplete: (blob: Blob, ext: string) => void,
    onError: (msg: string) => void
  ): () => void {
    const canvas = this.renderer.domElement;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      onError('Video MediaRecorder capture is not supported in this browser.');
      return () => {};
    }

    const origWidth = this.container.clientWidth || window.innerWidth;
    const origHeight = this.container.clientHeight || window.innerHeight;
    const nativeDpr = window.devicePixelRatio || 1;

    let rawW = origWidth;
    let rawH = origHeight;
    let maxEdge = 1280;
    let maxPixels = 1280 * 720;
    let targetFps = 60;
    let bitrate = 3_800_000;

    if (quality === 'mobile_720p_60') {
      const scale = Math.min(nativeDpr, 1.5);
      rawW = origWidth * scale;
      rawH = origHeight * scale;
      maxEdge = 1280;
      maxPixels = 1280 * 720;
      targetFps = 60;
      bitrate = 4_200_000;
    } else if (quality === 'hd_720p_30') {
      rawW = origWidth * Math.min(nativeDpr, 1.35);
      rawH = origHeight * Math.min(nativeDpr, 1.35);
      maxEdge = 1280;
      maxPixels = 1280 * 720;
      targetFps = 30;
      bitrate = 3_000_000;
    } else if (quality === 'lite_30') {
      rawW = origWidth;
      rawH = origHeight;
      maxEdge = 960;
      maxPixels = 960 * 540;
      targetFps = 30;
      bitrate = 2_400_000;
    } else if (quality === 'hd_1080p_30' || quality === 'native_30') {
      const scale = Math.min(nativeDpr, 1.75);
      rawW = origWidth * scale;
      rawH = origHeight * scale;
      maxEdge = 1920;
      maxPixels = 1920 * 1080;
      targetFps = 30;
      bitrate = 4_800_000;
    } else {
      // 'hd_1080p_60' | 'native_60'
      const scale = this.isMobileDevice ? Math.min(nativeDpr, 1.75) : Math.min(nativeDpr, 1.5);
      rawW = origWidth * scale;
      rawH = origHeight * scale;
      maxEdge = 1920;
      maxPixels = 1920 * 1080;
      targetFps = 60;
      bitrate = 6_200_000;
    }

    const edgeRatio = Math.max(rawW, rawH) > maxEdge ? maxEdge / Math.max(rawW, rawH) : 1;
    const pixelCount = rawW * edgeRatio * (rawH * edgeRatio);
    const pixelRatioCap = pixelCount > maxPixels ? Math.sqrt(maxPixels / Math.max(1, pixelCount)) : 1;
    const totalScale = edgeRatio * pixelRatioCap;

    // Hardware H.264 / MTK encoders require even (mod 2 === 0) dimensions for fast path
    const recW = Math.max(320, Math.round(rawW * totalScale) & ~1);
    const recH = Math.max(320, Math.round(rawH * totalScale) & ~1);

    this.isExportRecording = true;
    this.recordingTargetFps = targetFps;
    this.recordingFrameSkip = false;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(recW, recH, false);
    this.syncComposerSize();
    this.resetScreenCaptureForResize();

    const canRequestFrame =
      typeof window !== 'undefined' &&
      'CanvasCaptureMediaStreamTrack' in window &&
      typeof (
        window as unknown as {
          CanvasCaptureMediaStreamTrack?: { prototype?: { requestFrame?: unknown } };
        }
      ).CanvasCaptureMediaStreamTrack?.prototype?.requestFrame === 'function';

    // captureStream(0) + explicit requestFrame() post-render prevents 60Hz timer drift that locks Android MediaRecorder to 30fps
    const canvasStream = canRequestFrame ? canvas.captureStream(0) : canvas.captureStream(targetFps);
    const videoTrack = canvasStream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;
    this.activeRecordTrack = canRequestFrame && videoTrack ? videoTrack : null;

    const audioTracks = audioSyncManager.getRecordingAudioTracks();
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    // Strictly prefer hardware-accelerated H.264 / VP8 over CPU-heavy VP9 on mobile GPUs
    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=h264,opus',
      'video/webm;codecs=h264',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp8',
      'video/webm',
    ];

    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

    const restoreRenderer = () => {
      this.isExportRecording = false;
      this.activeRecordTrack = null;
      canvasStream.getTracks().forEach((t) => t.stop());
      if (!this.disposed) {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this.renderer.setPixelRatio(this.computeTargetPixelRatio());
        this.renderer.setSize(w, h);
        this.syncComposerSize();
        this.resetScreenCaptureForResize();
      }
    };

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: bitrate,
        ...(audioTracks.length > 0 ? { audioBitsPerSecond: 128_000 } : {}),
      });
    } catch {
      restoreRenderer();
      onError('Could not initialize video encoder on this device.');
      return () => {};
    }

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      restoreRenderer();
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      onComplete(blob, ext);
    };

    // Larger 2s muxer timeslice avoids frequent blob/chunk GC spikes mid-recording
    recorder.start(2000);
    this.activeRecordTrack?.requestFrame?.();

    return () => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
  }

  private startLoop() {
    const tick = (rafTs?: number) => {
      if (this.disposed) return;

      const pacingNow = typeof rafTs === 'number' && rafTs > 0 ? rafTs : performance.now();
      const targetFps = this.getTargetRenderFps();
      if (targetFps < 60 && !this.isSoftwareGl && !this.isExportRecording) {
        const intervalMs = 1000 / targetFps;
        const vsyncMargin = Math.min(7.5, intervalMs * 0.24);
        if (this.lastRenderPacingMs === 0) {
          this.lastRenderPacingMs = pacingNow;
        } else {
          const elapsedSinceTarget = pacingNow - this.lastRenderPacingMs;
          if (elapsedSinceTarget < intervalMs - vsyncMargin) {
            this.frameId = requestAnimationFrame(tick);
            return;
          }
          // Phase-locked grid accumulator prevents Android rAF dispatch jitter from skipping 30fps down to 20fps
          if (elapsedSinceTarget > intervalMs * 1.45) {
            this.lastRenderPacingMs = pacingNow;
          } else {
            this.lastRenderPacingMs = Math.min(pacingNow, this.lastRenderPacingMs + intervalMs);
          }
        }
      } else {
        this.lastRenderPacingMs = pacingNow;
      }

      if (this.lastRenderedTimestampMs > 0) {
        const actualDeltaMs = pacingNow - this.lastRenderedTimestampMs;
        const expectedIntervalMs = targetFps < 60 ? 1000 / targetFps : 16.67;
        if (actualDeltaMs > expectedIntervalMs * 1.38) {
          this.pacerCadenceMisses++;
        }
      }
      this.lastRenderedTimestampMs = pacingNow;

      this.pollGpuTimerQueries();

      const workStartMs = performance.now();
      const now = workStartMs;
      const wallDt = Math.max(0, (now - this.lastTickMs) / 1000);
      // Keep physics/damping clamped at <=50ms, but allow timeline clock up to 500ms so slow Native DPR frames never desync audio!
      const rawDt = Math.min(wallDt, 0.05);
      const timelineDt = Math.min(wallDt, 0.5);
      this.lastTickMs = now;
      const dt = timelineDt * this.playbackSpeed;

      // Measure real FPS, GPU timer & main-thread work duration to drive stable adaptive DPR without ping-ponging
      this.fpsFrameCount++;
      const fpsElapsed = now - this.fpsWindowStart;
      if (fpsElapsed >= 500) {
        const measuredFps = Math.round((this.fpsFrameCount * 1000) / fpsElapsed);
        const avgWorkMs = this.frameWorkMsSum / Math.max(1, this.fpsFrameCount);
        const cadenceMisses = this.pacerCadenceMisses;
        this.frameWorkMsSum = 0;
        this.pacerCadenceMisses = 0;
        this.lastMeasuredFps = measuredFps;
        this.callbacks.onFpsUpdate?.(measuredFps);

        const effectiveFrameMs = this.hasGpuTimerSample
          ? Math.max(avgWorkMs, this.smoothedGpuFrameMs)
          : avgWorkMs;

        const visibleCount = this.getVisibleCharacterCount();
        const dynResActive =
          this.advancedRender.quality.dynamicResolutionEnabled ||
          this.performanceMode === 'helio_60fps';
        if (
          this.resolutionPreset === 'custom' &&
          this.helioFastPath.enabled &&
          this.helioFastPath.allowDynamicResOnCustomScale &&
          !this.isTrueNativePreset() &&
          !this.isSoftwareGl &&
          !this.isExportRecording &&
          this.performanceMode !== 'native_max'
        ) {
          const dynTarget = targetFps;
          const minMul = Math.max(0.62, Math.min(0.92, this.advancedRender.quality.dynamicResMinScale * 0.82));
          const maxWorkBudgetMs = dynTarget <= 30 ? 24.0 : dynTarget <= 45 ? 17.5 : 15.8;
          const stepUpWorkMs = dynTarget <= 30 ? 15.5 : dynTarget <= 45 ? 11.5 : 9.8;
          const stepUpGpuMs = dynTarget <= 30 ? 19.0 : dynTarget <= 45 ? 13.5 : 11.8;
          const headroomOk =
            measuredFps >= dynTarget - 2 &&
            cadenceMisses === 0 &&
            avgWorkMs < stepUpWorkMs &&
            (!this.hasGpuTimerSample || this.smoothedGpuFrameMs < stepUpGpuMs);

          const needsDownscale =
            (measuredFps < dynTarget - 4 || effectiveFrameMs > maxWorkBudgetMs) &&
            this.customDynamicMultiplier > minMul;
          const severeDrop = measuredFps < dynTarget - 10;

          let nextMul = this.customDynamicMultiplier;
          if (needsDownscale) {
            this.customDynStepUpWindows = 0;
            this.customDynStepDownWindows++;
            if (severeDrop || this.customDynStepDownWindows >= 2) {
              this.customDynStepDownWindows = 0;
              const step = severeDrop ? 0.08 : 0.05;
              nextMul = Math.max(minMul, +(this.customDynamicMultiplier - step).toFixed(2));
            }
          } else {
            this.customDynStepDownWindows = 0;
            if (headroomOk && this.customDynamicMultiplier < 1.0) {
              this.customDynStepUpWindows++;
              if (this.customDynStepUpWindows >= 5) {
                this.customDynStepUpWindows = 0;
                nextMul = Math.min(1.0, +(this.customDynamicMultiplier + 0.04).toFixed(2));
              }
            } else if (!headroomOk) {
              this.customDynStepUpWindows = 0;
            }
          }
          if (
            Math.abs(nextMul - this.customDynamicMultiplier) >= 0.03 &&
            now - this.lastDynamicResizeMs >= (nextMul < this.customDynamicMultiplier ? 1200 : 3200)
          ) {
            this.customDynamicMultiplier = nextMul;
            this.lastDynamicResizeMs = now;
            const nextDpr = this.computeTargetPixelRatio();
            const cw = this.lastViewportW || this.container.clientWidth || window.innerWidth;
            const ch = this.lastViewportH || this.container.clientHeight || window.innerHeight;
            const targetPhysW = Math.max(1, Math.round(cw * nextDpr));
            const targetPhysH = Math.max(1, Math.round(ch * nextDpr));
            if (
              this.renderer.domElement.width !== targetPhysW ||
              this.renderer.domElement.height !== targetPhysH
            ) {
              this.renderer.setPixelRatio(nextDpr);
              this.renderer.setSize(cw, ch);
              this.syncComposerSize();
            }
          }
        } else if (
          dynResActive &&
          this.resolutionPreset !== 'custom' &&
          !this.isTrueNativePreset() &&
          !this.isSoftwareGl &&
          !this.isExportRecording
        ) {
          const dynTarget = this.advancedRender.quality.dynamicResolutionEnabled
            ? Math.min(targetFps, this.advancedRender.quality.dynamicResTargetFps)
            : targetFps;
          const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
          const customCap = nativeDpr;
          const qMinFloor = this.advancedRender.quality.dynamicResMinScale;
          const baseFloor = this.isMobileDevice ? Math.max(1.0, Math.min(visibleCount >= 3 ? 0.85 : qMinFloor, qMinFloor)) : 0.9;
          const minFloor = Math.min(customCap, baseFloor);
          const mobileMax =
            dynTarget <= 30
              ? (visibleCount >= 3 ? 1.15 : 1.35)
              : dynTarget <= 45
                ? (visibleCount >= 3 ? 1.05 : 1.2)
                : (visibleCount >= 3 ? 1.15 : 1.35);
          const maxCap = Math.min(
            customCap,
            this.isMobileDevice ? Math.min(nativeDpr, mobileMax) : Math.min(nativeDpr, 1.85)
          );
          const maxWorkBudgetMs = dynTarget <= 30 ? 23.0 : dynTarget <= 45 ? 16.5 : 15.5;
          const stepUpWorkMs = dynTarget <= 30 ? 15.0 : dynTarget <= 45 ? 11.0 : 9.5;
          const stepUpGpuMs = dynTarget <= 30 ? 18.5 : dynTarget <= 45 ? 13.0 : 11.5;
          const headroomOk =
            measuredFps >= dynTarget - 2 &&
            cadenceMisses === 0 &&
            avgWorkMs < stepUpWorkMs &&
            (!this.hasGpuTimerSample || this.smoothedGpuFrameMs < stepUpGpuMs);

          const needsDownscale =
            (measuredFps < dynTarget - 4 || effectiveFrameMs > maxWorkBudgetMs) &&
            this.dynamicDprScale > minFloor;
          const severeDrop = measuredFps < dynTarget - 10;

          let nextScale = this.dynamicDprScale;
          if (needsDownscale) {
            this.dprStepUpStableWindows = 0;
            this.dprStepDownStableWindows++;
            if (severeDrop || this.dprStepDownStableWindows >= 2) {
              this.dprStepDownStableWindows = 0;
              const step = severeDrop ? 0.09 : 0.06;
              nextScale = Math.max(minFloor, +(this.dynamicDprScale - step).toFixed(2));
            }
          } else {
            this.dprStepDownStableWindows = 0;
            if (headroomOk && this.dynamicDprScale < maxCap) {
              this.dprStepUpStableWindows++;
              if (this.dprStepUpStableWindows >= 8) {
                this.dprStepUpStableWindows = 0;
                nextScale = Math.min(maxCap, +(this.dynamicDprScale + 0.04).toFixed(2));
              }
            } else {
              if (!headroomOk) this.dprStepUpStableWindows = 0;
              if (this.dynamicDprScale > maxCap) {
                nextScale = maxCap;
              }
            }
          }
          if (
            Math.abs(nextScale - this.dynamicDprScale) >= 0.04 &&
            now - this.lastDynamicResizeMs >= (nextScale < this.dynamicDprScale ? 1200 : 3200)
          ) {
            this.dynamicDprScale = nextScale;
            this.lastDynamicResizeMs = now;
            const nextDpr = this.computeTargetPixelRatio();
            const cw = this.lastViewportW || this.container.clientWidth || window.innerWidth;
            const ch = this.lastViewportH || this.container.clientHeight || window.innerHeight;
            const targetPhysW = Math.max(1, Math.round(cw * nextDpr));
            const targetPhysH = Math.max(1, Math.round(ch * nextDpr));
            if (
              this.renderer.domElement.width !== targetPhysW ||
              this.renderer.domElement.height !== targetPhysH
            ) {
              this.renderer.setPixelRatio(nextDpr);
              this.renderer.setSize(cw, ch);
              this.syncComposerSize();
            }
          }
        }

        if (now - this.lastStatsNotifyMs >= 1200) {
          this.lastStatsNotifyMs = now;
          this.callbacks.onStatsUpdate?.(this.getRenderStats());
        }
        this.fpsFrameCount = 0;
        this.fpsWindowStart = now;
      }

      const hasCustomCamActive =
        !this.useVMDCamera &&
        this.cameraMode === 'free360' &&
        this.customCameraEnabled &&
        this.customCameraPlaying &&
        this.customCameraKeyframes.length > 0;

      const activeAudioTrack = audioSyncManager.getActiveTrack();
      const hasExternalAudio = Boolean(activeAudioTrack && !activeAudioTrack.isProcedural);

      const effectiveCamVmd = this.getEffectiveCameraVMD();
      if (this.isPlaying && (this.activeVMD || effectiveCamVmd || hasCustomCamActive || hasExternalAudio)) {
        const dur = this.getEffectiveTimelineDuration(hasCustomCamActive);
        let nextTime = this.currentTime + dt;
        // Let hardware audio clock gently correct timeline drift instead of seeking/stuttering audio on heavy frames
        if (hasExternalAudio && audioSyncManager.isExternalAudioActivelyPlaying()) {
          const audioClockTime = audioSyncManager.getExternalAudioTime() - this.audioOffsetSec;
          const diff = audioClockTime - nextTime;
          if (Math.abs(diff) > 0.035 && Math.abs(diff) < 1.1 && audioClockTime >= 0 && audioClockTime < dur) {
            nextTime += diff * 0.35;
          }
        }
        if (this.loopPlayback) {
          if (nextTime >= dur) {
            // Smooth cyclic wrap for short dance motions:
            // - Avoid blocking HTMLAudioElement decoder seeks (audio loops natively)
            // - Avoid hard-resetting physics velocities (prevents snap/pop lag)
            // - Crossfade end-of-loop pose smoothly into frame 0+ over ~0.22s
            const blendSec = Math.min(0.24, Math.max(0.12, dur * 0.12));
            for (const slot of this.characters) {
              this.captureSlotLoopSnapshot(slot, blendSec);
            }
          }
          this.currentTime = nextTime % dur;
        } else if (nextTime >= dur) {
          this.currentTime = dur;
          this.isPlaying = false;
        } else {
          this.currentTime = nextTime;
        }
      }

      const nowSec = now / 1000;
      const swayK = 145;
      const swayC = 17;

      const importedStageBounds = this.stageBuilder.hasImportedStage()
        ? this.stageBuilder.getImportedStageWorldBounds()
        : null;
      const stageFloorY = this.stageBuilder.hasImportedStage()
        ? (this.stageConfig.stageAutoLuminous?.stageOffsetY ?? 0)
        : 0;
      const effectiveFloorY = this.getEffectiveFloorY();
      const acForFloor = this.activeCharacter;
      // Pass base stageFloorY so low-angle cameras looking up stairs aren't lifted to the dancer's top step height
      const vmdFloorY = stageFloorY;

      const mainTimelineDur =
        this.activeVMD || effectiveCamVmd || hasCustomCamActive || hasExternalAudio
          ? this.getEffectiveTimelineDuration(hasCustomCamActive)
          : 0;

      // Pre-evaluate active dancer pose when VMD camera tracks the dancer or stair height (eliminates 1-frame lag)
      let preEvaluatedSlot: SceneCharacterSlot | null = null;
      let stairPreEvaluatedSlot: SceneCharacterSlot | null = null;
      if (
        this.useVMDCamera &&
        effectiveCamVmd &&
        acForFloor &&
        acForFloor.visible &&
        (this.vmdCameraAdapt.modelTrackFollow > 1e-4 || this.vmdCameraAdapt.stairElevationFollow !== false)
      ) {
        const ac = acForFloor;
        const safeScalePre = Number.isFinite(ac.scale) && ac.scale >= 0.05 ? ac.scale : 1.0;
        ac.model.root.scale.setScalar(safeScalePre);
        this.snapSlotToStageSurface(ac, false, rawDt);
        stairPreEvaluatedSlot = ac;
        ac.model.root.position.set(
          ac.posX + ac.holdSwayPos.x,
          ac.model.baseY * safeScalePre + ac.posY + ac.stageSurfaceY + ac.holdSwayPos.y,
          ac.posZ + ac.holdSwayPos.z
        );
        ac.model.root.rotation.order = 'YXZ';
        ac.model.root.rotation.set(0, ac.rotationY + ac.holdYaw, 0, 'YXZ');
        if (this.vmdCameraAdapt.modelTrackFollow > 1e-4) {
          this.resetDynamicBonesToRest(ac);
          if (ac.compiledVMD) {
            evaluateCompiledVMDAtTime(
              ac.compiledVMD,
              this.currentTime,
              this.smoothMotionEnabled ? this.smoothMotionStrength : 0
            );
            if (ac.loopBlendRemaining > 0 && ac.loopBlendDuration > 1e-4) {
              this.applySlotLoopCrossfade(ac, 0);
            }
          }
          ac.model.root.updateMatrixWorld(false);
          if (ac.hitBones.hipCenterBone) {
            ac.hitBones.hipCenterBone.updateWorldMatrix(true, false);
          }
          preEvaluatedSlot = ac;
        }
      }

      // Update Camera & Free Look Orbit Dynamics
      let inFreeView = false;
      if (this.useVMDCamera && effectiveCamVmd) {
        const ac = acForFloor;
        const acStairY =
          ac && ac.visible && this.vmdCameraAdapt.stairElevationFollow !== false
            ? ac.stageSurfaceY + ac.posY
            : 0;
        if (ac && ac.visible && this.vmdCameraAdapt.modelTrackFollow > 1e-4) {
          const hipBone = ac.hitBones.hipCenterBone;
          if (hipBone) {
            hipBone.getWorldPosition(_pelvisWorld);
            _vmdAnchorDelta.set(_pelvisWorld.x, acStairY, _pelvisWorld.z);
          } else {
            _vmdAnchorDelta.set(ac.posX, acStairY, ac.posZ);
          }
        } else {
          _vmdAnchorDelta.set(0, acStairY, 0);
        }
        this.lastVmdEvalResult = evaluateVMDCameraAtTime(
          effectiveCamVmd,
          this.currentTime,
          this.camera,
          _camTarget,
          this.vmdCameraAdapt,
          _vmdAnchorDelta,
          vmdFloorY,
          importedStageBounds,
          this.smoothMotionEnabled ? this.smoothMotionStrength : 0,
          mainTimelineDur > 0 ? mainTimelineDur : undefined,
          true
        );
      } else if (hasCustomCamActive) {
        this.vmdOcclusionPullFrac = 1.0;
        const active = this.activeCharacter;
        const center = this.computeLiveStageCenter(_liveCenter);
        const cx = this.autoCenterMode !== 'off' && center ? center.x : active?.posX || 0;
        const cy = active?.posY || 0;
        const cz = this.autoCenterMode !== 'off' && center ? center.z : active?.posZ || 0;
        evaluateCustomCameraTrack(
          this.customCameraKeyframes,
          this.currentTime,
          cx,
          cy,
          cz,
          active?.rotationY || 0,
          active?.model.modelHeight || 1.65,
          active?.scale || 1.0,
          this.camera,
          _customCamTarget,
          _customCamPos,
          _customRollAxis,
          _customRollQuat
        );
        this.controls.target.copy(_customCamTarget);
      } else if (this.cameraMode === 'walk') {
        inFreeView = true;
        this.vmdOcclusionPullFrac = 1.0;
        this.camera.up.set(0, 1, 0);

        let kx = this.walkInputX;
        let kz = this.walkInputZ;
        let ky = this.walkInputY;
        if (this.walkKeys.has('KeyA') || this.walkKeys.has('ArrowLeft')) kx -= 1;
        if (this.walkKeys.has('KeyD') || this.walkKeys.has('ArrowRight')) kx += 1;
        if (this.walkKeys.has('KeyW') || this.walkKeys.has('ArrowUp')) kz += 1;
        if (this.walkKeys.has('KeyS') || this.walkKeys.has('ArrowDown')) kz -= 1;
        if (this.walkKeys.has('KeyE')) ky += 1;
        if (this.walkKeys.has('KeyQ')) ky -= 1;

        const moveLen = Math.hypot(kx, kz);
        if (moveLen > 1) {
          kx /= moveLen;
          kz /= moveLen;
        }
        const sprint = this.walkSprint || this.walkKeys.has('ShiftLeft') || this.walkKeys.has('ShiftRight');
        const effSpeed = this.walkBaseSpeed * (sprint ? 1.8 : 1.0);
        const dtWalk = Math.min(0.05, Math.max(0.001, rawDt));

        if (Math.abs(kx) > 0.001 || Math.abs(kz) > 0.001) {
          const sinY = Math.sin(this.walkYaw);
          const cosY = Math.cos(this.walkYaw);
          const fwdX = -sinY;
          const fwdZ = -cosY;
          const rightX = cosY;
          const rightZ = -sinY;
          this.walkPos.x += (fwdX * kz + rightX * kx) * effSpeed * dtWalk;
          this.walkPos.z += (fwdZ * kz + rightZ * kx) * effSpeed * dtWalk;
          const mag = Math.min(1, moveLen);
          this.walkBobPhase += dtWalk * (sprint ? 12.5 : 8.5) * (0.4 + 0.6 * mag);
          this.wakeLoop();
        }
        if (Math.abs(ky) > 0.001) {
          this.walkEyeHeight = THREE.MathUtils.clamp(this.walkEyeHeight + ky * 1.4 * dtWalk, 0.55, 3.8);
          this.wakeLoop();
        }

        // Gently keep player inside enclosed stage walls or generous open radius
        if (importedStageBounds && importedStageBounds.hasEnclosedWalls) {
          const pad = Math.min(0.45, Math.max(0.18, this.vmdCameraAdapt.stageWallPadding + 0.08));
          this.walkPos.x = THREE.MathUtils.clamp(
            this.walkPos.x,
            importedStageBounds.min.x + pad,
            importedStageBounds.max.x - pad
          );
          this.walkPos.z = THREE.MathUtils.clamp(
            this.walkPos.z,
            importedStageBounds.min.z + pad,
            importedStageBounds.max.z - pad
          );
        } else {
          const maxR = importedStageBounds ? Math.max(10, importedStageBounds.horizRadius * 1.15) : 14;
          const r = Math.hypot(this.walkPos.x, this.walkPos.z);
          if (r > maxR) {
            this.walkPos.x = (this.walkPos.x / r) * maxR;
            this.walkPos.z = (this.walkPos.z / r) * maxR;
          }
        }

        // Smoothly follow imported stage floor & stairs (cached when stationary to avoid per-frame BVH probes)
        let targetFloorY = stageFloorY;
        if (this.stageBuilder.hasImportedStage()) {
          const movedSq =
            (this.walkPos.x - this.lastWalkRayX) * (this.walkPos.x - this.lastWalkRayX) +
            (this.walkPos.z - this.lastWalkRayZ) * (this.walkPos.z - this.lastWalkRayZ);
          if (
            this.lastWalkSampleY === null ||
            !Number.isFinite(this.lastWalkRayX) ||
            movedSq >= 0.0016
          ) {
            this.lastWalkSampleY = this.stageBuilder.sampleStageSurfaceHeightAt(
              this.walkPos.x,
              this.walkPos.z,
              this.walkFloorY,
              1.4,
              0.22
            );
            this.lastWalkRayX = this.walkPos.x;
            this.lastWalkRayZ = this.walkPos.z;
          }
          if (this.lastWalkSampleY !== null && Number.isFinite(this.lastWalkSampleY)) {
            targetFloorY = this.lastWalkSampleY;
          }
        } else {
          this.lastWalkRayX = NaN;
          this.lastWalkSampleY = null;
        }
        const flAlpha = 1 - Math.exp(-10 * dtWalk);
        this.walkFloorY = THREE.MathUtils.lerp(this.walkFloorY, targetFloorY, flAlpha);
        const bobY = moveLen > 0.02 ? Math.sin(this.walkBobPhase) * 0.022 * Math.min(1, moveLen) : 0;
        this.walkPos.y = this.walkFloorY + this.walkEyeHeight + bobY;

        this.camera.position.copy(this.walkPos);
        this._walkEulerTmp.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(this._walkEulerTmp);
        this.camera.getWorldDirection(this._walkDirTmp);
        this.controls.target.copy(this.camera.position).addScaledVector(this._walkDirTmp, 2.5);
      } else {
        inFreeView = true;
        this.vmdOcclusionPullFrac = 1.0;
        this.camera.up.set(0, 1, 0);
        if (this.camTransitionActive) {
          const dampAlpha = 1 - Math.exp(-9 * rawDt);
          this.controls.target.lerp(_camGoalTarget, dampAlpha);
          this.camera.position.lerp(_camGoalPos, dampAlpha);
          if (
            this.camera.position.distanceToSquared(_camGoalPos) < 0.0004 &&
            this.controls.target.distanceToSquared(_camGoalTarget) < 0.0004
          ) {
            this.camera.position.copy(_camGoalPos);
            this.controls.target.copy(_camGoalTarget);
            this.camTransitionActive = false;
          }
        }
        const hasEnclosedWalls = importedStageBounds?.hasEnclosedWalls !== false;
        const wantFreeClamp = Boolean(
          importedStageBounds &&
            this.vmdCameraAdapt.stageBoundsAdaptEnabled &&
            this.vmdCameraAdapt.freeCamStageClamp
        );
        this.controls.maxDistance =
          wantFreeClamp && hasEnclosedWalls && importedStageBounds
            ? THREE.MathUtils.clamp(
                importedStageBounds.horizRadius * 1.45,
                Math.max(1.8, this.vmdCameraAdapt.minStageCamDist),
                Math.min(16, this.vmdCameraAdapt.maxStageCamDist)
              )
            : 16;
        this.controls.update();
        if (wantFreeClamp && importedStageBounds) {
          if (hasEnclosedWalls) {
            const padT = Math.min(0.35, Math.max(0.05, this.vmdCameraAdapt.stageWallPadding));
            this.controls.target.x = THREE.MathUtils.clamp(
              this.controls.target.x,
              importedStageBounds.min.x + padT,
              importedStageBounds.max.x - padT
            );
            this.controls.target.z = THREE.MathUtils.clamp(
              this.controls.target.z,
              importedStageBounds.min.z + padT,
              importedStageBounds.max.z - padT
            );
          }
          clampPositionInsideStageBounds(
            this.camera.position,
            this.controls.target,
            importedStageBounds,
            this.vmdCameraAdapt,
            stageFloorY
          );
        }

        // Track horizontal & vertical camera orbit velocity around target for Free View slide jiggle & motion blur
        const camTarget = this.controls.target;
        const camRelX = this.camera.position.x - camTarget.x;
        const camRelY = this.camera.position.y - camTarget.y;
        const camRelZ = this.camera.position.z - camTarget.z;
        const currentCamAzimuth = Math.atan2(camRelX, camRelZ);
        const currentCamPitch = Math.atan2(camRelY, Math.max(0.05, Math.hypot(camRelX, camRelZ)));

        if (!this.camAzimuthInitialized || this.camTransitionActive) {
          this.prevCamAzimuth = currentCamAzimuth;
          this.prevCamPitch = currentCamPitch;
          this.camAzimuthInitialized = true;
          this.smoothOrbitYawVel = 0;
          this.smoothOrbitPitchVel = 0;
        }

        let dAzimuth = currentCamAzimuth - this.prevCamAzimuth;
        while (dAzimuth > Math.PI) dAzimuth -= Math.PI * 2;
        while (dAzimuth < -Math.PI) dAzimuth += Math.PI * 2;
        let dPitch = currentCamPitch - this.prevCamPitch;

        if (Math.abs(dAzimuth) > 0.45 || Math.abs(dPitch) > 0.45) {
          this.prevCamAzimuth = currentCamAzimuth;
          this.prevCamPitch = currentCamPitch;
          this.smoothOrbitYawVel = 0;
          this.smoothOrbitPitchVel = 0;
          dAzimuth = 0;
          dPitch = 0;
        }

        const rawOrbitYawVel = rawDt > 0.001 ? dAzimuth / rawDt : 0;
        const rawOrbitPitchVel = rawDt > 0.001 ? dPitch / rawDt : 0;
        const orbitAlpha = 1 - Math.exp(-22 * rawDt);
        this.smoothOrbitYawVel += (rawOrbitYawVel - this.smoothOrbitYawVel) * orbitAlpha;
        this.smoothOrbitPitchVel += (rawOrbitPitchVel - this.smoothOrbitPitchVel) * orbitAlpha;
        this.prevCamAzimuth = currentCamAzimuth;
        this.prevCamPitch = currentCamPitch;
      }

      // Recover cleanly if any VMD camera or orbit math ever produces non-finite coordinates
      if (
        !Number.isFinite(this.camera.position.x) ||
        !Number.isFinite(this.camera.position.y) ||
        !Number.isFinite(this.camera.position.z) ||
        !Number.isFinite(this.controls.target.x) ||
        !Number.isFinite(this.controls.target.y) ||
        !Number.isFinite(this.controls.target.z)
      ) {
        const h = this.activeCharacter?.model.modelHeight || 1.65;
        this.camera.position.set(0, h * 0.68, h * 1.68);
        this.controls.target.set(0, h * 0.56, 0);
        this.controls.update();
      }

      // Mark camera matrix dirty so it inverts exactly once right before uniform binding
      this.camera.updateMatrixWorld();
      let camMatrixDirty = true;

      // Drive Free View horizontal & vertical slide inertia into Soft Body Physics (active during both play and pause)
      const swipeSens = this.bhhPhysics.cameraSwipeInertia ?? 1.0;
      const swipeDeadzone = 0.055 / Math.max(0.5, swipeSens);
      const orbitSpeed = Math.hypot(this.smoothOrbitYawVel, this.smoothOrbitPitchVel);
      if (
        inFreeView &&
        this.isActivePhysicsEnabled() &&
        !this.physicsFrozen &&
        swipeSens > 0.001 &&
        orbitSpeed > swipeDeadzone
      ) {
        _camRightVec.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
        _camUpVec.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
        const pushX = THREE.MathUtils.clamp(-this.smoothOrbitYawVel * 2.4 * swipeSens, -12, 12);
        const pushY = THREE.MathUtils.clamp(this.smoothOrbitPitchVel * 2.2 * swipeSens, -12, 12);
        _holdDriveVec
          .copy(_camRightVec)
          .multiplyScalar(pushX)
          .addScaledVector(_camUpVec, pushY);
        const yawDrive = THREE.MathUtils.clamp(-this.smoothOrbitYawVel * 1.5 * swipeSens, -10, 10);
        for (let i = 0; i < this.characters.length; i++) {
          this.characters[i].bhhEngine.setExternalHoldDrive(
            true,
            'all',
            _holdDriveVec.x,
            _holdDriveVec.y,
            _holdDriveVec.z,
            yawDrive,
            true
          );
        }
        this.freeViewSwipeActive = true;
      } else if (this.freeViewSwipeActive) {
        this.freeViewSwipeActive = false;
        for (let i = 0; i < this.characters.length; i++) {
          this.characters[i].bhhEngine.setExternalHoldDrive(false, 'all', 0, 0, 0, 0, false);
        }
      }

      const hasFootIK = Boolean(this.activeVMD?.hasFootIKMotion);
      let hasFrameAudioEnergy = false;
      let frameAudioEnergy: ReturnType<typeof audioSyncManager.getAudioEnergy> | null = null;

      for (let cIdx = 0; cIdx < this.characters.length; cIdx++) {
        const slot = this.characters[cIdx];
        const isPreEval = slot === preEvaluatedSlot;
        slot.uniforms.uTime.value = nowSec;
        if (!isPreEval) {
          this.resetDynamicBonesToRest(slot);
        }
        const gr = slot.gazeRig;
        for (let bi = 0; bi < gr.blinkMorphs.length; bi++) {
          const bm = gr.blinkMorphs[bi];
          bm.influences[bm.index] = 0;
        }

        const axSway = swayK * (slot.holdTargetSway.x - slot.holdSwayPos.x) - swayC * slot.holdSwayVel.x;
        const aySway = swayK * (slot.holdTargetSway.y - slot.holdSwayPos.y) - swayC * slot.holdSwayVel.y;
        const azSway = swayK * (slot.holdTargetSway.z - slot.holdSwayPos.z) - swayC * slot.holdSwayVel.z;
        slot.holdSwayVel.x += axSway * rawDt;
        slot.holdSwayVel.y += aySway * rawDt;
        slot.holdSwayVel.z += azSway * rawDt;
        slot.holdSwayPos.addScaledVector(slot.holdSwayVel, rawDt);

        const ayYaw = swayK * (slot.holdTargetYaw - slot.holdYaw) - swayC * slot.holdYawVel;
        slot.holdYawVel += ayYaw * rawDt;
        slot.holdYaw += slot.holdYawVel * rawDt;
        if (
          !Number.isFinite(slot.holdSwayPos.x) ||
          !Number.isFinite(slot.holdSwayPos.y) ||
          !Number.isFinite(slot.holdSwayPos.z) ||
          !Number.isFinite(slot.holdYaw)
        ) {
          slot.holdSwayPos.set(0, 0, 0);
          slot.holdSwayVel.set(0, 0, 0);
          slot.holdYaw = 0;
          slot.holdYawVel = 0;
        }

        slot.model.root.visible = slot.visible;
        slot.contactShadow.visible = this.shadowsEnabled && slot.visible;
        if (!slot.visible) continue;

        const safeScale = Number.isFinite(slot.scale) && slot.scale >= 0.05 ? slot.scale : 1.0;
        slot.model.root.scale.setScalar(safeScale);

        if (!isPreEval && slot !== stairPreEvaluatedSlot) {
          this.snapSlotToStageSurface(slot, false, rawDt);
        }
        const slotFloorY = this.getSlotFloorY(slot, effectiveFloorY);

        const totalYaw = slot.rotationY + slot.holdYaw;

        slot.model.root.position.set(
          slot.posX + slot.holdSwayPos.x,
          slot.model.baseY * safeScale + slot.posY + slot.stageSurfaceY + slot.holdSwayPos.y,
          slot.posZ + slot.holdSwayPos.z
        );
        slot.model.root.rotation.order = 'YXZ';
        slot.model.root.rotation.set(0, totalYaw, 0, 'YXZ');
        slot.contactShadow.scale.setScalar(safeScale * Math.max(0.5, 1.0 - Math.max(0, slot.posY) * 0.25));
        slot.contactShadow.position.set(
          slot.posX + slot.holdSwayPos.x,
          slotFloorY + 0.008,
          slot.posZ + slot.holdSwayPos.z
        );

        if (!isPreEval && slot.compiledVMD) {
          evaluateCompiledVMDAtTime(
            slot.compiledVMD,
            this.currentTime,
            this.smoothMotionEnabled ? this.smoothMotionStrength : 0
          );
        }
        if (slot.compiledVMD && slot.loopBlendRemaining > 0 && slot.loopBlendDuration > 1e-4) {
          this.applySlotLoopCrossfade(slot, rawDt);
        }

        const cPoses = slot.compiledPoseOverrides;
        for (let pIdx = 0, pLen = cPoses.length; pIdx < pLen; pIdx++) {
          const entry = cPoses[pIdx];
          entry.bone.quaternion.multiply(entry.quat);
        }

        const cMorphs = slot.compiledMorphOverrides;
        for (let mIdx = 0, mLen = cMorphs.length; mIdx < mLen; mIdx++) {
          const entry = cMorphs[mIdx];
          entry.influences[entry.index] = entry.weight;
        }

        if (this.lipSyncEnabled && this.isPlaying && slot.lipMorphs.length > 0) {
          if (!hasFrameAudioEnergy) {
            frameAudioEnergy = audioSyncManager.getAudioEnergy();
            hasFrameAudioEnergy = true;
          }
          const energy = frameAudioEnergy!;
          const lipOpen = THREE.MathUtils.clamp((energy.mid * 0.85 + energy.bass * 0.45) * 1.15, 0, 0.92);
          for (let li = 0; li < slot.lipMorphs.length; li++) {
            const lm = slot.lipMorphs[li];
            if (lipOpen > lm.influences[lm.index]) {
              lm.influences[lm.index] = lipOpen;
            }
          }
        }

        // Natural irregular Auto-Blink (layered softly over VMD/manual expressions)
        let blinkVal = 0;
        if (this.autoBlink) {
          gr.blinkTimer -= rawDt;
          if (gr.blinkTimer <= 0) {
            const u = -gr.blinkTimer / gr.blinkDuration;
            if (u >= 1.0) {
              if (gr.doubleBlinkPending) {
                gr.blinkTimer = 0.065;
                gr.doubleBlinkPending = false;
              } else {
                gr.blinkTimer = 2.3 + Math.random() * 2.9;
                gr.doubleBlinkPending = Math.random() < 0.2;
              }
              blinkVal = 0;
            } else if (u < 0.34) {
              const s = u / 0.34;
              blinkVal = s * s * (3 - 2 * s);
            } else if (u < 0.48) {
              blinkVal = 1.0;
            } else {
              const s = (u - 0.48) / 0.52;
              blinkVal = 1.0 - s * s * (3 - 2 * s);
            }
          }
          gr.currentBlink = blinkVal;
          for (let bi = 0; bi < gr.blinkMorphs.length; bi++) {
            const bm = gr.blinkMorphs[bi];
            if (blinkVal > bm.influences[bm.index]) {
              bm.influences[bm.index] = blinkVal;
            }
          }
        } else {
          gr.currentBlink = 0;
        }

        let hasActiveMorph = false;
        const mightHaveActiveMorph =
          Boolean(slot.compiledVMD && slot.compiledVMD.morphTracks.length > 0) ||
          cMorphs.length > 0 ||
          blinkVal > 1e-4 ||
          (this.lipSyncEnabled && this.isPlaying && slot.lipMorphs.length > 0);
        if (mightHaveActiveMorph) {
          for (let mi = 0, mLen = slot.model.skinnedMeshes.length; mi < mLen; mi++) {
            const inf = slot.model.skinnedMeshes[mi].morphTargetInfluences;
            if (!inf) continue;
            for (let k = 0, kLen = inf.length; k < kLen; k++) {
              if (Math.abs(inf[k]) > 1e-4) {
                hasActiveMorph = true;
                break;
              }
            }
            if (hasActiveMorph) break;
          }
        }
        slot.uniforms.uHasActiveMorphs.value = hasActiveMorph ? 1.0 : 0.0;

        const needsGazeSolve =
          this.eyeTracking ||
          Math.abs(gr.headYaw) > 1e-4 ||
          Math.abs(gr.headPitch) > 1e-4 ||
          Math.abs(gr.eyeYaw) > 1e-4 ||
          Math.abs(gr.eyePitch) > 1e-4;

        if ((slot.ikSolver && hasFootIK) || slot.prePhysicsGrants.length > 0 || needsGazeSolve) {
          if ((slot.ikSolver && hasFootIK) || needsGazeSolve) {
            this.syncSlotChain(slot.preIkAndGazeChain);
          }
          if (slot.ikSolver && hasFootIK) {
            const activeVmdDur = Math.max(0.1, this.activeVMD?.duration || 1);
            const frameNow =
              mainTimelineDur > activeVmdDur + 0.05
                ? Math.max(0, this.currentTime) * 30
                : (Math.max(0, this.currentTime) % activeVmdDur) * 30;
            const iks = slot.ikSolver.iks;
            for (let k = 0; k < iks.length; k++) {
              const ik = iks[k];
              if (!ik.links || ik.links.length === 0) continue;
              let enabled = true;
              const track = slot.ikEnableTracks[k];
              if (track && track.length > 0) {
                let c = slot.ikEnableCursors[k];
                if (c >= track.length) c = track.length - 1;
                while (c > 0 && track[c].frame > frameNow) c--;
                while (c + 1 < track.length && track[c + 1].frame <= frameNow) c++;
                slot.ikEnableCursors[k] = c;
                enabled = track[c].enabled;
              }
              ik.links[0].enabled = enabled;
            }
            slot.ikSolver.update();
          }

          // Camera Look-At Gaze ("Look at Me"): head + neck lead smoothly, eyes lock onto camera
          if (needsGazeSolve) {
            const aimRef = gr.headBone || gr.neckBone;
            let targetHeadYaw = 0;
            let targetHeadPitch = 0;
            let targetEyeYaw = 0;
            let targetEyePitch = 0;
            let vis = 0;

            if (this.eyeTracking && aimRef) {
              readMatWorldPosAndQuat(aimRef.matrixWorld, _gazeHeadPos, _gazeHeadQuat);
              _gazeToCam.subVectors(this.camera.position, _gazeHeadPos);
              if (_gazeToCam.lengthSq() > 1e-5) {
                _gazeToCam.normalize().applyQuaternion(_gazeHeadQuat.invert());
                vis = THREE.MathUtils.smoothstep(_gazeToCam.z, -0.18, 0.32);
                const rawYaw = Math.atan2(_gazeToCam.x, _gazeToCam.z);
                const rawPitch = -Math.asin(THREE.MathUtils.clamp(_gazeToCam.y, -1, 1));
                targetHeadYaw = THREE.MathUtils.clamp(rawYaw * 0.56 * vis, -0.38, 0.38);
                targetHeadPitch = THREE.MathUtils.clamp(rawPitch * 0.50 * vis, -0.22, 0.22);
              }
            }

            const headAlpha = 1 - Math.exp(-8.5 * rawDt);
            gr.headYaw += (targetHeadYaw - gr.headYaw) * headAlpha;
            gr.headPitch += (targetHeadPitch - gr.headPitch) * headAlpha;

            if (gr.neckBone && (Math.abs(gr.headYaw) > 1e-4 || Math.abs(gr.headPitch) > 1e-4)) {
              _gazeEuler.set(gr.headPitch * 0.30, gr.headYaw * 0.30, 0, 'YXZ');
              _gazeDeltaQ.setFromEuler(_gazeEuler);
              gr.neckBone.quaternion.multiply(_gazeDeltaQ);
            }
            if (gr.headBone && (Math.abs(gr.headYaw) > 1e-4 || Math.abs(gr.headPitch) > 1e-4)) {
              _gazeEuler.set(gr.headPitch * 0.70, gr.headYaw * 0.70, 0, 'YXZ');
              _gazeDeltaQ.setFromEuler(_gazeEuler);
              gr.headBone.quaternion.multiply(_gazeDeltaQ);
            }

            if (this.eyeTracking && aimRef) {
              if (gr.neckBone) {
                gr.neckBone.updateMatrix();
                if (gr.neckBone.parent) {
                  gr.neckBone.matrixWorld.multiplyMatrices(gr.neckBone.parent.matrixWorld, gr.neckBone.matrix);
                } else {
                  gr.neckBone.matrixWorld.copy(gr.neckBone.matrix);
                }
              }
              if (gr.headBone) {
                gr.headBone.updateMatrix();
                if (gr.headBone.parent) {
                  gr.headBone.matrixWorld.multiplyMatrices(gr.headBone.parent.matrixWorld, gr.headBone.matrix);
                } else {
                  gr.headBone.matrixWorld.copy(gr.headBone.matrix);
                }
              }
              readMatWorldPosAndQuat(aimRef.matrixWorld, _gazeHeadPos, _gazeHeadQuat);
              _gazeToCam.subVectors(this.camera.position, _gazeHeadPos);
              if (_gazeToCam.lengthSq() > 1e-5) {
                _gazeToCam.normalize().applyQuaternion(_gazeHeadQuat.invert());
                const eyeVis = THREE.MathUtils.smoothstep(_gazeToCam.z, -0.15, 0.28);
                const remYaw = Math.atan2(_gazeToCam.x, _gazeToCam.z);
                const remPitch = -Math.asin(THREE.MathUtils.clamp(_gazeToCam.y, -1, 1));
                targetEyeYaw = THREE.MathUtils.clamp(remYaw * eyeVis, -0.19, 0.19);
                targetEyePitch = THREE.MathUtils.clamp(remPitch * eyeVis, -0.13, 0.13);
              }
            }

            const eyeAlpha = 1 - Math.exp(-22 * rawDt);
            gr.eyeYaw += (targetEyeYaw - gr.eyeYaw) * eyeAlpha;
            gr.eyePitch += (targetEyePitch - gr.eyePitch) * eyeAlpha;

            if (
              gr.bothEyesBone &&
              !gr.leftEyeBone &&
              !gr.rightEyeBone &&
              (Math.abs(gr.eyeYaw) > 1e-4 || Math.abs(gr.eyePitch) > 1e-4)
            ) {
              _gazeEuler.set(gr.eyePitch, gr.eyeYaw, 0, 'YXZ');
              _gazeDeltaQ.setFromEuler(_gazeEuler);
              gr.bothEyesBone.quaternion.multiply(_gazeDeltaQ);
            }
          }

          this.applyGrants(slot.prePhysicsGrants);

          if (Math.abs(gr.eyeYaw) > 1e-4 || Math.abs(gr.eyePitch) > 1e-4) {
            _gazeEuler.set(gr.eyePitch, gr.eyeYaw, 0, 'YXZ');
            _gazeDeltaQ.setFromEuler(_gazeEuler);
            if (gr.leftEyeBone) gr.leftEyeBone.quaternion.multiply(_gazeDeltaQ);
            if (gr.rightEyeBone) gr.rightEyeBone.quaternion.multiply(_gazeDeltaQ);
          }
        }

        const updateFace = slot.model.root.userData.updateProceduralFace as
          | ((b: number, gx: number, gy: number) => void)
          | undefined;
        if (updateFace) {
          updateFace(
            gr.currentBlink,
            this.eyeTracking ? THREE.MathUtils.clamp(gr.eyeYaw / 0.19, -1, 1) : 0,
            this.eyeTracking ? THREE.MathUtils.clamp(-gr.eyePitch / 0.13, -1, 1) : 0
          );
        }

        // Floor Anti-Clip Grounding: lift root cleanly if sitting/kneeling/low keyframes push bones below floor or stair surface
        this.applyFloorAntiClip(slot, rawDt, slotFloorY);

        if (!this.physicsFrozen) {
          this.syncSlotChain(slot.prePhysicsChain);
          const isSimPlaying = this._isPlaying || this.isPausedPhysicsAlive();
          slot.bhhEngine.update(
            rawDt,
            this.bhhPhysics,
            slot.uniforms,
            slot.model.modelHeight,
            safeScale,
            null,
            this.perfSubstepMultiplier,
            isSimPlaying
          );
        }
        if (slot.postPhysicsGrants.length > 0) {
          this.applyGrants(slot.postPhysicsGrants);
        }
        this.updateSlotTopoMatrices(slot);
        this.syncSlotSkeletons(slot);
        if (slot.id === this.activeCharacterId && this.activeCharRing.visible) {
          this.positionActiveRing(slot);
        }
      }

      // Keep model(s) centered on screen cleanly (works even without Camera Motion Creator)
      if (this.useVMDCamera && effectiveCamVmd) {
        // Detect genuine hard VMD camera cuts so guard doesn't drag across scene transitions (ignore fast smooth swoops/zooms)
        const jumpedFar =
          !this.hasLastVmdRawCamPos ||
          this.camera.position.distanceToSquared(this.lastVmdRawCamPos) > 9.0;
        const isHardCut = Boolean(this.lastVmdEvalResult?.isHardCutSpan) || jumpedFar;
        if (isHardCut) {
          this.vmdGuardOffset.set(0, 0, 0);
          this.vmdGuardPullback = 0;
          this.smoothedCamFloorY = null;
        }
        this.lastVmdRawCamPos.copy(this.camera.position);
        this.hasLastVmdRawCamPos = true;

        const adapt = this.vmdCameraAdapt;
        const vmdRollAngle = this.lastVmdEvalResult?.rollAngle ?? 0;
        const ac = this.activeCharacter;
        const modelH = (ac?.model.modelHeight || 1.65) * (ac?.scale || 1.0);

        const raySkip = Math.max(1, Math.round(this.engineOptimizer.stageRaycastSkipFrames));
        const runStageRaycastThisFrame =
          jumpedFar ||
          Boolean(this.lastVmdEvalResult?.isHardCutSpan) ||
          this.vmdOcclusionPullFrac < 0.995 ||
          this.stageRaycastCounter % raySkip === 0;
        this.stageRaycastCounter++;

        // Smoothly sample stage floor height directly underneath camera (tight probe prevents sudden lift on stairs/props)
        let targetCamFloorY = vmdFloorY;
        if (
          this.stageBuilder.hasImportedStage() &&
          this.stageConfig.stageAutoLuminous?.autoGroundStairs !== false
        ) {
          let rawCamGround = this.lastCamGroundY;
          if (runStageRaycastThisFrame || rawCamGround === null) {
            rawCamGround = this.stageBuilder.sampleStageSurfaceHeightAt(
              this.camera.position.x,
              this.camera.position.z,
              this.camera.position.y - 0.12,
              0.18,
              0.06
            );
            this.lastCamGroundY = rawCamGround;
          }
          if (
            rawCamGround !== null &&
            Number.isFinite(rawCamGround) &&
            rawCamGround <= this.camera.position.y + 0.04
          ) {
            targetCamFloorY = Math.max(vmdFloorY, rawCamGround);
          }
        } else {
          this.lastCamGroundY = null;
        }
        if (this.smoothedCamFloorY === null || isHardCut) {
          this.smoothedCamFloorY = targetCamFloorY;
        } else {
          const floorRate = targetCamFloorY > this.smoothedCamFloorY ? 10.0 : 5.5;
          const floorAlpha = 1 - Math.exp(-floorRate * rawDt);
          this.smoothedCamFloorY += (targetCamFloorY - this.smoothedCamFloorY) * floorAlpha;
        }
        const camLocalFloorY = this.smoothedCamFloorY;

        // Step A: Dual-ray stage occlusion check FIRST (chest + head) so framing guard & re-aim adapt cleanly after pull-in
        if (
          adapt.avoidStageOcclusion !== false &&
          importedStageBounds &&
          this.stageBuilder.hasImportedStage() &&
          this.stageBuilder.importedStageGroup.children.length > 0
        ) {
          const hipEl = ac && ac.visible ? ac.hitBones.hipCenterBone?.matrixWorld.elements : undefined;
          const chestX = hipEl ? hipEl[12] : ac?.posX ?? 0;
          const chestZ = hipEl ? hipEl[14] : ac?.posZ ?? 0;
          const chestY = hipEl
            ? hipEl[13] + modelH * 0.16
            : ac && ac.visible
              ? ac.stageSurfaceY + ac.posY + modelH * 0.72
              : camLocalFloorY + 1.15;
          const headY = hipEl
            ? hipEl[13] + modelH * 0.34
            : ac && ac.visible
              ? ac.stageSurfaceY + ac.posY + modelH * 0.9
              : camLocalFloorY + 1.45;

          _camOccOrigin.set(chestX, chestY, chestZ);
          _camOccDir.subVectors(this.camera.position, _camOccOrigin);
          const camDist = _camOccDir.length();
          _camOccHeadOrigin.set(chestX, headY, chestZ);
          _camOccHeadDir.subVectors(this.camera.position, _camOccHeadOrigin);
          const headCamDist = _camOccHeadDir.length();

          let targetPullFrac = this.lastOccTargetPullFrac;
          let activeOccCamDist = camDist;
          const safeMinDist = Math.max(0.45, modelH * 0.28);
          if (camDist > safeMinDist && headCamDist > safeMinDist) {
            _camOccDir.divideScalar(camDist);
            _camOccHeadDir.divideScalar(headCamDist);
            if (runStageRaycastThisFrame) {
              targetPullFrac = 1.0;
              const chestHitDist = this.stageBuilder.sampleStageRayOcclusion(_camOccOrigin, _camOccDir, camDist, 0.35);
              const headHitDist = this.stageBuilder.sampleStageRayOcclusion(
                _camOccHeadOrigin,
                _camOccHeadDir,
                headCamDist,
                0.35
              );
              // Pull camera forward only if BOTH chest & head lines of sight are blocked (avoids narrow stair/railing false triggers)
              if (
                chestHitDist >= 0 &&
                chestHitDist < camDist - 0.08 &&
                headHitDist >= 0 &&
                headHitDist < headCamDist - 0.08
              ) {
                const occHitDist = Math.min(chestHitDist, headHitDist);
                const margin = THREE.MathUtils.clamp(adapt.occlusionPullInMargin ?? 0.22, 0.06, 0.8);
                const safeDist = Math.max(safeMinDist, occHitDist - margin);
                targetPullFrac = THREE.MathUtils.clamp(safeDist / camDist, safeMinDist / camDist, 1.0);
              }
              this.lastOccTargetPullFrac = targetPullFrac;
            }
          } else {
            targetPullFrac = 1.0;
            this.lastOccTargetPullFrac = 1.0;
          }
          const occSpeed = THREE.MathUtils.clamp(adapt.occlusionSmoothness ?? 12.0, 2.0, 30.0);
          if (isHardCut) {
            this.vmdOcclusionPullFrac = targetPullFrac;
          } else {
            const occAlpha =
              targetPullFrac < this.vmdOcclusionPullFrac
                ? 1 - Math.exp(-occSpeed * 1.45 * rawDt)
                : 1 - Math.exp(-occSpeed * 0.55 * rawDt);
            this.vmdOcclusionPullFrac += (targetPullFrac - this.vmdOcclusionPullFrac) * occAlpha;
          }
          if (this.vmdOcclusionPullFrac < 0.999 && activeOccCamDist > safeMinDist) {
            const pulledDist = Math.max(safeMinDist, activeOccCamDist * this.vmdOcclusionPullFrac);
            this.camera.position.copy(_camOccOrigin).addScaledVector(_camOccDir, pulledDist);
            camMatrixDirty = true;
          }
        } else {
          this.vmdOcclusionPullFrac = 1.0;
          this.lastOccTargetPullFrac = 1.0;
        }

        // Step B: Off-screen framing guard + roll-preserving smooth re-aiming
        const liveCenter = this.computeLiveStageCenter(_liveCenter);
        let combinedAimBlend = 0;
        if (this.autoCenterMode !== 'off' && adapt.keepInFrameStrength > 0.01 && liveCenter) {
          if (camMatrixDirty) {
            this.camera.updateMatrixWorld();
            this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
            camMatrixDirty = false;
          }

          _camRightVec.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
          _camUpVec.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
          _camLookDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);

          // Check horizontal edges (pelvis + chest) and vertical torso framing without dragging close-ups downward
          let worstExcessX = 0;
          let worstExcessY = 0;
          let minFwdDist = Infinity;
          let pelvisBelow = 0;
          let chestBelow = 0;

          const marginX = THREE.MathUtils.clamp(adapt.safeFrameMarginX, 0.25, 0.96);
          const marginY = THREE.MathUtils.clamp(adapt.safeFrameMarginY, 0.25, 0.96);

          for (let sIdx = 0; sIdx < 2; sIdx++) {
            const yOff = sIdx === 0 ? 0 : modelH * 0.28;
            _vmdSamplePt.set(liveCenter.x, liveCenter.y + yOff, liveCenter.z);
            _camViewFwd.subVectors(_vmdSamplePt, this.camera.position);
            const fwdDist = _camViewFwd.dot(_camLookDir);
            if (fwdDist < minFwdDist) minFwdDist = fwdDist;

            _vmdProjTmp.copy(_vmdSamplePt).project(this.camera);
            let ex = 0;
            if (_vmdProjTmp.x > marginX) ex = _vmdProjTmp.x - marginX;
            else if (_vmdProjTmp.x < -marginX) ex = _vmdProjTmp.x + marginX;

            if (sIdx === 0) {
              if (_vmdProjTmp.y < -marginY) pelvisBelow = _vmdProjTmp.y + marginY;
              if (_vmdProjTmp.y > marginY) worstExcessY = _vmdProjTmp.y - marginY;
            } else {
              if (_vmdProjTmp.y > marginY && _vmdProjTmp.y - marginY > worstExcessY) {
                worstExcessY = _vmdProjTmp.y - marginY;
              }
              if (_vmdProjTmp.y < -marginY) chestBelow = _vmdProjTmp.y + marginY;
            }

            // Flip sign if sample passed behind camera plane
            if (fwdDist <= 0.05) {
              ex = -Math.sign(ex || 1) * 0.6;
            }
            if (Math.abs(ex) > Math.abs(worstExcessX)) worstExcessX = ex;
          }

          // Only nudge downward if BOTH pelvis and chest fell completely below the bottom edge
          if (pelvisBelow < -1e-4 && chestBelow < -1e-4 && Math.abs(chestBelow) > Math.abs(worstExcessY)) {
            worstExcessY = chestBelow;
          }

          const halfTanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
          const refDist = Math.max(0.65, liveCenter.distanceTo(this.camera.position));
          const halfH = refDist * halfTanV;
          const halfW = halfH * Math.max(0.3, this.camera.aspect);
          const str = adapt.keepInFrameStrength;

          _vmdGuardGoal.set(0, 0, 0);
          if (Math.abs(worstExcessX) > 1e-4) {
            _vmdGuardGoal.addScaledVector(_camRightVec, worstExcessX * halfW * str);
          }
          if (Math.abs(worstExcessY) > 1e-4) {
            _vmdGuardGoal.addScaledVector(_camUpVec, worstExcessY * halfH * str);
          }
          let goalPullback = 0;
          if (minFwdDist < 0.16) {
            goalPullback = (0.16 - minFwdDist) * str;
          }

          const guardAlpha = 1 - Math.exp(-adapt.guardSmoothness * rawDt);
          this.vmdGuardOffset.lerp(_vmdGuardGoal, guardAlpha);
          this.vmdGuardPullback += (goalPullback - this.vmdGuardPullback) * guardAlpha;

          if (this.vmdGuardOffset.lengthSq() > 1e-8) {
            this.camera.position.add(this.vmdGuardOffset);
            camMatrixDirty = true;
          }
          if (this.vmdGuardPullback > 1e-4) {
            this.camera.position.addScaledVector(_camLookDir, -this.vmdGuardPullback);
            camMatrixDirty = true;
          }

          // Defer rotational re-aim so Step B + Step C run at most ONE slerp per frame (no double-slerp jitter)
          const occPressure =
            this.vmdOcclusionPullFrac < 0.94 && refDist > Math.max(0.55, modelH * 0.34)
              ? (1.0 - this.vmdOcclusionPullFrac) * 1.1
              : 0;
          const behindPressure = minFwdDist < 0.45 ? (0.45 - minFwdDist) / 0.35 : 0;
          const edgePressure = THREE.MathUtils.clamp(
            Math.max(Math.abs(worstExcessX) / 0.35, Math.abs(worstExcessY) / 0.35, behindPressure, occPressure),
            0,
            1
          );
          combinedAimBlend =
            edgePressure > 0.01 ? THREE.MathUtils.clamp(edgePressure * Math.max(0.6, str), 0, 1) : 0;
        }

        // Step C: Single authoritative floor/wall/ceiling containment (exact ray-clipping preserves .VMD angle)
        _camPreClampPos.copy(this.camera.position);
        const postClamped = clampPositionInsideStageBounds(
          this.camera.position,
          _camTarget,
          importedStageBounds,
          adapt,
          camLocalFloorY
        );
        if (postClamped) {
          camMatrixDirty = true;
          if (this.autoCenterMode !== 'off' && adapt.keepInFrameStrength > 0.01 && liveCenter) {
            const shiftSq = this.camera.position.distanceToSquared(_camPreClampPos);
            if (shiftSq > 0.0025) {
              const clampBlend =
                THREE.MathUtils.clamp(Math.sqrt(shiftSq) / 0.45, 0.25, 0.85) *
                Math.max(0.6, adapt.keepInFrameStrength);
              combinedAimBlend = Math.max(combinedAimBlend, clampBlend);
            }
          }
        }
        if (combinedAimBlend > 0.01 && liveCenter) {
          _vmdReAimPt.set(liveCenter.x, liveCenter.y + modelH * 0.14, liveCenter.z);
          this.slerpCameraAimPreservingRoll(_vmdReAimPt, combinedAimBlend, vmdRollAngle);
          camMatrixDirty = true;
        }
      } else if (this.autoCenterMode !== 'off' && !hasCustomCamActive) {
        const liveCenter = this.computeLiveStageCenter(_liveCenter);
        if (liveCenter && !this.camTransitionActive) {
          if (!this.hasPrevAutoCenter) {
            this.prevAutoCenter.copy(liveCenter);
            this.hasPrevAutoCenter = true;
          }
          const dX = liveCenter.x - this.prevAutoCenter.x;
          const dY = liveCenter.y - this.prevAutoCenter.y;
          const dZ = liveCenter.z - this.prevAutoCenter.z;
          if (Math.abs(dX) > 1e-4 || Math.abs(dZ) > 1e-4 || Math.abs(dY) > 1e-4) {
            this.controls.target.x += dX;
            this.controls.target.y += dY;
            this.controls.target.z += dZ;
            this.camera.position.x += dX;
            this.camera.position.y += dY;
            this.camera.position.z += dZ;
            camMatrixDirty = true;
          }
          this.prevAutoCenter.copy(liveCenter);
        }
      } else if (this.followActiveChar && !this.useVMDCamera && !hasCustomCamActive && this.activeCharacter) {
        const ac = this.activeCharacter;
        if (!this.hasPrevFollowPos) {
          this.prevFollowPos.set(ac.posX, ac.posY, ac.posZ);
          this.hasPrevFollowPos = true;
        } else {
          _followCharDelta.set(
            ac.posX - this.prevFollowPos.x,
            ac.posY - this.prevFollowPos.y,
            ac.posZ - this.prevFollowPos.z
          );
          if (_followCharDelta.lengthSq() > 1e-7) {
            this.controls.target.add(_followCharDelta);
            this.camera.position.add(_followCharDelta);
            this.controls.update();
            camMatrixDirty = true;
          }
          this.prevFollowPos.set(ac.posX, ac.posY, ac.posZ);
        }
      }

      const audioTime = Math.max(0, this.currentTime + this.audioOffsetSec);
      if (
        this.isPlaying ||
        this.lastSyncedPlaying !== this.isPlaying ||
        Math.abs(audioTime - this.lastSyncedAudioTime) > 0.004
      ) {
        audioSyncManager.syncPlayback(this.isPlaying, audioTime, this.playbackSpeed, this.loopPlayback);
        this.lastSyncedPlaying = this.isPlaying;
        this.lastSyncedAudioTime = audioTime;
      }

      if (now - this.lastHudNotifyMs > (this.isMobileDevice ? 120 : 85)) {
        this.lastHudNotifyMs = now;
        const hudDur = this.getEffectiveTimelineDuration(hasCustomCamActive);
        this.callbacks.onTimeUpdate?.(this.currentTime, hudDur);
      }

      if (this.isExportRecording) {
        this.recordingFrameSkip = !this.recordingFrameSkip;
      }

      // Evaluate VMD Light Track + Imported Stage AutoLuminous, Morphs & Lighting
      const alCfg = this.stageConfig.stageAutoLuminous;
      const activeLightSrc =
        this.stageBuilder.getImportedStageVMD()?.hasLight
          ? this.stageBuilder.getImportedStageVMD()
          : this.activeCameraVMD?.hasLight
            ? this.activeCameraVMD
            : this.activeVMD?.hasLight
              ? this.activeVMD
              : null;

      const baseCharSlot = this.activeCharacter;
      const preserveStageColors =
        this.stageBuilder.hasImportedStage() && (alCfg?.preserveOriginalColors !== false);
      if (baseCharSlot) {
        _stgLightDirWorld.copy(baseCharSlot.uniforms.uLightDir.value);
        if (preserveStageColors) {
          const neut = THREE.MathUtils.clamp(alCfg?.neutralLightBalance ?? 1.0, 0, 1.5);
          _vmdLightColTmp.setRGB(1, 1, 1);
          _stgLightColor.copy(baseCharSlot.uniforms.uKeyLightColor.value).lerp(_vmdLightColTmp, Math.min(1.0, neut));
          if (neut > 1.0) _stgLightColor.multiplyScalar(1 + (neut - 1) * 0.28);
        } else {
          _stgLightColor.copy(baseCharSlot.uniforms.uKeyLightColor.value);
        }
      } else {
        _stgLightDirWorld.set(0.4, 0.75, 0.55).normalize();
        _stgLightColor.setRGB(1, preserveStageColors ? 1 : 0.96, preserveStageColors ? 1 : 0.92);
      }

      let vmdLightUpdated = false;
      if (activeLightSrc && (alCfg?.vmdLightStrength ?? 1.0) > 0.01) {
        if (evaluateVMDLightAtTime(activeLightSrc, this.currentTime, _vmdLightColTmp, _vmdLightDirTmp)) {
          const blend = THREE.MathUtils.clamp(alCfg?.vmdLightStrength ?? 1.0, 0, 2.0);
          const dirW = Math.min(1.0, blend);
          _stgLightDirWorld.lerp(_vmdLightDirTmp, dirW).normalize();
          _stgLightColor.lerp(_vmdLightColTmp, dirW);
          if (blend > 1.0) {
            _stgLightColor.multiplyScalar(1 + (blend - 1) * 0.45);
          }
          this.keyLight.color.copy(_stgLightColor);
          this.keyLight.position.set(_stgLightDirWorld.x * 5.8, Math.max(0.6, _stgLightDirWorld.y * 5.8), _stgLightDirWorld.z * 5.8);
          vmdLightUpdated = true;
        }
      }

      if (camMatrixDirty) {
        this.camera.updateMatrixWorld();
        this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
        camMatrixDirty = false;
      }
      const advL = this.advancedRender.lighting;
      const fAz = THREE.MathUtils.degToRad(advL.fillAzimuthDeg);
      const fEl = THREE.MathUtils.degToRad(advL.fillElevationDeg);
      _fillDirWorld.set(Math.sin(fAz) * Math.cos(fEl), Math.sin(fEl), Math.cos(fAz) * Math.cos(fEl)).normalize();
      _fillDirWorld.transformDirection(this.camera.matrixWorldInverse).normalize();
      _pointPosWorld.set(advL.pointPosX, advL.pointPosY, advL.pointPosZ).applyMatrix4(this.camera.matrixWorldInverse);
      _spotPosWorld.copy(this.spotLight.position).applyMatrix4(this.camera.matrixWorldInverse);
      _spotDirWorld.subVectors(_spotTargetWorld, this.spotLight.position).normalize().transformDirection(this.camera.matrixWorldInverse).normalize();
      const spotOuterCos = Math.cos(this.spotLight.angle);
      const spotInnerCos = Math.cos(this.spotLight.angle * (1 - advL.spotPenumbra * 0.72));
      const fillIntensity = advL.fillEnabled ? advL.fillIntensity : 0.0;
      const pointIntensity = advL.pointEnabled ? advL.pointIntensity : 0.0;
      const pointRadius = Math.max(0.5, advL.pointRadius);
      const spotIntensity = advL.spotEnabled ? advL.spotIntensity : 0.0;

      _stgLightDirView.copy(_stgLightDirWorld).transformDirection(this.camera.matrixWorldInverse);
      if (_stgLightDirView.lengthSq() > 1e-6) _stgLightDirView.normalize();
      else _stgLightDirView.set(0.4, 0.75, 0.55).normalize();

      const restoreFromVmdLight = !vmdLightUpdated && this.lastVmdLightApplied;
      if (vmdLightUpdated) {
        this.lastVmdLightApplied = true;
      } else if (restoreFromVmdLight) {
        this.lastVmdLightApplied = false;
        this.keyLight.color.copy(this.cachedKeyLightColor);
        const azRadR = THREE.MathUtils.degToRad(this.shaderParams.lightAzimuth);
        const elRadR = THREE.MathUtils.degToRad(this.shaderParams.lightElevation ?? 42);
        const rHorizR = Math.cos(elRadR) * 5.2;
        this.keyLight.position.set(
          Math.sin(azRadR) * rHorizR,
          Math.max(0.6, Math.sin(elRadR) * 5.8),
          Math.cos(azRadR) * rHorizR
        );
      }

      for (let ci = 0; ci < this.characters.length; ci++) {
        const cSlot = this.characters[ci];
        const cu = cSlot.uniforms;
        if (vmdLightUpdated) {
          cu.uKeyLightColor.value.copy(_stgLightColor);
          cu.uLightDirView.value.copy(_stgLightDirView);
        } else {
          if (restoreFromVmdLight) {
            cu.uKeyLightColor.value.copy(this.cachedKeyLightColor);
          }
          cu.uLightDirView.value.copy(cu.uLightDir.value).transformDirection(this.camera.matrixWorldInverse);
          if (cu.uLightDirView.value.lengthSq() > 1e-6) {
            cu.uLightDirView.value.normalize();
          } else {
            cu.uLightDirView.value.set(0.4, 0.7, 0.6).normalize();
          }
        }
        cu.uFillLightDirView.value.copy(_fillDirWorld);
        cu.uFillLightColor.value.copy(this.cachedFillColor).multiplyScalar(fillIntensity);
        cu.uPointLightPosView.value.copy(_pointPosWorld);
        cu.uPointLightColor.value.copy(this.cachedPointColor).multiplyScalar(pointIntensity);
        cu.uPointLightRadius.value = pointRadius;
        cu.uSpotLightPosView.value.copy(_spotPosWorld);
        cu.uSpotLightDirView.value.copy(_spotDirWorld);
        cu.uSpotLightColor.value.copy(this.cachedSpotColor).multiplyScalar(spotIntensity);
        cu.uSpotLightParams.value.set(spotInnerCos, spotOuterCos, 12.0, 0.0);
      }

      this.stageBuilder.updateImportedStageFrame(
        this.currentTime,
        alCfg,
        _stgLightDirView,
        _stgLightColor,
        this.stageConfig.stagePropTransform,
        this.camera.position,
        this.hemiLight.color,
        this.hemiLight.groundColor
      );
      this.syncStageFloorReflectionFrame();

      // Update 360° Kawaii stage or procedural modular stage every frame (including custom stage sky/particles/fog overlays)
      const alCfgOverlay = this.stageConfig.stageAutoLuminous;
      const customOverlayNeedsUpdate =
        this.stageBuilder.hasImportedStage() &&
        Boolean(
          alCfgOverlay?.allowSkyOverlay ||
            alCfgOverlay?.allowParticleOverlay ||
            alCfgOverlay?.allowFloorFogOverlay
        );
      if (!this.stageBuilder.hasImportedStage() || customOverlayNeedsUpdate) {
        if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360' || customOverlayNeedsUpdate) {
          const focusChar = this.activeCharacter;
          this.kawaiiStage.update(rawDt, {
            focusX: focusChar?.posX ?? 0,
            focusZ: focusChar?.posZ ?? 0,
            isPlaying: this._isPlaying,
          });
        } else {
          if (!hasFrameAudioEnergy) {
            frameAudioEnergy = audioSyncManager.getAudioEnergy();
            hasFrameAudioEnergy = true;
          }
          this.stageBuilder.updateFrame(
            rawDt,
            nowSec,
            this.stageConfig,
            this.crowdConfig,
            frameAudioEnergy!,
            this.isPlaying,
            this.performanceMode === 'helio_60fps' && this.isMobileDevice,
            Math.max(1, this.getVisibleCharacterCount())
          );
        }
      }

      if (this.renderer.shadowMap.enabled) {
        this.shadowFrameParity = (this.shadowFrameParity + 1) & 1;
        const allowMobileShadowSkip =
          this.isMobileDevice &&
          !this.isExportRecording &&
          !this.shadowDirty &&
          this.shadowFrameParity !== 0;
        if (
          !allowMobileShadowSkip &&
          (this.isPlaying ||
            this.isPausedPhysicsAlive() ||
            this.shadowDirty)
        ) {
          if (!this.isExportRecording || this.recordingFrameSkip || this.shadowDirty) {
            this.renderer.shadowMap.needsUpdate = true;
            this.shadowDirty = false;
          }
        }
      }

      const usePostFX = this.needsAnyPostFX();

      let activeGpuQuery: WebGLQuery | null = null;
      this.gpuQuerySampleCounter = (this.gpuQuerySampleCounter + 1) % 24;
      const shouldSampleGpuTimer = this.gpuQuerySampleCounter === 0;
      const glCtx =
        shouldSampleGpuTimer && this.gpuTimerExt
          ? (this.renderer.getContext() as WebGL2RenderingContext)
          : null;
      if (this.gpuTimerExt && glCtx && this.pendingGpuQueries.length === 0 && !glCtx.isContextLost?.()) {
        try {
          activeGpuQuery = glCtx.createQuery();
          if (activeGpuQuery) {
            glCtx.beginQuery(this.gpuTimerExt.TIME_ELAPSED_EXT, activeGpuQuery);
          }
        } catch {
          activeGpuQuery = null;
        }
      }

      try {
        if (usePostFX) {
          this.ensureComposer();
          if (this.hasBodyPartMaskActive()) {
            this.renderScopeMask();
          }

          if (this.uberPostPass && this.experimentalSettings.motionBlurEnabled) {
            const u = this.uberPostPass.uniforms;
            if (!this.hasPrevCamPosForBlur) {
              this.prevCamPosForBlur.copy(this.camera.position);
              this.hasPrevCamPosForBlur = true;
            }
            this.camDeltaTmp.subVectors(this.camera.position, this.prevCamPosForBlur);
            this.prevCamPosForBlur.copy(this.camera.position);

            const isHardCutBlur =
              this.camDeltaTmp.lengthSq() > 0.64 ||
              Boolean(this.useVMDCamera && this.lastVmdEvalResult?.isHardCutSpan);

            // Normalize displacement to a 60fps shutter window so 30fps mobile & 60fps desktop feel identical
            const shutterNorm = THREE.MathUtils.clamp((1 / 60) / Math.max(0.008, rawDt), 0.35, 1.35);

            let camVx = 0;
            let camVy = 0;
            if (!isHardCutBlur) {
              _camRightVec.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
              _camUpVec.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
              const rawCamVx =
                (-this.camDeltaTmp.dot(_camRightVec) * 0.55 - this.smoothOrbitYawVel * 0.004) * shutterNorm;
              const rawCamVy = -this.camDeltaTmp.dot(_camUpVec) * 0.55 * shutterNorm;
              camVx = Math.abs(rawCamVx) > 0.0008 ? rawCamVx : 0;
              camVy = Math.abs(rawCamVy) > 0.0008 ? rawCamVy : 0;
            }
            (u.uBlurCamVel.value as THREE.Vector2).set(
              THREE.MathUtils.clamp(camVx, -0.055, 0.055),
              THREE.MathUtils.clamp(camVy, -0.055, 0.055)
            );

            // Track 6 body anchors (Head, Chest, L-Hand, R-Hand, Hips, Feet) in pure model world-delta -> screen UV
            const activeSlot = this.activeCharacter;
            const mbTarget = this.experimentalSettings.motionBlurTarget;
            if (isHardCutBlur || !activeSlot || activeSlot.id !== this.blurTrackedCharId) {
              this.blurAnchorValid.fill(0);
              this.blurTrackedCharId = activeSlot?.id ?? null;
            }

            if (this.lastBlurPassRef !== this.uberPostPass || this._blurAnchorUniforms.length !== 6) {
              this.lastBlurPassRef = this.uberPostPass;
              this._blurAnchorUniforms.length = 6;
              this._blurAnchorUniforms[0] = u.uBlurAnchor0.value as THREE.Vector4;
              this._blurAnchorUniforms[1] = u.uBlurAnchor1.value as THREE.Vector4;
              this._blurAnchorUniforms[2] = u.uBlurAnchor2.value as THREE.Vector4;
              this._blurAnchorUniforms[3] = u.uBlurAnchor3.value as THREE.Vector4;
              this._blurAnchorUniforms[4] = u.uBlurAnchor4.value as THREE.Vector4;
              this._blurAnchorUniforms[5] = u.uBlurAnchor5.value as THREE.Vector4;
            }
            const anchorUniforms = this._blurAnchorUniforms;

            if (activeSlot && activeSlot.visible && mbTarget !== 'stage_floor') {
              if (camMatrixDirty) {
                this.camera.updateMatrixWorld();
                this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
                camMatrixDirty = false;
              }

              const hb = activeSlot.hitBones;
              const h = (activeSlot.model.modelHeight || 1.65) * activeSlot.scale;
              const baseWorldY = activeSlot.stageSurfaceY + activeSlot.posY;
              const lHandBone = hb.wristLeftBone || hb.elbowLeftBone || hb.armLeftBone;
              const rHandBone = hb.wristRightBone || hb.elbowRightBone || hb.armRightBone;
              const lFootBone = hb.ankleLeftBone || hb.kneeLeftBone;
              const rFootBone = hb.ankleRightBone || hb.kneeRightBone;

              for (let k = 0; k < 6; k++) {
                if (k === 0) {
                  if (hb.headBone) this.blurCurWorldTmp.setFromMatrixPosition(hb.headBone.matrixWorld);
                  else this.blurCurWorldTmp.set(activeSlot.posX, baseWorldY + h * 0.88, activeSlot.posZ);
                } else if (k === 1) {
                  if (hb.chestCenterBone) this.blurCurWorldTmp.setFromMatrixPosition(hb.chestCenterBone.matrixWorld);
                  else this.blurCurWorldTmp.set(activeSlot.posX, baseWorldY + h * 0.68, activeSlot.posZ);
                } else if (k === 2) {
                  if (lHandBone) this.blurCurWorldTmp.setFromMatrixPosition(lHandBone.matrixWorld);
                  else this.blurCurWorldTmp.set(activeSlot.posX, baseWorldY + h * 0.58, activeSlot.posZ);
                } else if (k === 3) {
                  if (rHandBone) this.blurCurWorldTmp.setFromMatrixPosition(rHandBone.matrixWorld);
                  else this.blurCurWorldTmp.set(activeSlot.posX, baseWorldY + h * 0.58, activeSlot.posZ);
                } else if (k === 4) {
                  if (hb.hipCenterBone) this.blurCurWorldTmp.setFromMatrixPosition(hb.hipCenterBone.matrixWorld);
                  else this.blurCurWorldTmp.set(activeSlot.posX, baseWorldY + h * 0.52, activeSlot.posZ);
                } else {
                  if (lFootBone && rFootBone) {
                    this.blurCurWorldTmp.setFromMatrixPosition(lFootBone.matrixWorld);
                    this.blurCurWorldBTmp.setFromMatrixPosition(rFootBone.matrixWorld);
                    this.blurCurWorldTmp.add(this.blurCurWorldBTmp).multiplyScalar(0.5);
                  } else if (lFootBone || rFootBone) {
                    this.blurCurWorldTmp.setFromMatrixPosition((lFootBone || rFootBone)!.matrixWorld);
                  } else {
                    this.blurCurWorldTmp.set(activeSlot.posX, baseWorldY + h * 0.14, activeSlot.posZ);
                  }
                }

                this.focusWorldTmp.copy(this.blurCurWorldTmp).project(this.camera);
                const curU = this.focusWorldTmp.x * 0.5 + 0.5;
                const curV = this.focusWorldTmp.y * 0.5 + 0.5;
                const onScreen =
                  this.focusWorldTmp.z >= -1.0 &&
                  this.focusWorldTmp.z <= 1.0 &&
                  Number.isFinite(curU) &&
                  Number.isFinite(curV);

                if (!onScreen) {
                  anchorUniforms[k].set(-9, -9, 0, 0);
                  this.blurAnchorValid[k] = 0;
                  continue;
                }

                let modelDu = 0;
                let modelDv = 0;
                if (this.blurAnchorValid[k] === 1 && !isHardCutBlur) {
                  // Project previous world position through CURRENT camera to isolate pure model motion from camera pan
                  this.blurPrevProjTmp.copy(this.blurAnchorPrevWorld[k]).project(this.camera);
                  const prevU = this.blurPrevProjTmp.x * 0.5 + 0.5;
                  const prevV = this.blurPrevProjTmp.y * 0.5 + 0.5;
                  if (Number.isFinite(prevU) && Number.isFinite(prevV)) {
                    modelDu = THREE.MathUtils.clamp((curU - prevU) * shutterNorm * 1.35, -0.06, 0.06);
                    modelDv = THREE.MathUtils.clamp((curV - prevV) * shutterNorm * 1.35, -0.06, 0.06);
                  }
                }
                this.blurAnchorPrevWorld[k].copy(this.blurCurWorldTmp);
                this.blurAnchorValid[k] = 1;
                anchorUniforms[k].set(curU, curV, modelDu, modelDv);
              }
            } else {
              for (let k = 0; k < 6; k++) {
                anchorUniforms[k].set(-9, -9, 0, 0);
              }
              this.blurAnchorValid.fill(0);
            }
          } else {
            this.hasPrevCamPosForBlur = false;
            this.blurAnchorValid.fill(0);
          }

          this.renderMainFrameWithCapture(true);
        } else {
          this.hasPrevCamPosForBlur = false;
          this.blurAnchorValid.fill(0);
          this.renderMainFrameWithCapture(false);
        }
      } finally {
        if (activeGpuQuery && this.gpuTimerExt && glCtx) {
          try {
            glCtx.endQuery(this.gpuTimerExt.TIME_ELAPSED_EXT);
            this.pendingGpuQueries.push(activeGpuQuery);
          } catch {
            try {
              glCtx.deleteQuery(activeGpuQuery);
            } catch {
              // Ignore cleanup error
            }
          }
        }
      }

      if (this.isExportRecording && this.activeRecordTrack?.requestFrame) {
        if (this.recordingTargetFps >= 60 || this.recordingFrameSkip) {
          this.activeRecordTrack.requestFrame();
        }
      }

      const frameCpuMs = Math.max(0, performance.now() - workStartMs);
      this.lastCpuFrameMs = frameCpuMs;
      this.frameWorkMsSum += frameCpuMs;
      this.workSamplesMs[this.workSampleIdx] = frameCpuMs;
      this.workSampleIdx = (this.workSampleIdx + 1) % 60;
      if (this.workSampleCount < 60) this.workSampleCount++;

      this.scheduleNextFrame();
    };

    this.loopTickFn = tick;
    this.isLoopRunning = true;
    this.isSetTimeoutLoop = false;
    this.frameId = requestAnimationFrame(tick);
  }

  private scheduleNextFrame() {
    if (this.disposed || this.isContextLost || !this.loopTickFn) return;
    if (this.engineOptimizer.visibilitySleepEnabled && typeof document !== 'undefined' && document.hidden) {
      this.frameId = 0;
      this.isLoopRunning = false;
      this.isSetTimeoutLoop = false;
      this.isIdleSleeping = true;
      return;
    }

    const now = performance.now();
    const keepPhysicsAlive = this.isPausedPhysicsAlive();
    const canIdleSleep =
      this.engineOptimizer.idleSleepEnabled &&
      !this._isPlaying &&
      !keepPhysicsAlive &&
      !this.camTransitionActive &&
      !this.isExportRecording &&
      !this.autoOrbit360 &&
      !this.activeDrag.active &&
      now - this.lastInteractionMs >= this.engineOptimizer.idleSleepDelayMs;

    if (canIdleSleep) {
      const wasSleeping = this.isIdleSleeping;
      this.isIdleSleeping = true;
      if (!wasSleeping) {
        this.callbacks.onStatsUpdate?.(this.getRenderStats());
      }
      const wakeFps = this.engineOptimizer.idleWakeFps;
      if (wakeFps <= 0) {
        this.frameId = 0;
        this.isLoopRunning = false;
        this.isSetTimeoutLoop = false;
        return;
      }
      this.isLoopRunning = true;
      this.isSetTimeoutLoop = true;
      this.frameId = window.setTimeout(
        this.onLoopTimeoutTick,
        Math.max(66, Math.round(1000 / wakeFps))
      );
      return;
    }

    this.isIdleSleeping = false;
    this.isSetTimeoutLoop = false;
    this.isLoopRunning = true;
    if (this.isSoftwareGl) {
      this.afterDraw(this.onSoftwareGlTick);
    } else {
      this.frameId = requestAnimationFrame(this.loopTickFn);
    }
  }

  wakeLoop() {
    const now = performance.now();
    this.lastInteractionMs = now;
    this.isIdleSleeping = false;
    if (this.disposed || this.isContextLost || !this.loopTickFn) return;
    if (this.engineOptimizer.visibilitySleepEnabled && typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (!this.isLoopRunning || this.isSetTimeoutLoop) {
      if (this.isSetTimeoutLoop) {
        clearTimeout(this.frameId);
      } else {
        cancelAnimationFrame(this.frameId);
      }
      this.lastTickMs = now;
      this.lastRenderPacingMs = 0;
      this.lastRenderedTimestampMs = 0;
      this.fpsFrameCount = 0;
      this.frameWorkMsSum = 0;
      this.pacerCadenceMisses = 0;
      this.fpsWindowStart = now;
      this.customDynStepDownWindows = 0;
      this.dprStepDownStableWindows = 0;
      this.isSetTimeoutLoop = false;
      this.isLoopRunning = true;
      if (this.isSoftwareGl) {
        this.afterDraw(this.onSoftwareGlTick);
      } else {
        this.frameId = requestAnimationFrame(this.loopTickFn);
      }
    }
  }

  private afterDraw(cb: () => void) {
    if (this.disposed || this.isContextLost) return;
    if (this.frameId !== 0) {
      if (this.isSetTimeoutLoop) clearTimeout(this.frameId);
      else cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.isSetTimeoutLoop = true;
    const poll = () => {
      if (this.disposed || this.isContextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private applyViewportResize(w: number, h: number) {
    if (!this.container || this.disposed || this.isExportRecording) return;
    if (w < 2 || h < 2) return;
    const aspect = w / h;
    const aspectChanged = Math.abs(aspect - this.camera.aspect) > 0.001;
    if (aspectChanged) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    const targetDpr = this.computeTargetPixelRatio();
    const targetPhysW = Math.max(1, Math.round(w * targetDpr));
    const targetPhysH = Math.max(1, Math.round(h * targetDpr));
    const bufferChanged =
      this.renderer.domElement.width !== targetPhysW ||
      this.renderer.domElement.height !== targetPhysH ||
      Math.abs(targetDpr - this.renderer.getPixelRatio()) > 0.005 ||
      Math.abs(w - this.lastViewportW) > 0.5 ||
      Math.abs(h - this.lastViewportH) > 0.5;

    if (bufferChanged) {
      this.lastViewportW = w;
      this.lastViewportH = h;
      this.renderer.setPixelRatio(targetDpr);
      this.renderer.setSize(w, h);
      this.syncComposerSize();
      this.resetScreenCaptureForResize();
    }
    if (aspectChanged) {
      this.callbacks.onOrientationChange?.(aspect < 0.98 ? 'portrait' : 'landscape', aspect);
    }
    if (aspectChanged || bufferChanged) {
      this.wakeLoop();
    }
  }

  private onWindowResize = () => {
    if (!this.container || this.disposed || this.isExportRecording) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;

    // Debounce small height-only jitter (e.g. Android Chrome URL bar show/hide) to avoid thrashing WebGL FBOs
    const isSmallHeightJitter =
      this.isMobileDevice &&
      this.lastViewportW > 0 &&
      Math.abs(w - this.lastViewportW) < 2 &&
      Math.abs(h - this.lastViewportH) > 0 &&
      Math.abs(h - this.lastViewportH) < 140;

    if (isSmallHeightJitter) {
      if (this.windowResizeTimer !== 0) {
        clearTimeout(this.windowResizeTimer);
      }
      this.windowResizeTimer = window.setTimeout(() => {
        this.windowResizeTimer = 0;
        if (!this.container || this.disposed || this.isExportRecording) return;
        const nw = this.container.clientWidth || window.innerWidth;
        const nh = this.container.clientHeight || window.innerHeight;
        this.applyViewportResize(nw, nh);
      }, 120);
      return;
    }

    if (this.windowResizeTimer !== 0) {
      clearTimeout(this.windowResizeTimer);
      this.windowResizeTimer = 0;
    }
    this.applyViewportResize(w, h);
  };

  dispose() {
    this.disposed = true;
    this.isLoopRunning = false;
    cancelAnimationFrame(this.frameId);
    if (this.resolutionResizeRafId !== 0) {
      cancelAnimationFrame(this.resolutionResizeRafId);
      this.resolutionResizeRafId = 0;
    }
    if (this.windowResizeTimer !== 0) {
      clearTimeout(this.windowResizeTimer);
      this.windowResizeTimer = 0;
    }
    clearTimeout(this.frameId);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('resize', this.onWindowResize);
    window.removeEventListener('orientationchange', this.onWindowResize);
    window.visualViewport?.removeEventListener('resize', this.onWindowResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onWalkKeyDown);
    window.removeEventListener('keyup', this.onWalkKeyUp);
    window.removeEventListener('blur', this.onWalkWindowBlur);
    this.controls.removeEventListener('start', this.onCameraControlStart);
    this.controls.removeEventListener('change', this.onCameraControlChange);
    this.controls.dispose();
    const allSlots = [...this.characters];
    this.characters = [];
    allSlots.forEach((slot) => this.disposeSlot(slot));
    this.stageBuilder.dispose();
    this.kawaiiStage.dispose();
    this.scopeMaskTarget?.dispose();
    this.hdBlitMat?.dispose();
    this.hdBlitMat = null;
    this.hdBlitQuad?.dispose();
    this.hdBlitQuad = null;
    this.disposeComposer();
    this.releaseScreenCaptureTexture();
    this.screenCaptureBlackTex?.dispose();
    this.screenCaptureBlackTex = null;
    this.liveScreenMaterials.length = 0;
    this.hdrEnvTarget?.dispose();
    this.hdrEnvTarget = null;
    this.contactShadowTex.dispose();
    this.activeCharRing.geometry.dispose();
    (this.activeCharRing.material as THREE.Material).dispose();
    this.clearPendingGpuQueries(true);
    audioSyncManager.stopProceduralGroove();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
