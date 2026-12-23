import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clipboard,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal,
  Focus,
  Hand,
  Lock,
  Minus,
  Move,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  AutoCenterMode,
  BodyProportions,
  BonePoseOffset,
  CameraCreatorMode,
  CameraKeyframeCurve,
  CameraPreset,
  CameraPresetConfig,
  CameraViewMode,
  CastFormation,
  CustomCameraKeyframe,
  ExtendedPosePreset,
  FloorGroundingConfig,
  LoadedMMDModel,
  ModelPartInfo,
  MorphQuickPreset,
  ParsedVMD,
  SavedModelState,
  SceneCharacterSummary,
  StageInteractionMode,
  VmdCameraAdaptConfig,
  VmdCameraOrientationMode,
} from '../../types';
import { DEFAULT_BODY_PROPORTIONS } from '../../mmd/ShaderLibrary';
import { CAMERA_PRESET_ORDER, DEFAULT_CAMERA_PRESETS, SimpleCameraRecipe } from '../../mmd/CameraPresets';
import { DEFAULT_VMD_CAMERA_ADAPT_CONFIG } from '../../mmd/VMDParser';
import { DEFAULT_FLOOR_GROUNDING_CONFIG } from '../../mmd/StageThemes';
import { isShirtPartName, isSkirtPartName, translateMMDName } from '../../mmd/AutoTranslator';
import { SliderRow } from './SliderRow';

export type ResourceSection = 'body' | 'parts' | 'camera' | 'pose' | 'morphs' | 'cast';
type BoneCategory = 'all' | 'body' | 'arms' | 'legs' | 'face';

export interface ResourceEditorTabProps {
  model: LoadedMMDModel | null;
  cast: SceneCharacterSummary[];
  activeCharacterId: string;
  bodyProportions: BodyProportions;
  characterTransform: {
    posX: number;
    posY: number;
    posZ: number;
    rotationY: number;
    scale: number;
    visible: boolean;
  };
  stageInteractionMode: StageInteractionMode;
  shapeLocked: boolean;
  onToggleShapeLock: () => void;
  onStageInteractionModeChange: (mode: StageInteractionMode) => void;
  onBodyProportionsChange: (p: BodyProportions) => void;
  onCharacterTransformChange: (
    posX: number,
    posZ: number,
    rotationY: number,
    posY?: number,
    scale?: number
  ) => void;
  onResetCharacterTransform: () => void;

  parts: ModelPartInfo[];
  cameraMode: CameraViewMode;
  cameraFov: number;
  followActiveChar: boolean;
  autoCenterMode: AutoCenterMode;
  cameraPresets: Record<CameraPreset, CameraPresetConfig>;
  camCreatorEnabled: boolean;
  camCreatorMode: CameraCreatorMode;
  camCreatorPlaying: boolean;
  camKeyframes: CustomCameraKeyframe[];
  hasVMDCamera: boolean;
  activeCameraVMD: ParsedVMD | null;
  vmdCameraAdapt: VmdCameraAdaptConfig;
  floorGrounding: FloorGroundingConfig;
  deviceOrientation: 'portrait' | 'landscape';
  viewportAspect: number;
  autoOrbit360: boolean;
  showSkeleton: boolean;
  showAxes: boolean;
  eyeTracking: boolean;
  autoBlink: boolean;
  lipSync: boolean;
  selectedBone: string;
  boneOffset: BonePoseOffset;
  hasCopiedPose: boolean;
  morphValues: Record<string, number>;
  savedModels: SavedModelState[];
  hasSavedForActive: boolean;
  activeSaveKey: string;
  saveStatus: string;
  poseLocked: boolean;
  morphsLocked: boolean;
  onTogglePoseLock: () => void;
  onToggleMorphsLock: () => void;
  onSaveModelChanges: () => void;
  onExportPMX: () => void;
  onApplySavedChanges: (key: string) => void;
  onDeleteSavedChanges: (key: string) => void;
  onAddBuiltinModel: (v: 'aria_idol' | 'luna_cyber') => void;
  onUploadExtraModelFiles: (files: FileList | File[]) => void;
  onSelectCharacter: (id: string) => void;
  onCloneCharacter: (id: string) => void;
  onToggleCharacterVisible: (id: string, visible: boolean) => void;
  onRemoveCharacter: (id: string) => void;
  onApplyFormation: (formation: CastFormation) => void;
  onTogglePart: (partId: string, visible: boolean) => void;
  onTogglePartKeyword: (keyword: 'skirt' | 'shirt', visible: boolean) => void;
  onRestoreAllParts: () => void;
  onCameraModeChange: (mode: CameraViewMode) => void;
  onCameraFovChange: (fov: number) => void;
  onToggleFollowActiveChar: () => void;
  onCycleAutoCenterMode: () => void;
  onUpdateCameraPreset: (id: CameraPreset, next: CameraPresetConfig) => void;
  onCaptureCurrentAsPreset: (id: CameraPreset) => void;
  onResetCameraPreset: (id: CameraPreset) => void;
  onToggleCamCreatorEnabled: () => void;
  onCamCreatorModeChange: (mode: CameraCreatorMode) => void;
  onToggleCamCreatorPlaying: () => void;
  onApplySimpleCamRecipe: (recipe: SimpleCameraRecipe, zoomScale: number, cycles: number, curve: CameraKeyframeCurve) => void;
  onApplySimpleCamChain: (chain: CameraPreset[], zoomScale: number, cycles: number, curve: CameraKeyframeCurve) => void;
  onAddCamKeyframeAtNow: (presetTag?: CameraPreset) => void;
  onUpdateCamKeyframeFromNow: (id: string) => void;
  onUpdateCamKeyframeFields: (id: string, patch: Partial<CustomCameraKeyframe>) => void;
  onDuplicateCamKeyframe: (id: string) => void;
  onDeleteCamKeyframe: (id: string) => void;
  onClearCamKeyframes: () => void;
  onPreviewCamKeyframe: (kf: CustomCameraKeyframe) => void;
  onFocusFace: () => void;
  onToggleAutoOrbit360: () => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onResetCamera: () => void;
  onUploadCameraVMD: (files: FileList | File[]) => void;
  onClearCameraVMD: () => void;
  onVmdCameraAdaptChange: (cfg: VmdCameraAdaptConfig) => void;
  onResetVmdCameraAdapt: () => void;
  onFloorGroundingChange: (cfg: FloorGroundingConfig) => void;
  onResetFloorGrounding: () => void;
  onApplyPosePreset: (preset: ExtendedPosePreset) => void;
  onMirrorPose: () => void;
  onCopyPose: () => void;
  onPastePose: () => void;
  onResetSingleBone: (boneName: string) => void;
  onResetPose: () => void;
  onToggleSkeleton: () => void;
  onToggleAxes: () => void;
  onToggleEyeTracking: () => void;
  onToggleAutoBlink: () => void;
  onToggleLipSync: () => void;
  onSelectBone: (boneName: string) => void;
  onBoneOffsetChange: (boneName: string, offset: BonePoseOffset) => void;
  onMorphChange: (name: string, val: number) => void;
  onApplyMorphPreset: (preset: MorphQuickPreset) => void;
  onOpenDiagnostics?: () => void;
  showFreeViewHud: boolean;
  onToggleFreeViewHud: () => void;
}

const CURVE_OPTIONS: readonly [CameraKeyframeCurve, string][] = [
  ['smooth', 'Smooth'],
  ['linear', 'Linear'],
  ['ease_in_out', 'Ease'],
  ['snap', 'Snap'],
];

const SIMPLE_RECIPES: readonly [SimpleCameraRecipe, string][] = [
  ['showcase_360', '360° Orbit'],
  ['top_to_under', 'Top→Under'],
  ['glamour_scan', 'Body Scan'],
  ['front_to_back', 'Front↔Back'],
];

const POSE_PRESETS: readonly [ExtendedPosePreset, string][] = [
  ['idle', 'Idle'],
  ['model_pose', 'Model'],
  ['hip_sway', 'Sway'],
  ['sit', 'Sit'],
  ['jump', 'Jump'],
  ['t_pose', 'T-Pose'],
];

const FORMATIONS: readonly [CastFormation, string][] = [
  ['solo', 'Solo'],
  ['duo', 'Duo'],
  ['trio_v', 'Trio V'],
  ['lineup', 'Lineup'],
  ['circle', 'Circle'],
];

const MORPH_PRESETS: readonly [MorphQuickPreset, string][] = [
  ['smile', 'Smile'],
  ['wink', 'Wink'],
  ['surprised', 'Shock'],
  ['shy', 'Shy'],
  ['neutral', 'Neutral'],
];

const BONE_CATEGORIES: readonly [BoneCategory, string][] = [
  ['all', 'All'],
  ['body', 'Body'],
  ['arms', 'Arms'],
  ['legs', 'Legs'],
  ['face', 'Face'],
];

const RESOURCE_SUBTABS: readonly { id: ResourceSection; label: string }[] = [
  { id: 'body', label: 'Body' },
  { id: 'parts', label: 'Parts' },
  { id: 'camera', label: 'Cam' },
  { id: 'pose', label: 'Pose' },
  { id: 'morphs', label: 'Morphs' },
  { id: 'cast', label: 'Cast/Save' },
];

function classifyBoneCategory(raw: string, en: string): BoneCategory {
  const s = `${raw} ${en}`.toLowerCase();
  if (/head|neck|eye|brow|jaw|mouth|hair|face|頭|首|目|眉|口|髪/.test(s)) return 'face';
  if (/arm|elbow|wrist|hand|shoulder|finger|thumb|clavicle|腕|ひじ|手|肩|指/.test(s)) return 'arms';
  if (/leg|knee|ankle|foot|toe|thigh|calf|足|ひざ|足首|つま先|腿/.test(s)) return 'legs';
  return 'body';
}

export const ResourceEditorTab: React.FC<ResourceEditorTabProps> = React.memo((props) => {
  const {
    model,
    cast,
    activeCharacterId,
    bodyProportions,
    characterTransform,
    stageInteractionMode,
    shapeLocked,
    onToggleShapeLock,
    onStageInteractionModeChange,
    onBodyProportionsChange,
    onCharacterTransformChange,
    onResetCharacterTransform,
    parts,
    cameraMode,
    cameraFov,
    followActiveChar,
    autoCenterMode,
    cameraPresets,
    camCreatorEnabled,
    camCreatorMode,
    camCreatorPlaying,
    camKeyframes,
    hasVMDCamera,
    activeCameraVMD,
    vmdCameraAdapt,
    floorGrounding,
    deviceOrientation,
    viewportAspect,
    autoOrbit360,
    showSkeleton,
    showAxes,
    eyeTracking,
    autoBlink,
    lipSync,
    selectedBone,
    boneOffset,
    hasCopiedPose,
    morphValues,
    savedModels,
    hasSavedForActive,
    activeSaveKey,
    saveStatus,
    poseLocked,
    morphsLocked,
    onTogglePoseLock,
    onToggleMorphsLock,
    onSaveModelChanges,
    onExportPMX,
    onApplySavedChanges,
    onDeleteSavedChanges,
    onAddBuiltinModel,
    onUploadExtraModelFiles,
    onSelectCharacter,
    onCloneCharacter,
    onToggleCharacterVisible,
    onRemoveCharacter,
    onApplyFormation,
    onTogglePart,
    onTogglePartKeyword,
    onRestoreAllParts,
    onCameraModeChange,
    onCameraFovChange,
    onToggleFollowActiveChar,
    onCycleAutoCenterMode,
    onUpdateCameraPreset,
    onCaptureCurrentAsPreset,
    onResetCameraPreset,
    onToggleCamCreatorEnabled,
    onCamCreatorModeChange,
    onToggleCamCreatorPlaying,
    onApplySimpleCamRecipe,
    onApplySimpleCamChain,
    onAddCamKeyframeAtNow,
    onUpdateCamKeyframeFromNow,
    onUpdateCamKeyframeFields,
    onDuplicateCamKeyframe,
    onDeleteCamKeyframe,
    onClearCamKeyframes,
    onPreviewCamKeyframe,
    onFocusFace,
    onToggleAutoOrbit360,
    onSelectCameraPreset,
    onResetCamera,
    onUploadCameraVMD,
    onClearCameraVMD,
    onVmdCameraAdaptChange,
    onResetVmdCameraAdapt,
    onFloorGroundingChange,
    onResetFloorGrounding,
    onApplyPosePreset,
    onMirrorPose,
    onCopyPose,
    onPastePose,
    onResetSingleBone,
    onResetPose,
    onToggleSkeleton,
    onToggleAxes,
    onToggleEyeTracking,
    onToggleAutoBlink,
    onToggleLipSync,
    onSelectBone,
    onBoneOffsetChange,
    onMorphChange,
    onApplyMorphPreset,
    onOpenDiagnostics,
    showFreeViewHud,
    onToggleFreeViewHud,
  } = props;

  const [subTab, setSubTab] = useState<ResourceSection>('body');
  const [boneQuery, setBoneQuery] = useState('');
  const [boneCategory, setBoneCategory] = useState<BoneCategory>('all');

  const [selectedPresetId, setSelectedPresetId] = useState<CameraPreset>('front');
  const [editingPresetOpen, setEditingPresetOpen] = useState(false);
  const [simpleChain, setSimpleChain] = useState<CameraPreset[]>(['front', 'boob', 'ass', 'under', 'front']);
  const [simpleZoom, setSimpleZoom] = useState(1.0);
  const [simpleCycles, setSimpleCycles] = useState(1.0);
  const [simpleCurve, setSimpleCurve] = useState<CameraKeyframeCurve>('smooth');
  const [selectedKfId, setSelectedKfId] = useState<string>('');

  // Body & Stage Transform stable callbacks
  const propRef = useRef(bodyProportions);
  propRef.current = bodyProportions;
  const xformRef = useRef(characterTransform);
  xformRef.current = characterTransform;

  const updateProp = useCallback(
    <K extends keyof BodyProportions>(key: K, val: BodyProportions[K]) => {
      onBodyProportionsChange({ ...propRef.current, [key]: val });
    },
    [onBodyProportionsChange]
  );

  const onBoobSize = useCallback((v: number) => updateProp('boobSize', v), [updateProp]);
  const onBoobProj = useCallback((v: number) => updateProp('boobProjection', v), [updateProp]);
  const onBoobSpacing = useCallback((v: number) => updateProp('boobSpacing', v), [updateProp]);
  const onBoobDrop = useCallback((v: number) => updateProp('boobDrop', v), [updateProp]);
  const onUpperCutoff = useCallback((v: number) => updateProp('chestUpperCutoff', v), [updateProp]);
  const onWaistSize = useCallback((v: number) => updateProp('waistSize', v), [updateProp]);
  const onHipWidth = useCallback((v: number) => updateProp('hipWidth', v), [updateProp]);
  const onAssSize = useCallback((v: number) => updateProp('assSize', v), [updateProp]);
  const onAssLift = useCallback((v: number) => updateProp('assLift', v), [updateProp]);
  const onThighSize = useCallback((v: number) => updateProp('thighSize', v), [updateProp]);
  const onClearance = useCallback((v: number) => updateProp('outfitClearance', v), [updateProp]);
  const onToggleHideInner = useCallback(
    () => updateProp('hideInnerBody', !propRef.current.hideInnerBody),
    [updateProp]
  );

  const onStageX = useCallback(
    (v: number) =>
      onCharacterTransformChange(
        v,
        xformRef.current.posZ,
        xformRef.current.rotationY,
        xformRef.current.posY,
        xformRef.current.scale
      ),
    [onCharacterTransformChange]
  );
  const onStageY = useCallback(
    (v: number) =>
      onCharacterTransformChange(
        xformRef.current.posX,
        xformRef.current.posZ,
        xformRef.current.rotationY,
        v,
        xformRef.current.scale
      ),
    [onCharacterTransformChange]
  );
  const onStageZ = useCallback(
    (v: number) =>
      onCharacterTransformChange(
        xformRef.current.posX,
        v,
        xformRef.current.rotationY,
        xformRef.current.posY,
        xformRef.current.scale
      ),
    [onCharacterTransformChange]
  );
  const onTurnDeg = useCallback(
    (deg: number) =>
      onCharacterTransformChange(
        xformRef.current.posX,
        xformRef.current.posZ,
        (deg * Math.PI) / 180,
        xformRef.current.posY,
        xformRef.current.scale
      ),
    [onCharacterTransformChange]
  );
  const onStageScale = useCallback(
    (v: number) =>
      onCharacterTransformChange(
        xformRef.current.posX,
        xformRef.current.posZ,
        xformRef.current.rotationY,
        xformRef.current.posY,
        v
      ),
    [onCharacterTransformChange]
  );

  // Bone pose callbacks
  const boneRef = useRef({ selectedBone, boneOffset });
  boneRef.current = { selectedBone, boneOffset };

  const onBonePitch = useCallback(
    (deg: number) => {
      const { selectedBone: sb, boneOffset: bo } = boneRef.current;
      onBoneOffsetChange(sb, { ...bo, rx: (deg * Math.PI) / 180 });
    },
    [onBoneOffsetChange]
  );
  const onBoneYaw = useCallback(
    (deg: number) => {
      const { selectedBone: sb, boneOffset: bo } = boneRef.current;
      onBoneOffsetChange(sb, { ...bo, ry: (deg * Math.PI) / 180 });
    },
    [onBoneOffsetChange]
  );
  const onBoneRoll = useCallback(
    (deg: number) => {
      const { selectedBone: sb, boneOffset: bo } = boneRef.current;
      onBoneOffsetChange(sb, { ...bo, rz: (deg * Math.PI) / 180 });
    },
    [onBoneOffsetChange]
  );

  const translatedBones = useMemo(() => {
    const list = model?.boneNames || [];
    return list.map((raw, idx) => {
      const en = translateMMDName(raw, 'Bone', idx + 1);
      return {
        raw,
        en,
        cat: classifyBoneCategory(raw, en),
      };
    });
  }, [model]);

  const filteredBones = useMemo(() => {
    const q = boneQuery.trim().toLowerCase();
    return translatedBones
      .filter((b) => {
        if (boneCategory !== 'all' && b.cat !== boneCategory) return false;
        if (!q) return true;
        return b.en.toLowerCase().includes(q) || b.raw.toLowerCase().includes(q);
      })
      .slice(0, 60);
  }, [translatedBones, boneQuery, boneCategory]);

  const selectedBoneLabel = useMemo(() => {
    if (!selectedBone) return 'Select bone';
    return translateMMDName(selectedBone, 'Bone');
  }, [selectedBone]);

  const skirtParts = useMemo(
    () => parts.filter((p) => isSkirtPartName(p.rawName, p.name)),
    [parts]
  );
  const shirtParts = useMemo(
    () => parts.filter((p) => isShirtPartName(p.rawName, p.name)),
    [parts]
  );
  const hasVisibleSkirt = skirtParts.some((p) => p.visible);
  const hasVisibleShirt = shirtParts.some((p) => p.visible);

  const morphItems = useMemo(() => {
    const list = model?.morphNames.slice(0, 24) || [];
    return list.map((mn, idx) => ({
      raw: mn,
      label: translateMMDName(mn, 'Expression', idx + 1),
    }));
  }, [model]);

  const activeIdx = cast.findIndex((c) => c.id === activeCharacterId);

  return (
    <div className="space-y-2">
      {/* Unified Resource Editor Sub-navigation Strip */}
      <div className="flex items-center gap-1 overflow-x-auto studio-hscroll pb-1 border-b border-white/20">
        {RESOURCE_SUBTABS.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`shrink-0 whitespace-nowrap min-h-[24px] px-2.5 rounded text-[10px] font-semibold border transition-colors ${
                active ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/60'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. BODY SCULPTING, ANTI-CLIP & STAGE TRANSFORM */}
      {subTab === 'body' && (
        <div className="space-y-2">
          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div>
                <h3 className="metallic-title-plate text-[10.5px] font-bold neon-cyan uppercase tracking-wider">
                  Body &amp; Model Sculpt
                </h3>
                <p className="text-[9.5px] neon-ui opacity-75 mt-1">
                  Neck-shielded sculpting: grows chest roundness cleanly without pulling collarbones or chin
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => onBodyProportionsChange({ ...DEFAULT_BODY_PROPORTIONS })}
                  className="min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/40 hover:border-white text-[10px] font-semibold neon-cyan flex items-center gap-1"
                  title="Reset all body proportions to default"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Reset Body
                </button>
                <button
                  onClick={onToggleShapeLock}
                  className={`min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                    shapeLocked ? 'border-white/35 bg-[#0d1016] neon-ui' : 'border-white bg-zinc-800/90 neon-cyan'
                  }`}
                >
                  {shapeLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  <span>{shapeLocked ? 'Locked' : 'Unlocked'}</span>
                </button>
              </div>
            </div>

            {cast.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll pt-1 border-t border-white/15">
                {cast.map((c, idx) => (
                  <button
                    key={c.id}
                    onClick={() => onSelectCharacter(c.id)}
                    className={`shrink-0 min-h-[22px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                      c.id === activeCharacterId ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                    }`}
                  >
                    #{idx + 1} {c.name}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/15 overflow-x-auto studio-hscroll">
              <span className="text-[9.5px] font-semibold neon-cyan shrink-0">
                Touch #{activeIdx >= 0 ? activeIdx + 1 : 1}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => onStageInteractionModeChange('orbit')}
                  className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                    stageInteractionMode === 'orbit' ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                  }`}
                >
                  <Hand className="w-2.5 h-2.5" /> Orbit
                </button>
                <button
                  onClick={() => onStageInteractionModeChange('move_xz')}
                  className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                    stageInteractionMode === 'move_xz' ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                  }`}
                >
                  <Move className="w-2.5 h-2.5" /> Move XZ
                </button>
                <button
                  onClick={() => onStageInteractionModeChange('rotate_y')}
                  className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                    stageInteractionMode === 'rotate_y' ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                  }`}
                >
                  <RotateCw className="w-2.5 h-2.5" /> Turn
                </button>
              </div>
            </div>
          </div>

          <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${shapeLocked ? 'border-white/25' : 'border-white/60'} space-y-2`}>
            <div className="flex items-center justify-between">
              <span className="metallic-title-plate text-[10px] font-bold neon-cyan">
                <Shield className="w-3 h-3" /> Bust Sculpting &amp; Neck Guard
              </span>
              <span className="text-[10px] font-mono-tabular neon-cyan">
                {bodyProportions.boobSize.toFixed(2)}x · {(bodyProportions.boobProjection ?? 1).toFixed(2)}x
              </span>
            </div>

            <div className={`flex flex-col gap-2 ${shapeLocked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Boob Volume"
                description="Metaphor: Like filling two soft water balloons under a shirt — grows bust fullness without stretching shoulders."
                value={bodyProportions.boobSize}
                defaultValue={DEFAULT_BODY_PROPORTIONS.boobSize}
                min={0.5}
                max={2.2}
                step={0.04}
                unit="x"
                rose
                locked={shapeLocked}
                onChange={onBoobSize}
              />
              <SliderRow
                label="Forward Projection"
                description="Metaphor: Like pushing out forward like a camera lens — adds front depth without bulging sideways into arms."
                value={bodyProportions.boobProjection ?? 1.0}
                defaultValue={1.0}
                min={0.6}
                max={1.8}
                step={0.04}
                unit="x"
                rose
                locked={shapeLocked}
                onChange={onBoobProj}
              />
              <SliderRow
                label="Bust Spacing (Gap)"
                description="Metaphor: Sliding two cushions slightly closer together or wider apart across the ribcage."
                value={bodyProportions.boobSpacing ?? 1.0}
                defaultValue={1.0}
                min={0.7}
                max={1.4}
                step={0.02}
                unit="x"
                locked={shapeLocked}
                onChange={onBoobSpacing}
              />
              <SliderRow
                label="Gravity Settle Drop"
                description="Metaphor: Like heavier fruit resting lower in a soft hammock — sets bust height up or down gently."
                value={bodyProportions.boobDrop ?? 0.0}
                defaultValue={0.0}
                min={-0.05}
                max={0.06}
                step={0.005}
                unit="m"
                locked={shapeLocked}
                onChange={onBoobDrop}
              />
              <SliderRow
                label="Upper Chest & Chin Shield"
                description="Metaphor: Like an invisible collar brace — keeps upper sternum, neck, and chin locked in place so they never stretch upward."
                value={bodyProportions.chestUpperCutoff ?? 0.85}
                defaultValue={0.85}
                min={0.55}
                max={1.15}
                step={0.02}
                unit="x"
                locked={shapeLocked}
                onChange={onUpperCutoff}
              />
            </div>
          </div>

          <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${shapeLocked ? 'border-white/25' : 'border-white/60'} space-y-2`}>
            <div className="flex items-center justify-between">
              <span className="metallic-title-plate text-[10px] font-bold neon-cyan">Waist, Glutes &amp; Thighs</span>
              <span className="text-[10px] font-mono-tabular neon-cyan">
                {bodyProportions.assSize.toFixed(2)}x · {bodyProportions.thighSize.toFixed(2)}x
              </span>
            </div>

            <div className={`flex flex-col gap-2 ${shapeLocked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Waist Width"
                description="Metaphor: Like tightening a belt gently around the tummy to shape an hourglass silhouette."
                value={bodyProportions.waistSize ?? 1.0}
                defaultValue={1.0}
                min={0.72}
                max={1.25}
                step={0.02}
                unit="x"
                locked={shapeLocked}
                onChange={onWaistSize}
              />
              <SliderRow
                label="Hip Curve Width"
                description="Metaphor: Widens outer hips side-to-side smoothly like sculpting clay without bending leg bones."
                value={bodyProportions.hipWidth ?? 1.0}
                defaultValue={1.0}
                min={0.75}
                max={1.45}
                step={0.02}
                unit="x"
                locked={shapeLocked}
                onChange={onHipWidth}
              />
              <SliderRow
                label="Ass Volume"
                description="Metaphor: Plumps rear curves evenly like inflating a soft sofa cushion."
                value={bodyProportions.assSize}
                defaultValue={DEFAULT_BODY_PROPORTIONS.assSize}
                min={0.5}
                max={2.2}
                step={0.04}
                unit="x"
                rose
                locked={shapeLocked}
                onChange={onAssSize}
              />
              <SliderRow
                label="Ass Lift"
                description="Metaphor: Nudges glute fullness upward or downward without shifting legs."
                value={bodyProportions.assLift ?? 0.0}
                defaultValue={0.0}
                min={-0.05}
                max={0.06}
                step={0.005}
                unit="m"
                rose
                locked={shapeLocked}
                onChange={onAssLift}
              />
              <SliderRow
                label="Thigh Fullness"
                description="Metaphor: Thickens or slims upper thighs smoothly like tailoring fitted jeans."
                value={bodyProportions.thighSize}
                defaultValue={DEFAULT_BODY_PROPORTIONS.thighSize}
                min={0.5}
                max={2.0}
                step={0.04}
                unit="x"
                rose
                locked={shapeLocked}
                onChange={onThighSize}
              />
            </div>
          </div>

          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-2">
            <div className="flex items-center justify-between">
              <span className="metallic-title-plate text-[10px] font-bold neon-cyan">Anti-Clipping Armor</span>
              <button
                type="button"
                onClick={onToggleHideInner}
                className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                  bodyProportions.hideInnerBody ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                <Sparkles className="w-2.5 h-2.5" />
                <span>Tuck Inner Skin: {bodyProportions.hideInnerBody ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className={shapeLocked ? 'pointer-events-none opacity-75' : ''}>
              <SliderRow
                label="Outfit Air Clearance"
                description="Metaphor: Like slipping a thin air cushion between skin and clothes so fabric never pokes through during dance moves."
                value={bodyProportions.outfitClearance ?? 1.0}
                defaultValue={1.0}
                min={0.5}
                max={2.5}
                step={0.05}
                unit="x"
                locked={shapeLocked}
                onChange={onClearance}
              />
            </div>
          </div>

          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="metallic-title-plate text-[10px] font-semibold neon-cyan">
                Model #{activeIdx >= 0 ? activeIdx + 1 : 1} Stage Position &amp; Size
              </span>
              <div className="flex items-center gap-1">
                {activeCharacterId && (
                  <button
                    onClick={() => onToggleCharacterVisible(activeCharacterId, !characterTransform.visible)}
                    className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                      characterTransform.visible ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/30 bg-[#0d1016] neon-ui opacity-75'
                    }`}
                  >
                    {characterTransform.visible ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
                    <span>{characterTransform.visible ? 'Visible' : 'Hidden'}</span>
                  </button>
                )}
                <button
                  onClick={onResetCharacterTransform}
                  className="min-h-[22px] px-2 rounded bg-[#0d1016] border border-white/40 hover:border-white text-[9.5px] font-semibold neon-cyan flex items-center gap-1"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Center
                </button>
              </div>
            </div>

            <div className={`flex flex-col gap-1.5 ${shapeLocked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Stage Left / Right (X)"
                description="Metaphor: Slides your character sideways across the floor like moving a chess piece."
                value={characterTransform.posX}
                defaultValue={0}
                min={-4.0}
                max={4.0}
                step={0.05}
                unit="m"
                locked={shapeLocked}
                onChange={onStageX}
              />
              <SliderRow
                label="Floor Height (Y)"
                description="Metaphor: Lifts the model onto a raised stage platform or drops closer to the floor."
                value={characterTransform.posY}
                defaultValue={0}
                min={-0.6}
                max={2.0}
                step={0.05}
                unit="m"
                locked={shapeLocked}
                onChange={onStageY}
              />
              <SliderRow
                label="Depth Forward / Back (Z)"
                description="Metaphor: Walks your dancer closer to the front camera or farther toward the back wall."
                value={characterTransform.posZ}
                defaultValue={0}
                min={-4.0}
                max={4.0}
                step={0.05}
                unit="m"
                locked={shapeLocked}
                onChange={onStageZ}
              />
              <SliderRow
                label="Facing Angle"
                description="Metaphor: Spins your character around like standing on a showroom turntable."
                value={Math.round((characterTransform.rotationY * 180) / Math.PI)}
                defaultValue={0}
                min={-180}
                max={180}
                step={5}
                unit="°"
                locked={shapeLocked}
                onChange={onTurnDeg}
              />
              <SliderRow
                label="Character Scale"
                description="Metaphor: Zooms overall character height like holding a miniature figure vs giant statue."
                value={characterTransform.scale}
                defaultValue={1.0}
                min={0.4}
                max={2.2}
                step={0.05}
                unit="x"
                locked={shapeLocked}
                onChange={onStageScale}
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. PARTS & OUTFIT + GAZE */}
      {subTab === 'parts' && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 bg-[#090b0f]/80 p-1.5 rounded-lg border border-white/25 overflow-x-auto studio-hscroll">
            <button
              onClick={() => onTogglePartKeyword('skirt', !hasVisibleSkirt)}
              disabled={skirtParts.length === 0}
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                skirtParts.length === 0
                  ? 'border-white/15 bg-[#0d1016] opacity-45 cursor-not-allowed neon-ui'
                  : hasVisibleSkirt
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/30 bg-[#0d1016] neon-ui'
              }`}
            >
              {hasVisibleSkirt ? <Minus className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              <span>Skirt</span>
            </button>

            <button
              onClick={() => onTogglePartKeyword('shirt', !hasVisibleShirt)}
              disabled={shirtParts.length === 0}
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                shirtParts.length === 0
                  ? 'border-white/15 bg-[#0d1016] opacity-45 cursor-not-allowed neon-ui'
                  : hasVisibleShirt
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/30 bg-[#0d1016] neon-ui'
              }`}
            >
              {hasVisibleShirt ? <Minus className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              <span>Shirt</span>
            </button>

            <button
              onClick={onRestoreAllParts}
              className="shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white text-[10px] font-semibold neon-cyan flex items-center gap-1"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Show All</span>
            </button>

            <button
              onClick={onToggleEyeTracking}
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                eyeTracking ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
              }`}
            >
              <Eye className="w-2.5 h-2.5" />
              <span>Look {eyeTracking ? 'ON' : 'OFF'}</span>
            </button>

            <button
              onClick={onToggleAutoBlink}
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                autoBlink ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
              }`}
            >
              <Sparkles className="w-2.5 h-2.5" />
              <span>Blink {autoBlink ? 'ON' : 'OFF'}</span>
            </button>

            <button
              onClick={onToggleLipSync}
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                lipSync ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
              }`}
            >
              <span>LipSync</span>
            </button>
          </div>

          <div className="flex flex-col gap-1">
            {parts.length === 0 ? (
              <div className="text-[11px] neon-ui py-1.5">No editable parts on model.</div>
            ) : (
              parts.map((part) => (
                <button
                  key={part.id}
                  onClick={() => onTogglePart(part.id, !part.visible)}
                  className={`w-full min-h-[28px] px-2.5 py-1 rounded border flex items-center justify-between gap-2 text-left transition-colors ${
                    part.visible
                      ? 'border-white/35 bg-[#090b0f]/80 neon-ui'
                      : 'border-white/15 bg-[#090b0f]/50 opacity-55 line-through neon-ui'
                  }`}
                >
                  <span className="text-[10.5px] font-medium truncate min-w-0 flex-1">{part.name}</span>
                  <span className={`text-[10px] font-semibold shrink-0 ${part.visible ? 'neon-cyan' : 'neon-ui'}`}>
                    {part.visible ? 'Hide' : 'Show'}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. CAMERA */}
      {subTab === 'camera' && (
        <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-2">
          <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
            <button
              onClick={() => onCameraModeChange('free360')}
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                cameraMode === 'free360'
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui'
              }`}
            >
              360° Free
            </button>
            <button
              onClick={() => onCameraModeChange('walk')}
              title="Walk around stage at eye height (WASD / Joystick + Drag to look)"
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                cameraMode === 'walk'
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui'
              }`}
            >
              Walk (W)
            </button>
            {hasVMDCamera && (
              <button
                onClick={() => onCameraModeChange('vmd')}
                className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                  cameraMode === 'vmd'
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                VMD Cam
              </button>
            )}
            <button
              onClick={onCycleAutoCenterMode}
              title="Keep model(s) always at screen center even without Camera Motion Maker"
              className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                autoCenterMode !== 'off'
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              <Crosshair className="w-2.5 h-2.5" />
              <span>
                {autoCenterMode === 'active'
                  ? 'Center: Model'
                  : autoCenterMode === 'all'
                  ? 'Center: Cast'
                  : 'Center: OFF'}
              </span>
            </button>
            {cameraMode === 'free360' && (
              <button
                onClick={onToggleCamCreatorEnabled}
                className={`shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                  camCreatorEnabled
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                <Film className="w-2.5 h-2.5" />
                <span>Cam Maker {camCreatorEnabled ? 'ON' : 'OFF'}</span>
              </button>
            )}
          </div>

          {cameraMode !== 'free360' && (
            <div className="text-[10px] neon-cyan border border-white/35 bg-[#0d1016] rounded px-2 py-1.5 flex items-center justify-between gap-2">
              <span className="truncate">
                {activeCameraVMD
                  ? `Cam Track: ${translateMMDName(activeCameraVMD.name, 'Motion')} (${activeCameraVMD.cameraFrames.length} kf)`
                  : 'Playing VMD Camera Track'}
              </span>
              <button
                onClick={() => onCameraModeChange('free360')}
                className="shrink-0 px-2 py-0.5 rounded border border-white bg-zinc-800/90 neon-cyan text-[9.5px] font-semibold"
              >
                Switch Free View
              </button>
            </div>
          )}

          {/* Direct Camera Motion (.vmd / .zip) Import & PC MMD Orientation Auto-Adapt (14 properties) */}
          <div className="p-2 rounded-lg border border-white/25 bg-[#0d1016] space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <div className="metallic-title-plate text-[10px] font-semibold neon-cyan truncate">
                <Camera className="w-3 h-3 shrink-0" />
                <span>PC MMD Camera & Orientation</span>
              </div>
              <span className="px-1.5 py-0.5 rounded border border-white/35 bg-[#090b0f] text-[9px] font-mono-tabular neon-cyan shrink-0">
                {deviceOrientation === 'portrait' ? 'Portrait' : 'Landscape'} · {viewportAspect.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <label className="flex-1 min-w-0 min-h-[28px] px-2 rounded-lg bg-[#090b0f] border border-white/45 hover:border-white flex items-center justify-between gap-1.5 cursor-pointer text-[10.5px] font-semibold neon-cyan transition-colors">
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <Camera className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {activeCameraVMD
                      ? `Cam: ${translateMMDName(activeCameraVMD.name, 'Motion')}`
                      : 'Import Camera Motion (.vmd / .zip)'}
                  </span>
                </span>
                <span className="text-[9.5px] shrink-0">Browse</span>
                <input
                  type="file"
                  multiple
                  accept=".vmd,.zip"
                  onChange={(e) => {
                    if (e.target.files?.length) onUploadCameraVMD(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
              {activeCameraVMD && (
                <button
                  onClick={onClearCameraVMD}
                  className="min-h-[28px] px-2 rounded-lg bg-[#090b0f] border border-white/45 hover:border-white text-[9.5px] font-semibold neon-pink shrink-0"
                >
                  Clear Cam
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-1 pt-0.5">
              <div className="flex items-center gap-1">
                {(['auto', 'portrait', 'landscape'] as VmdCameraOrientationMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onVmdCameraAdaptChange({ ...vmdCameraAdapt, orientationMode: mode })}
                    className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border capitalize transition-colors ${
                      vmdCameraAdapt.orientationMode === mode
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#090b0f] neon-ui'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={onTogglePoseLock}
                  title={poseLocked ? 'Unlock camera adaptation sliders' : 'Lock sliders during phone scroll'}
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border flex items-center gap-0.5 ${
                    poseLocked
                      ? 'border-white/30 bg-[#090b0f] neon-ui'
                      : 'border-white/70 bg-zinc-800/80 neon-cyan'
                  }`}
                >
                  {poseLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  <span>{poseLocked ? 'Safe' : 'Edit'}</span>
                </button>
                <button
                  onClick={onResetVmdCameraAdapt}
                  title="Reset all 29 PC MMD camera, portrait, stair & occlusion properties"
                  className="min-h-[22px] px-1.5 rounded bg-[#090b0f] border border-white/35 hover:border-white neon-cyan text-[9px] font-semibold flex items-center gap-0.5"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset (29)</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 pt-1 border-t border-white/15">
              <SliderRow
                label="Keep Dancer In Frame"
                description="Off-screen guard steers camera cleanly without killing Z-roll when dancer moves near screen edges."
                value={vmdCameraAdapt.keepInFrameStrength}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.keepInFrameStrength}
                min={0}
                max={1}
                step={0.02}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, keepInFrameStrength: v })}
              />
              <SliderRow
                label="Hor+ Framing Blend"
                description="Preserves PC MMD 16:9 horizontal view in narrow Portrait screens instead of cropping left/right."
                value={vmdCameraAdapt.horPlusBlend}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.horPlusBlend}
                min={0}
                max={1}
                step={0.02}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, horPlusBlend: v })}
              />
              <SliderRow
                label="Portrait Distance Scale"
                description="Pulls VMD camera back on Portrait phones so choreography stays cleanly visible."
                value={vmdCameraAdapt.portraitDistanceScale}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.portraitDistanceScale}
                min={0.75}
                max={2.2}
                step={0.02}
                unit="x"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, portraitDistanceScale: v })}
              />
              <SliderRow
                label="Landscape Distance Scale"
                description="Distance multiplier when viewing in Landscape / desktop orientation."
                value={vmdCameraAdapt.landscapeDistanceScale}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.landscapeDistanceScale}
                min={0.7}
                max={1.8}
                step={0.02}
                unit="x"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, landscapeDistanceScale: v })}
              />
              <SliderRow
                label="Safe Frame Width"
                description="Horizontal screen zone before off-screen guard gently recenters the dancer."
                value={vmdCameraAdapt.safeFrameMarginX}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.safeFrameMarginX}
                min={0.3}
                max={0.95}
                step={0.02}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, safeFrameMarginX: v })}
              />
              <SliderRow
                label="Safe Frame Height"
                description="Vertical screen zone before off-screen guard adjusts height framing."
                value={vmdCameraAdapt.safeFrameMarginY}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.safeFrameMarginY}
                min={0.3}
                max={0.95}
                step={0.02}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, safeFrameMarginY: v })}
              />
              <SliderRow
                label="Model Travel Follow"
                description="Follows active character root displacement across wide stage choreographies."
                value={vmdCameraAdapt.modelTrackFollow}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.modelTrackFollow}
                min={0}
                max={1}
                step={0.02}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, modelTrackFollow: v })}
              />
              <SliderRow
                label="Guard Smoothness"
                description="Response speed of off-screen recovery while snapping cleanly across hard VMD cuts."
                value={vmdCameraAdapt.guardSmoothness}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.guardSmoothness}
                min={1}
                max={20}
                step={0.5}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, guardSmoothness: v })}
              />
              <SliderRow
                label="Reference Aspect"
                description="Authoring aspect baseline of PC MMD VMD cameras (1.78 = 16:9 widescreen)."
                value={vmdCameraAdapt.referenceAspect}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.referenceAspect}
                min={1.33}
                max={2.39}
                step={0.01}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, referenceAspect: v })}
              />
              <SliderRow
                label="Max Adapted FOV"
                description="Upper vertical lens ceiling during Hor+ portrait widening to avoid fisheye distortion."
                value={vmdCameraAdapt.maxAdaptedFov}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.maxAdaptedFov}
                min={45}
                max={95}
                step={1}
                unit="°"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, maxAdaptedFov: v })}
              />
              <SliderRow
                label="Camera Roll Weight"
                description="Controls VMD Z-axis Dutch-angle tilt intensity (1.00 = exact PC MMD)."
                value={vmdCameraAdapt.vmdRollWeight}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.vmdRollWeight}
                min={0}
                max={1.5}
                step={0.05}
                unit="x"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, vmdRollWeight: v })}
              />
              <SliderRow
                label="Target Height Trim"
                description="Raises or lowers VMD camera aim height for taller or shorter PMX models."
                value={vmdCameraAdapt.vmdHeightOffset}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.vmdHeightOffset}
                min={-1.0}
                max={1.0}
                step={0.02}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, vmdHeightOffset: v })}
              />
              <SliderRow
                label="Signed Distance Bias"
                description="Adds extra forward/back clearance while preserving PC MMD signed distance side."
                value={vmdCameraAdapt.vmdDistanceBias}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.vmdDistanceBias}
                min={-2.0}
                max={3.0}
                step={0.05}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, vmdDistanceBias: v })}
              />
              <SliderRow
                label="Stage Floor Clearance"
                description="Prevents VMD camera motion from dipping underneath the stage floor (0.00 = off)."
                value={vmdCameraAdapt.floorClearance ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.floorClearance}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.floorClearance}
                min={0.0}
                max={0.5}
                step={0.01}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, floorClearance: v })}
              />
              <SliderRow
                label="Portrait Pullback / FOV Split"
                description="Balances vertical phone framing via clean distance pullback instead of wide fisheye FOV (0 = pure FOV, 1 = pullback)."
                value={vmdCameraAdapt.portraitFovRatioBalance ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.portraitFovRatioBalance}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.portraitFovRatioBalance}
                min={0}
                max={1}
                step={0.05}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, portraitFovRatioBalance: v })}
              />

              {/* Custom Stage Bounds & Wall/Ceiling Containment Switches (Props #17, #22, #24, #25) */}
              <div className="grid grid-cols-2 gap-1 pt-1">
                <button
                  onClick={() =>
                    onVmdCameraAdaptChange({
                      ...vmdCameraAdapt,
                      stageBoundsAdaptEnabled: !(vmdCameraAdapt.stageBoundsAdaptEnabled ?? true),
                    })
                  }
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border ${
                    vmdCameraAdapt.stageBoundsAdaptEnabled !== false
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#090b0f] neon-ui opacity-65'
                  }`}
                >
                  Stage Zoom Adapt: {vmdCameraAdapt.stageBoundsAdaptEnabled !== false ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() =>
                    onVmdCameraAdaptChange({
                      ...vmdCameraAdapt,
                      clampCameraInsideWalls: !(vmdCameraAdapt.clampCameraInsideWalls ?? true),
                    })
                  }
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border ${
                    vmdCameraAdapt.clampCameraInsideWalls !== false
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#090b0f] neon-ui opacity-65'
                  }`}
                >
                  Wall Clamp: {vmdCameraAdapt.clampCameraInsideWalls !== false ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() =>
                    onVmdCameraAdaptChange({
                      ...vmdCameraAdapt,
                      clampCeilingHeight: !(vmdCameraAdapt.clampCeilingHeight ?? true),
                    })
                  }
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border ${
                    vmdCameraAdapt.clampCeilingHeight !== false
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#090b0f] neon-ui opacity-65'
                  }`}
                >
                  Ceiling Clamp: {vmdCameraAdapt.clampCeilingHeight !== false ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() =>
                    onVmdCameraAdaptChange({
                      ...vmdCameraAdapt,
                      freeCamStageClamp: !(vmdCameraAdapt.freeCamStageClamp ?? true),
                    })
                  }
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border ${
                    vmdCameraAdapt.freeCamStageClamp !== false
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#090b0f] neon-ui opacity-65'
                  }`}
                >
                  Free360 Clamp: {vmdCameraAdapt.freeCamStageClamp !== false ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() =>
                    onVmdCameraAdaptChange({
                      ...vmdCameraAdapt,
                      stairElevationFollow: !(vmdCameraAdapt.stairElevationFollow ?? true),
                    })
                  }
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border ${
                    vmdCameraAdapt.stairElevationFollow !== false
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#090b0f] neon-ui opacity-65'
                  }`}
                >
                  Follow Stairs Y: {vmdCameraAdapt.stairElevationFollow !== false ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() =>
                    onVmdCameraAdaptChange({
                      ...vmdCameraAdapt,
                      avoidStageOcclusion: !(vmdCameraAdapt.avoidStageOcclusion ?? true),
                    })
                  }
                  className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border ${
                    vmdCameraAdapt.avoidStageOcclusion !== false
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#090b0f] neon-ui opacity-65'
                  }`}
                >
                  Avoid Occlusion: {vmdCameraAdapt.avoidStageOcclusion !== false ? 'ON' : 'OFF'}
                </button>
              </div>

              <SliderRow
                label="Small Stage Zoom Compress"
                description="Compresses wide VMD zoom-out peaks automatically when inside compact custom rooms or bedrooms."
                value={vmdCameraAdapt.smallStageZoomCompress ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.smallStageZoomCompress}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.smallStageZoomCompress}
                min={0}
                max={1}
                step={0.05}
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, smallStageZoomCompress: v })}
              />
              <SliderRow
                label="Stage Zoom Ref Radius"
                description="Reference open-stage radius (meters); stages smaller than this compress camera zoom proportionally."
                value={vmdCameraAdapt.stageZoomRefRadius ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.stageZoomRefRadius}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.stageZoomRefRadius}
                min={3}
                max={20}
                step={0.5}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, stageZoomRefRadius: v })}
              />
              <SliderRow
                label="Min Stage Camera Dist"
                description="Closest allowed VMD zoom distance inside custom imported stages."
                value={vmdCameraAdapt.minStageCamDist ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.minStageCamDist}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.minStageCamDist}
                min={0.25}
                max={2.5}
                step={0.05}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, minStageCamDist: v })}
              />
              <SliderRow
                label="Max Stage Camera Dist"
                description="Farthest camera distance cap inside custom imported stages."
                value={vmdCameraAdapt.maxStageCamDist ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.maxStageCamDist}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.maxStageCamDist}
                min={2}
                max={40}
                step={0.5}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, maxStageCamDist: v })}
              />
              <SliderRow
                label="Stage Wall Cushion"
                description="Inner padding kept between camera lens and custom stage walls or ceiling."
                value={vmdCameraAdapt.stageWallPadding ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.stageWallPadding}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.stageWallPadding}
                min={0.05}
                max={1.5}
                step={0.05}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, stageWallPadding: v })}
              />
              <SliderRow
                label="Occlusion Pull Margin"
                description="Safety distance in front of blocking stage walls, pillars or staircases."
                value={vmdCameraAdapt.occlusionPullInMargin ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.occlusionPullInMargin}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.occlusionPullInMargin}
                min={0.08}
                max={0.9}
                step={0.02}
                unit="m"
                locked={poseLocked || vmdCameraAdapt.avoidStageOcclusion === false}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, occlusionPullInMargin: v })}
              />
              <SliderRow
                label="Occlusion Smoothness"
                description="Response speed when pulling the camera in front of stage obstacles."
                value={vmdCameraAdapt.occlusionSmoothness ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG.occlusionSmoothness}
                defaultValue={DEFAULT_VMD_CAMERA_ADAPT_CONFIG.occlusionSmoothness}
                min={2}
                max={30}
                step={1}
                locked={poseLocked || vmdCameraAdapt.avoidStageOcclusion === false}
                onChange={(v) => onVmdCameraAdaptChange({ ...vmdCameraAdapt, occlusionSmoothness: v })}
              />
            </div>
          </div>

          {cameraMode === 'free360' && !camCreatorEnabled && (
            <div className="space-y-2">
              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                <button
                  onClick={onToggleAutoOrbit360}
                  className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                    autoOrbit360 ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                  }`}
                >
                  Auto 360°
                </button>
                <button
                  onClick={onToggleFollowActiveChar}
                  className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                    followActiveChar ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                  }`}
                >
                  Follow
                </button>
                <button
                  onClick={onFocusFace}
                  className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[9.5px] font-semibold flex items-center gap-1"
                >
                  <Focus className="w-2.5 h-2.5" /> Face
                </button>
                <button
                  onClick={onResetCamera}
                  className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[9.5px] font-semibold"
                >
                  Reset
                </button>
                <button
                  onClick={() => setEditingPresetOpen((v) => !v)}
                  className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                    editingPresetOpen ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                  }`}
                >
                  <Pencil className="w-2.5 h-2.5" /> Edit Preset
                </button>
                <button
                  onClick={onToggleFreeViewHud}
                  title="Turn the bottom Free View polygon & bones HUD ON or OFF"
                  className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 transition-colors ${
                    showFreeViewHud ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-65'
                  }`}
                >
                  {showFreeViewHud ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
                  <span>Poly HUD {showFreeViewHud ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {CAMERA_PRESET_ORDER.map((presetId) => {
                  const p = cameraPresets[presetId];
                  const isSel = selectedPresetId === presetId;
                  return (
                    <button
                      key={presetId}
                      onClick={() => {
                        setSelectedPresetId(presetId);
                        onSelectCameraPreset(presetId);
                      }}
                      className={`min-h-[26px] px-2 rounded border text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                        isSel
                          ? 'border-white bg-zinc-800/90 neon-cyan'
                          : 'border-white/25 bg-[#0d1016] hover:border-white/60 neon-ui'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {editingPresetOpen && cameraPresets[selectedPresetId] && (
                <div className="p-2 rounded-lg border border-white/45 bg-[#0d1016] space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="metallic-title-plate text-[10px] font-semibold neon-cyan">
                      Edit: {cameraPresets[selectedPresetId].label}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onCaptureCurrentAsPreset(selectedPresetId)}
                        className="min-h-[22px] px-2 rounded bg-zinc-800/90 border border-white/60 hover:border-white neon-cyan text-[9.5px] font-semibold flex items-center gap-1"
                        title="Save current 3D view into this preset"
                      >
                        <Camera className="w-2.5 h-2.5" /> Use Cam
                      </button>
                      <button
                        onClick={() => onResetCameraPreset(selectedPresetId)}
                        className="min-h-[22px] px-1.5 rounded bg-[#090b0f] border border-white/35 hover:border-white neon-cyan text-[9.5px] font-semibold"
                        title="Reset this preset to default"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <SliderRow
                      label="Yaw Angle"
                      description="Spins camera left/right around the model like walking around a statue."
                      value={cameraPresets[selectedPresetId].yawDeg}
                      defaultValue={DEFAULT_CAMERA_PRESETS[selectedPresetId].yawDeg}
                      min={-180}
                      max={180}
                      step={2}
                      unit="°"
                      onChange={(v) =>
                        onUpdateCameraPreset(selectedPresetId, {
                          ...cameraPresets[selectedPresetId],
                          yawDeg: v,
                        })
                      }
                    />
                    <SliderRow
                      label="Pitch Tilt"
                      description="Tilts camera up or down like nodding a phone camera."
                      value={cameraPresets[selectedPresetId].pitchDeg}
                      defaultValue={DEFAULT_CAMERA_PRESETS[selectedPresetId].pitchDeg}
                      min={-88}
                      max={88}
                      step={2}
                      unit="°"
                      onChange={(v) =>
                        onUpdateCameraPreset(selectedPresetId, {
                          ...cameraPresets[selectedPresetId],
                          pitchDeg: v,
                        })
                      }
                    />
                    <SliderRow
                      label="Distance"
                      description="Moves camera closer or farther like stepping forward or back."
                      value={cameraPresets[selectedPresetId].distance}
                      defaultValue={DEFAULT_CAMERA_PRESETS[selectedPresetId].distance}
                      min={0.35}
                      max={6.0}
                      step={0.05}
                      unit="m"
                      onChange={(v) =>
                        onUpdateCameraPreset(selectedPresetId, {
                          ...cameraPresets[selectedPresetId],
                          distance: v,
                        })
                      }
                    />
                    <SliderRow
                      label="Height Y"
                      description="Aims camera higher or lower on the body like aiming from waist vs eyes."
                      value={cameraPresets[selectedPresetId].targetYFrac}
                      defaultValue={DEFAULT_CAMERA_PRESETS[selectedPresetId].targetYFrac}
                      min={-0.1}
                      max={1.2}
                      step={0.02}
                      onChange={(v) =>
                        onUpdateCameraPreset(selectedPresetId, {
                          ...cameraPresets[selectedPresetId],
                          targetYFrac: v,
                        })
                      }
                    />
                    <SliderRow
                      label="Side X"
                      description="Slides the aim target left or right like panning along a shelf."
                      value={cameraPresets[selectedPresetId].targetOffsetX}
                      defaultValue={DEFAULT_CAMERA_PRESETS[selectedPresetId].targetOffsetX}
                      min={-1.0}
                      max={1.0}
                      step={0.05}
                      unit="m"
                      onChange={(v) =>
                        onUpdateCameraPreset(selectedPresetId, {
                          ...cameraPresets[selectedPresetId],
                          targetOffsetX: v,
                        })
                      }
                    />
                    <SliderRow
                      label="Preset FOV"
                      description="Lens zoom angle: lower zooms in like binoculars, higher widens like a fisheye."
                      value={cameraPresets[selectedPresetId].fov}
                      defaultValue={DEFAULT_CAMERA_PRESETS[selectedPresetId].fov}
                      min={16}
                      max={85}
                      step={1}
                      unit="°"
                      onChange={(v) =>
                        onUpdateCameraPreset(selectedPresetId, {
                          ...cameraPresets[selectedPresetId],
                          fov: v,
                        })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="pt-1 border-t border-white/15">
                <SliderRow
                  label="Lens FOV"
                  description="Wide vs zoomed lens, like pinching from telephoto portrait to action-cam wide."
                  value={cameraFov}
                  defaultValue={40}
                  min={16}
                  max={85}
                  step={1}
                  unit="°"
                  onChange={onCameraFovChange}
                />
              </div>
            </div>
          )}

          {cameraMode === 'free360' && camCreatorEnabled && (
            <div className="space-y-2 border-t border-white/20 pt-2">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onCamCreatorModeChange('simple')}
                    className={`min-h-[24px] px-2.5 rounded text-[10px] font-semibold border transition-colors ${
                      camCreatorMode === 'simple'
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui'
                    }`}
                  >
                    Simple
                  </button>
                  <button
                    onClick={() => onCamCreatorModeChange('advanced')}
                    className={`min-h-[24px] px-2.5 rounded text-[10px] font-semibold border transition-colors ${
                      camCreatorMode === 'advanced'
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui'
                    }`}
                  >
                    Advanced
                  </button>
                </div>

                <button
                  onClick={onToggleCamCreatorPlaying}
                  className={`min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                    camCreatorPlaying
                      ? 'border-white bg-zinc-800/90 neon-cyan'
                      : 'border-white/40 bg-[#0d1016] neon-ui'
                  }`}
                >
                  {camCreatorPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                  <span>{camCreatorPlaying ? 'Playing Cam' : 'Preview'}</span>
                </button>
              </div>

              {camCreatorMode === 'simple' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1">
                    {SIMPLE_RECIPES.map(([rId, label]) => (
                      <button
                        key={rId}
                        onClick={() => onApplySimpleCamRecipe(rId, simpleZoom, simpleCycles, simpleCurve)}
                        className="min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white text-[10px] font-semibold neon-cyan whitespace-nowrap"
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[9.5px] neon-cyan">
                      <span>Tap Presets to Build Sequence ({simpleChain.length})</span>
                      {simpleChain.length > 0 && (
                        <button
                          onClick={() => setSimpleChain([])}
                          className="underline neon-cyan bg-transparent text-[9.5px]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {CAMERA_PRESET_ORDER.map((presetId) => (
                        <button
                          key={presetId}
                          onClick={() => {
                            const nextChain = [...simpleChain, presetId];
                            setSimpleChain(nextChain);
                            onApplySimpleCamChain(nextChain, simpleZoom, simpleCycles, simpleCurve);
                          }}
                          className="min-h-[24px] px-1.5 rounded bg-[#0d1016] border border-white/25 hover:border-white text-[9.5px] font-semibold neon-ui"
                        >
                          + {cameraPresets[presetId].label}
                        </button>
                      ))}
                    </div>
                    {simpleChain.length > 0 && (
                      <div className="flex items-center gap-1 overflow-x-auto studio-hscroll pt-0.5">
                        {simpleChain.map((pid, idx) => (
                          <button
                            key={`${pid}-${idx}`}
                            onClick={() => {
                              const nextChain = simpleChain.filter((_, i) => i !== idx);
                              setSimpleChain(nextChain);
                              if (nextChain.length > 0) {
                                onApplySimpleCamChain(nextChain, simpleZoom, simpleCycles, simpleCurve);
                              } else {
                                onClearCamKeyframes();
                              }
                            }}
                            className="shrink-0 whitespace-nowrap px-1.5 py-0.5 rounded border border-white/50 bg-zinc-800/90 neon-cyan text-[9px] font-semibold flex items-center gap-0.5"
                            title="Remove step"
                          >
                            <span>
                              {idx + 1}.{cameraPresets[pid].label}
                            </span>
                            <X className="w-2.5 h-2.5" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                    <span className="text-[9.5px] neon-ui shrink-0">Curve:</span>
                    {CURVE_OPTIONS.map(([cid, label]) => (
                      <button
                        key={cid}
                        onClick={() => {
                          setSimpleCurve(cid);
                          if (simpleChain.length > 0) {
                            onApplySimpleCamChain(simpleChain, simpleZoom, simpleCycles, cid);
                          }
                        }}
                        className={`shrink-0 whitespace-nowrap min-h-[20px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                          simpleCurve === cid ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <SliderRow
                      label="Zoom Scale"
                      description="Pulls the whole camera path closer or farther, like zooming a drone shot."
                      value={simpleZoom}
                      defaultValue={1.0}
                      min={0.6}
                      max={1.8}
                      step={0.05}
                      unit="x"
                      onChange={(v) => {
                        setSimpleZoom(v);
                        if (simpleChain.length > 0) {
                          onApplySimpleCamChain(simpleChain, v, simpleCycles, simpleCurve);
                        }
                      }}
                    />
                    <SliderRow
                      label="Speed Cycles"
                      description="Repeats the camera path faster, like playing a song riff at double tempo."
                      value={simpleCycles}
                      defaultValue={1.0}
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      unit="x"
                      onChange={(v) => {
                        setSimpleCycles(v);
                        if (simpleChain.length > 0) {
                          onApplySimpleCamChain(simpleChain, simpleZoom, v, simpleCurve);
                        }
                      }}
                    />
                  </div>
                </div>
              )}

              {camCreatorMode === 'advanced' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                    <button
                      onClick={() => onAddCamKeyframeAtNow()}
                      className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-zinc-800/90 border border-white/60 hover:border-white neon-cyan text-[9.5px] font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-2.5 h-2.5" /> Key @ Now
                    </button>
                    {selectedKfId && (
                      <>
                        <button
                          onClick={() => onUpdateCamKeyframeFromNow(selectedKfId)}
                          className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/50 hover:border-white neon-cyan text-[9.5px] font-semibold"
                        >
                          Update View
                        </button>
                        <button
                          onClick={() => onDuplicateCamKeyframe(selectedKfId)}
                          className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/50 hover:border-white neon-cyan text-[9.5px] font-semibold"
                        >
                          Dup +1s
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => {
                        setSelectedKfId('');
                        onClearCamKeyframes();
                      }}
                      className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/40 hover:border-white neon-ui text-[9.5px] font-semibold"
                    >
                      Clear All
                    </button>
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                    <span className="text-[9.5px] neon-cyan shrink-0">+Preset:</span>
                    {CAMERA_PRESET_ORDER.map((presetId) => (
                      <button
                        key={presetId}
                        onClick={() => onAddCamKeyframeAtNow(presetId)}
                        className="shrink-0 whitespace-nowrap min-h-[20px] px-1.5 rounded bg-[#0d1016] border border-white/25 hover:border-white text-[9.5px] font-semibold neon-ui"
                      >
                        {cameraPresets[presetId].label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col gap-1 max-h-28 overflow-y-auto studio-scroll">
                    {camKeyframes.length === 0 ? (
                      <div className="text-[10px] neon-ui opacity-75 py-1">
                        No keyframes yet — move camera &amp; tap &quot;+ Key @ Now&quot; or a &quot;+Preset&quot; above.
                      </div>
                    ) : (
                      camKeyframes.map((kf) => {
                        const isSel = kf.id === selectedKfId;
                        return (
                          <div
                            key={kf.id}
                            className={`flex items-center justify-between gap-1.5 rounded border px-2 py-1 ${
                              isSel ? 'border-white bg-zinc-800/85' : 'border-white/20 bg-[#0d1016]'
                            }`}
                          >
                            <button
                              onClick={() => {
                                setSelectedKfId(kf.id);
                                onPreviewCamKeyframe(kf);
                              }}
                              className={`text-[10px] font-mono-tabular truncate text-left flex-1 min-w-0 bg-transparent ${
                                isSel ? 'neon-cyan' : 'neon-ui'
                              }`}
                            >
                              F{kf.frame} · {kf.presetTag ? cameraPresets[kf.presetTag].label : 'Custom'} ({kf.yawDeg}° / {kf.distance}m)
                            </button>
                            <button
                              onClick={() => {
                                if (selectedKfId === kf.id) setSelectedKfId('');
                                onDeleteCamKeyframe(kf.id);
                              }}
                              aria-label="Delete keyframe"
                              className="p-0.5 neon-ui opacity-80 hover:opacity-100 shrink-0 bg-transparent"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {(() => {
                    const selKf = camKeyframes.find((k) => k.id === selectedKfId);
                    if (!selKf) return null;
                    return (
                      <div className="p-2 rounded-lg border border-white/45 bg-[#0d1016] space-y-1.5">
                        <div className="flex items-center justify-between gap-1 overflow-x-auto studio-hscroll">
                          <span className="metallic-title-plate text-[10px] font-semibold neon-cyan shrink-0">
                            F{selKf.frame} Edit
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {CURVE_OPTIONS.map(([cid, label]) => (
                              <button
                                key={cid}
                                onClick={() => onUpdateCamKeyframeFields(selKf.id, { curve: cid })}
                                className={`min-h-[20px] px-1.5 rounded text-[9px] font-semibold border transition-colors ${
                                  selKf.curve === cid ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/20 bg-[#090b0f] neon-ui'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <SliderRow
                            label="Frame"
                            description="Where this camera pose lands in the timeline (30 frames = 1 second)."
                            value={selKf.frame}
                            defaultValue={0}
                            min={0}
                            max={600}
                            step={1}
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { frame: Math.round(v) })}
                          />
                          <SliderRow
                            label="Yaw"
                            description="Left/right turntable orbit angle around the stage."
                            value={selKf.yawDeg}
                            defaultValue={0}
                            min={-180}
                            max={180}
                            step={2}
                            unit="°"
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { yawDeg: v })}
                          />
                          <SliderRow
                            label="Pitch"
                            description="Up/down camera height tilt like a crane arm."
                            value={selKf.pitchDeg}
                            defaultValue={8}
                            min={-88}
                            max={88}
                            step={2}
                            unit="°"
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { pitchDeg: v })}
                          />
                          <SliderRow
                            label="Roll"
                            description="Tilts the horizon sideways for dynamic action shots."
                            value={selKf.rollDeg}
                            defaultValue={0}
                            min={-45}
                            max={45}
                            step={1}
                            unit="°"
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { rollDeg: v })}
                          />
                          <SliderRow
                            label="Distance"
                            description="Camera distance from subject in meters."
                            value={selKf.distance}
                            defaultValue={2.6}
                            min={0.35}
                            max={6.0}
                            step={0.05}
                            unit="m"
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { distance: v })}
                          />
                          <SliderRow
                            label="Height Y"
                            description="Vertical aim point on the character."
                            value={selKf.targetYFrac}
                            defaultValue={0.55}
                            min={-0.1}
                            max={1.2}
                            step={0.02}
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { targetYFrac: v })}
                          />
                          <SliderRow
                            label="Side X"
                            description="Horizontal left/right framing shift."
                            value={selKf.targetOffsetX}
                            defaultValue={0}
                            min={-1.0}
                            max={1.0}
                            step={0.05}
                            unit="m"
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { targetOffsetX: v })}
                          />
                          <SliderRow
                            label="FOV"
                            description="Camera lens field of view."
                            value={selKf.fov}
                            defaultValue={40}
                            min={16}
                            max={85}
                            step={1}
                            unit="°"
                            onChange={(v) => onUpdateCamKeyframeFields(selKf.id, { fov: v })}
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. POSE & BONES */}
      {subTab === 'pose' && (
        <div className="space-y-2">
          <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
            {POSE_PRESETS.map(([id, label]) => (
              <button
                key={id}
                onClick={() => onApplyPosePreset(id)}
                className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/25 hover:border-white text-[10px] font-semibold neon-ui"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
            <button
              onClick={onMirrorPose}
              className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-1"
              title="Mirror left/right bone pose"
            >
              <FlipHorizontal className="w-2.5 h-2.5" /> Mirror L/R
            </button>
            <button
              onClick={onCopyPose}
              className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-1"
              title="Copy active character pose"
            >
              <Copy className="w-2.5 h-2.5" /> Copy
            </button>
            <button
              onClick={onPastePose}
              disabled={!hasCopiedPose}
              className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded border text-[10px] font-semibold flex items-center gap-1 transition-colors ${
                hasCopiedPose
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/15 bg-[#0d1016] neon-ui opacity-45 cursor-not-allowed'
              }`}
              title="Paste copied pose onto active character"
            >
              <Clipboard className="w-2.5 h-2.5" /> Paste
            </button>
            <button
              onClick={onResetPose}
              className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset All
            </button>
            <button
              onClick={onToggleSkeleton}
              className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                showSkeleton
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui'
              }`}
            >
              <Sliders className="w-2.5 h-2.5" /> Bones
            </button>
            <button
              onClick={onToggleAxes}
              className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                showAxes
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui'
              }`}
            >
              XYZ Axis
            </button>
            {onOpenDiagnostics && (
              <button
                onClick={onOpenDiagnostics}
                className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border bg-[#0d1016] border-white/45 hover:border-white neon-cyan"
                title="View Polygon Count, Bones & Why It Sometimes Lags"
              >
                Bones &amp; Lag Info
              </button>
            )}
          </div>

          {/* Floor Anti-Clip Grounding Panel (12 Adjustable Properties) */}
          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="metallic-title-plate text-[10px] font-bold">
                <Shield className="w-3 h-3 shrink-0" />
                <span>Floor Anti-Clip Grounding (12)</span>
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={onTogglePoseLock}
                  title={poseLocked ? 'Unlock grounding sliders' : 'Lock sliders during phone scroll'}
                  className={`min-h-[20px] px-1.5 rounded text-[9px] font-semibold border flex items-center gap-0.5 ${
                    poseLocked
                      ? 'border-white/30 bg-[#0d1016] neon-ui'
                      : 'border-white/70 bg-zinc-800/80 neon-cyan'
                  }`}
                >
                  {poseLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  <span>{poseLocked ? 'Safe' : 'Edit'}</span>
                </button>
                <button
                  onClick={onResetFloorGrounding}
                  title="Reset all 12 Floor Anti-Clip Grounding settings"
                  className="min-h-[20px] px-1.5 rounded bg-[#0d1016] border border-white/35 hover:border-white neon-cyan text-[9px] font-semibold flex items-center gap-0.5"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Reset
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() =>
                  onFloorGroundingChange({ ...floorGrounding, enabled: !floorGrounding.enabled })
                }
                className={`min-h-[22px] px-1.5 rounded text-[9.5px] font-semibold border ${
                  floorGrounding.enabled
                    ? 'border-white bg-zinc-800/85 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                }`}
              >
                Anti-Clip: {floorGrounding.enabled ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  onFloorGroundingChange({ ...floorGrounding, autoFloorY: !floorGrounding.autoFloorY })
                }
                className={`min-h-[22px] px-1.5 rounded text-[9.5px] font-semibold border ${
                  floorGrounding.autoFloorY
                    ? 'border-white bg-zinc-800/85 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                }`}
              >
                Auto Stage Floor: {floorGrounding.autoFloorY ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  onFloorGroundingChange({
                    ...floorGrounding,
                    preventHandsClip: !floorGrounding.preventHandsClip,
                  })
                }
                className={`min-h-[22px] px-1.5 rounded text-[9.5px] font-semibold border ${
                  floorGrounding.preventHandsClip
                    ? 'border-white bg-zinc-800/85 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                }`}
              >
                Protect Hands: {floorGrounding.preventHandsClip ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  onFloorGroundingChange({
                    ...floorGrounding,
                    preventHeadClip: !floorGrounding.preventHeadClip,
                  })
                }
                className={`min-h-[22px] px-1.5 rounded text-[9.5px] font-semibold border ${
                  floorGrounding.preventHeadClip
                    ? 'border-white bg-zinc-800/85 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                }`}
              >
                Protect Head: {floorGrounding.preventHeadClip ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className={`flex flex-col gap-1.5 ${poseLocked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Manual Floor Height"
                description="Target floor plane Y when Auto Stage Floor is OFF (useful for elevated stages/beds)."
                value={floorGrounding.manualFloorY}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.manualFloorY}
                min={-1.0}
                max={1.5}
                step={0.01}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, manualFloorY: v })}
              />
              <SliderRow
                label="Foot & Toe Clearance"
                description="Minimum cushion kept under ankles & toes above the floor."
                value={floorGrounding.footMargin}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.footMargin}
                min={-0.05}
                max={0.15}
                step={0.002}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, footMargin: v })}
              />
              <SliderRow
                label="Pelvis / Sit Cushion"
                description="Keeps hips & skirt on top of the floor during sitting or crouching dance moves."
                value={floorGrounding.pelvisSitMargin}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.pelvisSitMargin}
                min={0}
                max={0.25}
                step={0.005}
                unit="m"
                rose
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, pelvisSitMargin: v })}
              />
              <SliderRow
                label="Knee / Shin Cushion"
                description="Prevents kneeling dance poses from pushing knees through the floor."
                value={floorGrounding.kneeMargin}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.kneeMargin}
                min={0}
                max={0.18}
                step={0.005}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, kneeMargin: v })}
              />
              <SliderRow
                label="Hand / Wrist Cushion"
                description="Keeps palms & wrists above the floor when leaning or sitting."
                value={floorGrounding.handMargin}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.handMargin}
                min={0}
                max={0.15}
                step={0.005}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, handMargin: v })}
              />
              <SliderRow
                label="Contact Sink Deadzone"
                description="Small grace margin before upward correction activates."
                value={floorGrounding.sinkTolerance}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.sinkTolerance}
                min={0}
                max={0.06}
                step={0.002}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, sinkTolerance: v })}
              />
              <SliderRow
                label="Stand-Up Release Smooth"
                description="Controls how smoothly the dancer settles back down after rising from a sit."
                value={floorGrounding.riseSmoothness}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.riseSmoothness}
                min={4}
                max={40}
                step={1}
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, riseSmoothness: v })}
              />
              <SliderRow
                label="Max Auto Lift Cap"
                description="Maximum upward ground correction allowed per character (meters)."
                value={floorGrounding.maxAutoLift}
                defaultValue={DEFAULT_FLOOR_GROUNDING_CONFIG.maxAutoLift}
                min={0.15}
                max={1.5}
                step={0.05}
                unit="m"
                locked={poseLocked}
                onChange={(v) => onFloorGroundingChange({ ...floorGrounding, maxAutoLift: v })}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                {BONE_CATEGORIES.map(([catId, label]) => (
                  <button
                    key={catId}
                    onClick={() => setBoneCategory(catId)}
                    className={`shrink-0 whitespace-nowrap min-h-[20px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                      boneCategory === catId
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/20 bg-[#0d1016] neon-ui'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={boneQuery}
                onChange={(e) => setBoneQuery(e.target.value)}
                placeholder="Search bone (Breast, Glute, Waist, Head)..."
                className="w-full px-2 py-1 rounded bg-[#0d1016] border border-white/35 text-[11px] neon-ui placeholder-zinc-400/70 focus:outline-none focus:border-white"
              />
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto studio-scroll">
                {filteredBones.map((b) => (
                  <button
                    key={b.raw}
                    onClick={() => onSelectBone(b.raw)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                      selectedBone === b.raw
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white'
                    }`}
                  >
                    {b.en}
                  </button>
                ))}
              </div>
            </div>

            <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${poseLocked ? 'border-white/25' : 'border-white/60'} space-y-1.5`}>
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <span className="metallic-title-plate text-[10.5px] font-semibold neon-cyan truncate min-w-0">{selectedBoneLabel}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => selectedBone && onResetSingleBone(selectedBone)}
                    className="min-h-[22px] px-1.5 rounded bg-[#0d1016] border border-white/40 hover:border-white text-[9.5px] font-semibold neon-cyan shrink-0"
                    title="Reset selected bone only"
                  >
                    Zero Bone
                  </button>
                  <button
                    onClick={onTogglePoseLock}
                    className={`min-h-[22px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 shrink-0 transition-colors ${
                      poseLocked
                        ? 'border-white/35 bg-[#0d1016] neon-ui'
                        : 'border-white bg-zinc-800/90 neon-cyan'
                    }`}
                  >
                    {poseLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                    <span>{poseLocked ? 'Locked' : 'Unlocked'}</span>
                  </button>
                </div>
              </div>
              <div className={`flex flex-col gap-1.5 ${poseLocked ? 'pointer-events-none opacity-75' : ''}`}>
                <SliderRow
                  label="Pitch X"
                  description="Bends the bone forward or backward like nodding your head yes."
                  value={Math.round((boneOffset.rx * 180) / Math.PI)}
                  defaultValue={0}
                  min={-120}
                  max={120}
                  step={1}
                  unit="°"
                  locked={poseLocked}
                  onChange={onBonePitch}
                />
                <SliderRow
                  label="Yaw Y"
                  description="Twists the bone left or right like shaking your head no."
                  value={Math.round((boneOffset.ry * 180) / Math.PI)}
                  defaultValue={0}
                  min={-120}
                  max={120}
                  step={1}
                  unit="°"
                  locked={poseLocked}
                  onChange={onBoneYaw}
                />
                <SliderRow
                  label="Roll Z"
                  description="Tilts the bone sideways like cocking your head to your shoulder."
                  value={Math.round((boneOffset.rz * 180) / Math.PI)}
                  defaultValue={0}
                  min={-120}
                  max={120}
                  step={1}
                  unit="°"
                  locked={poseLocked}
                  onChange={onBoneRoll}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. FACIAL MORPHS & GAZE */}
      {subTab === 'morphs' && (
        <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${morphsLocked ? 'border-white/25' : 'border-white/60'} space-y-2`}>
          <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
            {MORPH_PRESETS.map(([id, label]) => (
              <button
                key={id}
                onClick={() => onApplyMorphPreset(id)}
                className="shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded bg-[#0d1016] border border-white/35 hover:border-white text-[9.5px] font-semibold neon-cyan"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
              <button
                onClick={onToggleEyeTracking}
                className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                  eyeTracking ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
                }`}
              >
                <Eye className="w-2.5 h-2.5" />
                <span>Look {eyeTracking ? 'ON' : 'OFF'}</span>
              </button>
              <button
                onClick={onToggleAutoBlink}
                className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
                  autoBlink ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
                }`}
              >
                <Sparkles className="w-2.5 h-2.5" />
                <span>Blink {autoBlink ? 'ON' : 'OFF'}</span>
              </button>
              <button
                onClick={onToggleLipSync}
                className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                  lipSync ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
                }`}
              >
                LipSync
              </button>
            </div>

            <button
              onClick={onToggleMorphsLock}
              className={`min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 shrink-0 transition-colors ${
                morphsLocked
                  ? 'border-white/35 bg-[#0d1016] neon-ui'
                  : 'border-white bg-zinc-800/90 neon-cyan'
              }`}
            >
              {morphsLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
              <span>{morphsLocked ? 'Locked' : 'Unlocked'}</span>
            </button>
          </div>

          {morphItems.length === 0 ? (
            <div className="text-[11px] neon-ui py-1">No facial morphs found on active model.</div>
          ) : (
            <div className={`flex flex-col gap-1.5 ${morphsLocked ? 'pointer-events-none opacity-75' : ''}`}>
              {morphItems.map((m) => (
                <MorphSliderItem
                  key={m.raw}
                  morphName={m.raw}
                  label={m.label}
                  value={morphValues[m.raw] ?? 0}
                  locked={morphsLocked}
                  onMorphChange={onMorphChange}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. STAGE CAST, FORMATIONS & MODEL SAVE / EXPORT */}
      {subTab === 'cast' && (
        <div className="flex flex-col gap-2">
          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="metallic-title-plate text-[10.5px] font-semibold neon-cyan">
                <Users className="w-3 h-3" />
                <span>Cast ({cast.length})</span>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                <button
                  onClick={() => onAddBuiltinModel('aria_idol')}
                  className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-0.5"
                >
                  <Plus className="w-2.5 h-2.5" /> Aria
                </button>
                <button
                  onClick={() => onAddBuiltinModel('luna_cyber')}
                  className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-0.5"
                >
                  <Plus className="w-2.5 h-2.5" /> Luna
                </button>
                <label className="shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded bg-zinc-800/85 border border-white/60 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer">
                  <Plus className="w-2.5 h-2.5" /> Add .PMX
                  <input
                    type="file"
                    multiple
                    accept=".pmx,.pmd,.zip,.png,.jpg,.jpeg,.webp,.bmp,.tga"
                    onChange={(e) => {
                      if (e.target.files?.length) onUploadExtraModelFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {cast.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll pt-0.5">
                <span className="text-[9.5px] neon-cyan shrink-0">Formation:</span>
                {FORMATIONS.map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => onApplyFormation(id)}
                    className="shrink-0 whitespace-nowrap min-h-[20px] px-2 rounded bg-[#0d1016] border border-white/30 hover:border-white text-[9.5px] font-semibold neon-cyan"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {cast.length > 0 && (
              <div className="flex flex-col gap-1">
                {cast.map((c, idx) => {
                  const active = c.id === activeCharacterId;
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-1.5 rounded border px-2 py-1 ${
                        active ? 'border-white bg-zinc-800/85' : 'border-white/20 bg-[#0d1016]'
                      }`}
                    >
                      <button
                        onClick={() => onSelectCharacter(c.id)}
                        className={`text-[10.5px] font-medium truncate text-left flex-1 min-w-0 bg-transparent ${
                          active ? 'neon-cyan' : 'neon-ui'
                        } ${c.visible ? '' : 'opacity-50 line-through'}`}
                      >
                        #{idx + 1} {c.name}
                      </button>
                      <button
                        onClick={() => onToggleCharacterVisible(c.id, !c.visible)}
                        aria-label={c.visible ? `Hide ${c.name}` : `Show ${c.name}`}
                        title={c.visible ? 'Hide character' : 'Show character'}
                        className="p-0.5 neon-cyan shrink-0 bg-transparent"
                      >
                        {c.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-60" />}
                      </button>
                      <button
                        onClick={() => onCloneCharacter(c.id)}
                        aria-label={`Clone ${c.name}`}
                        title="Clone onto stage"
                        className="p-0.5 neon-ui shrink-0 bg-transparent"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {cast.length > 1 && (
                        <button
                          onClick={() => onRemoveCharacter(c.id)}
                          aria-label={`Remove ${c.name}`}
                          className="p-0.5 neon-ui opacity-80 hover:opacity-100 shrink-0 bg-transparent"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="metallic-title-plate text-[10.5px] font-semibold neon-cyan">
                <Save className="w-3 h-3 shrink-0" />
                <span>Model State &amp; Edits</span>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                <button
                  onClick={onSaveModelChanges}
                  className="shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded bg-zinc-800/90 border border-white/60 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-1"
                >
                  <Save className="w-2.5 h-2.5" />
                  <span>Save</span>
                </button>
                <button
                  onClick={onExportPMX}
                  className="shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center gap-1"
                  title="Export modified model as PMX / JSON package"
                >
                  <Download className="w-2.5 h-2.5" />
                  <span>Export JSON</span>
                </button>
                {hasSavedForActive && (
                  <>
                    <button
                      onClick={() => onApplySavedChanges(activeSaveKey)}
                      className="shrink-0 whitespace-nowrap min-h-[26px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold"
                    >
                      Load
                    </button>
                    <button
                      onClick={() => onDeleteSavedChanges(activeSaveKey)}
                      aria-label="Delete saved model changes"
                      className="shrink-0 min-h-[26px] px-1.5 rounded bg-[#0d1016] border border-white/35 hover:border-white neon-ui text-[10px]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {saveStatus && <div className="text-[10px] neon-cyan truncate">{saveStatus}</div>}

            {savedModels.length > 0 && (
              <div className="flex flex-col gap-1">
                {savedModels.slice(0, 6).map((sv) => (
                  <div
                    key={sv.key}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0d1016] border border-white/25 text-[10.5px]"
                  >
                    <button
                      onClick={() => onApplySavedChanges(sv.key)}
                      className="neon-cyan hover:underline truncate flex-1 text-left min-w-0 bg-transparent"
                      title="Apply saved preset to active model"
                    >
                      Apply: {sv.modelName}
                    </button>
                    <button
                      onClick={() => onDeleteSavedChanges(sv.key)}
                      aria-label={`Delete saved preset for ${sv.modelName}`}
                      className="neon-ui opacity-80 hover:opacity-100 shrink-0 bg-transparent"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

const MorphSliderItem: React.FC<{
  morphName: string;
  label: string;
  value: number;
  locked: boolean;
  onMorphChange: (name: string, val: number) => void;
}> = React.memo(({ morphName, label, value, locked, onMorphChange }) => {
  const handleChange = useCallback((v: number) => onMorphChange(morphName, v), [morphName, onMorphChange]);
  return (
    <SliderRow
      label={label}
      description="Blends how strongly this facial expression shows, like turning a smile dial from 0% to 100%."
      value={value}
      defaultValue={0}
      min={0}
      max={1}
      step={0.05}
      rose
      locked={locked}
      onChange={handleChange}
    />
  );
});
