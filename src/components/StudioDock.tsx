import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Film,
  FolderOpen,
  GripHorizontal,
  Layers,
  Monitor,
  Palette,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AutoCenterMode,
  AutoLoadResourcesSettings,
  BhhUnifiedCustomPreset,
  BhhUnifiedJiggleConfig,
  BodyProportions,
  BonePoseOffset,
  BuiltinMotionPreset,
  CachedAssetEntry,
  CameraCreatorMode,
  CameraKeyframeCurve,
  CameraPreset,
  CameraPresetConfig,
  CameraViewMode,
  CastFormation,
  CustomCameraKeyframe,
  DockTab,
  ExperimentalSettings,
  ExtendedPosePreset,
  FloorGroundingConfig,
  FreeViewPlayerConfig,
  HelioFastPathConfig,
  ImportedAudioTrack,
  LastUsedResourcesSnapshot,
  LoadedMMDModel,
  MobileEngineOptimizerConfig,
  ModelPartInfo,
  MorphQuickPreset,
  ParsedVMD,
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
  UiHudSettings,
  UnifiedCustomPreset,
  UnifiedJiggleConfig,
  VideoExportQuality,
  VmdCameraAdaptConfig,
  Wiggle2CustomPreset,
  Wiggle2PhysicsConfig,
  WindowSnapMode,
  ZipExportConfig,
} from '../types';
import {
  AdvancedRenderConfig,
  MaterialSlotOverride,
  MaterialSlotSummary,
} from '../mmd/AdvancedRenderConfig';
import { SimpleCameraRecipe } from '../mmd/CameraPresets';
import { NeonOutlineOrbit } from './NeonOutlineOrbit';
import { ImportTab } from './dock/ImportTab';
import { ResourceEditorTab } from './dock/ResourceEditorTab';
import { PhysicsTab } from './dock/PhysicsTab';
import { ShadersTab } from './dock/ShadersTab';
import { RenderingTab } from './dock/RenderingTab';
import { UiTab } from './dock/UiTab';
import { ExportTab } from './dock/ExportTab';
import { StagesTab, ImportedStageMorphItem, ImportedStageStatsInfo } from './dock/StagesTab';
import type { StagePropInfo } from '../mmd/StageBuilder';
import { MotionEditorTab } from './dock/MotionEditorTab';
import { ExperimentalTab } from './dock/ExperimentalTab';

export interface StudioDockProps {
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  dockView: 'menu' | 'detail';
  onDockViewChange: (view: 'menu' | 'detail') => void;
  collapsed: boolean;
  onToggleCollapse: () => void;

  // Playback & timeline (DOM-ref driven to eliminate 60fps React re-renders)
  isPlaying: boolean;
  onTogglePlay: () => void;
  loopPlayback: boolean;
  onToggleLoop: () => void;
  onStepFrame: (deltaFrames: number) => void;
  timeTextRef: React.RefObject<HTMLSpanElement | null>;
  durationTextRef: React.RefObject<HTMLSpanElement | null>;
  frameTextRef: React.RefObject<HTMLSpanElement | null>;
  timeRangeRef: React.RefObject<HTMLInputElement | null>;
  initialTime?: number;
  initialDuration?: number;
  onSeek: (time: number) => void;
  playbackSpeed: number;
  onSpeedChange: (speed: number) => void;
  cameraMode: CameraViewMode;
  cameraFov: number;
  onCameraFovChange: (fov: number) => void;
  followActiveChar: boolean;
  onToggleFollowActiveChar: () => void;
  autoCenterMode: AutoCenterMode;
  onCycleAutoCenterMode: () => void;
  cameraPresets: Record<CameraPreset, CameraPresetConfig>;
  onUpdateCameraPreset: (id: CameraPreset, next: CameraPresetConfig) => void;
  onCaptureCurrentAsPreset: (id: CameraPreset) => void;
  onResetCameraPreset: (id: CameraPreset) => void;
  camCreatorEnabled: boolean;
  onToggleCamCreatorEnabled: () => void;
  camCreatorMode: CameraCreatorMode;
  onCamCreatorModeChange: (mode: CameraCreatorMode) => void;
  camCreatorPlaying: boolean;
  onToggleCamCreatorPlaying: () => void;
  camKeyframes: CustomCameraKeyframe[];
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
  hasVMDCamera: boolean;
  activeCameraVMD: ParsedVMD | null;
  vmdCameraAdapt: VmdCameraAdaptConfig;
  deviceOrientation: 'portrait' | 'landscape';
  viewportAspect: number;
  onCameraModeChange: (mode: CameraViewMode) => void;
  autoOrbit360: boolean;
  onToggleAutoOrbit360: () => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onResetCamera: () => void;
  onUploadCameraVMD: (files: FileList | File[]) => void;
  onClearCameraVMD: () => void;
  onVmdCameraAdaptChange: (cfg: VmdCameraAdaptConfig) => void;
  onResetVmdCameraAdapt: () => void;
  floorGrounding: FloorGroundingConfig;
  onFloorGroundingChange: (cfg: FloorGroundingConfig) => void;
  onResetFloorGrounding: () => void;

  // Audio & LipSync
  audioTrack: ImportedAudioTrack | null;
  audioMuted: boolean;
  onToggleMute: () => void;
  audioVolume: number;
  onVolumeChange: (v: number) => void;
  audioOffset: number;
  onAudioOffsetChange: (sec: number) => void;
  lipSync: boolean;
  onToggleLipSync: () => void;
  studioBeatEnabled: boolean;
  onRemoveAudio: () => void;
  onToggleStudioBeat: () => void;

  // Multi-Model Scene Cast & Import
  model: LoadedMMDModel | null;
  cast: SceneCharacterSummary[];
  activeCharacterId: string;
  onSelectCharacter: (id: string) => void;
  onCloneCharacter: (id: string) => void;
  onToggleCharacterVisible: (id: string, visible: boolean) => void;
  onRemoveCharacter: (id: string) => void;
  onApplyFormation: (formation: CastFormation) => void;
  importMode: 'replace' | 'add';
  onImportModeChange: (mode: 'replace' | 'add') => void;
  stageImportMode: 'replace' | 'add';
  onStageImportModeChange: (mode: 'replace' | 'add') => void;
  loadedModelEntries: { cacheId: string; name: string }[];
  loadedStageEntries: { cacheId: string; name: string; kind: 'glb' | 'obj' | 'pmx' | 'x' }[];
  onAddBuiltinModel: (v: 'aria_idol' | 'luna_cyber') => void;
  onUploadExtraModelFiles: (files: FileList | File[]) => void;

  // Stage Interaction Mode, Model Proportions, Transform & Parts
  stageInteractionMode: StageInteractionMode;
  onStageInteractionModeChange: (mode: StageInteractionMode) => void;
  bodyProportions: BodyProportions;
  onBodyProportionsChange: (p: BodyProportions) => void;
  characterTransform: {
    posX: number;
    posY: number;
    posZ: number;
    rotationY: number;
    scale: number;
    visible: boolean;
  };
  onCharacterTransformChange: (
    posX: number,
    posZ: number,
    rotationY: number,
    posY?: number,
    scale?: number
  ) => void;
  onResetCharacterTransform: () => void;
  parts: ModelPartInfo[];
  onTogglePart: (partId: string, visible: boolean) => void;
  onTogglePartKeyword: (keyword: 'skirt' | 'shirt', visible: boolean) => void;
  onRestoreAllParts: () => void;

  activeBuiltinModel: 'aria_idol' | 'luna_cyber' | 'custom';
  onSelectBuiltinModel: (v: 'aria_idol' | 'luna_cyber') => void;
  activeVMD: ParsedVMD | null;
  onSelectBuiltinVMD: (preset: BuiltinMotionPreset) => void;
  onClearVMD: () => void;
  onUploadFiles: (files: FileList | File[]) => void;
  importStatus: string;
  cachedAssets: CachedAssetEntry[];
  onLoadCachedAsset: (entry: CachedAssetEntry) => void;
  onDeleteCachedAsset: (id: string) => void;
  autoLoadSettings: AutoLoadResourcesSettings;
  lastResourcesSnapshot: LastUsedResourcesSnapshot;
  isAutoLoadingResources: boolean;
  onAutoLoadSettingsChange: (next: AutoLoadResourcesSettings) => void;
  onResetAutoLoadSettings: () => void;
  onRestorePreviousNow: () => void;

  // Save Changes on Models
  savedModels: SavedModelState[];
  hasSavedForActive: boolean;
  activeSaveKey: string;
  saveStatus: string;
  onSaveModelChanges: () => void;
  onApplySavedChanges: (key: string) => void;
  onDeleteSavedChanges: (key: string) => void;
  onExportPMX: () => void;

  // Soft Body Physics
  bhhPhysics: BhhUnifiedJiggleConfig;
  onBhhPhysicsChange: (cfg: BhhUnifiedJiggleConfig) => void;
  bhhCustomPresets: BhhUnifiedCustomPreset[];
  onBhhCustomPresetsChange: (list: BhhUnifiedCustomPreset[]) => void;
  physicsFrozen: boolean;
  onTogglePhysicsFrozen: () => void;
  onTriggerImpulse: (target: TapJiggleZone) => void;
  onExportVaultBackup: () => void;
  onImportVaultBackup: (file: File) => Promise<void>;
  vaultUpdatedAt: number;
  onOpenDiagnostics: () => void;

  // Shaders & Stage
  shaderId: ShaderId;
  shaderParams: ShaderParams;
  onSelectShader: (id: ShaderId) => void;
  onShaderChange: (id: ShaderId, params: ShaderParams) => void;
  onResetShader: (id: ShaderId) => void;
  backdrop: StageBackdrop;
  onBackdropChange: (b: StageBackdrop) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showAxes: boolean;
  onToggleAxes: () => void;
  shadowsEnabled: boolean;
  onToggleShadows: () => void;
  fogEnabled: boolean;
  onToggleFog: () => void;
  showFreeViewHud: boolean;
  onToggleFreeViewHud: () => void;
  advancedRender: AdvancedRenderConfig;
  onAdvancedRenderChange: (next: AdvancedRenderConfig) => void;
  materialSlots: MaterialSlotSummary[];
  onMaterialSlotOverride: (materialIndex: number, patch: Partial<MaterialSlotOverride>) => void;
  onResetMaterialOverrides: () => void;
  onAutoDetectMaterialRoles: () => void;

  // Pose & Bone Editor
  showSkeleton: boolean;
  onToggleSkeleton: () => void;
  eyeTracking: boolean;
  onToggleEyeTracking: () => void;
  autoBlink: boolean;
  onToggleAutoBlink: () => void;
  selectedBone: string;
  onSelectBone: (boneName: string) => void;
  boneOffset: BonePoseOffset;
  onBoneOffsetChange: (boneName: string, offset: BonePoseOffset) => void;
  onApplyPosePreset: (preset: ExtendedPosePreset) => void;
  onMirrorPose: () => void;
  onCopyPose: () => void;
  onPastePose: () => void;
  hasCopiedPose: boolean;
  onResetSingleBone: (boneName: string) => void;
  onResetPose: () => void;
  morphValues: Record<string, number>;
  onMorphChange: (name: string, val: number) => void;
  onApplyMorphPreset: (preset: MorphQuickPreset) => void;

  // Export & APK
  exportQuality: VideoExportQuality;
  onExportQualityChange: (q: VideoExportQuality) => void;
  isRecording: boolean;
  recordingSeconds: number;
  onToggleRecording: () => void;
  transparentSnapshot: boolean;
  onToggleTransparentSnapshot: () => void;
  onCapturePNG: () => void;
  onDownloadAPKBundle: () => void;
  onDownloadSourceZip: () => void;
  onDownloadShadersPack: () => void;
  onDownloadStagesPack: () => void;
  onSaveAllSettingsNow: () => void;
  onExportSettingsBackup: () => void;
  onImportSettingsBackup: (file: File) => Promise<void>;
  exportStatus: string;

  // UI & HUD Customisation + Free View Neon Player
  uiSettings: UiHudSettings;
  onUiSettingsChange: (next: UiHudSettings) => void;
  onResetUiSettings: () => void;
  freeViewPlayer: FreeViewPlayerConfig;
  onFreeViewPlayerChange: (next: FreeViewPlayerConfig) => void;
  onResetFreeViewPlayer: () => void;
  showFloatingFps: boolean;
  onToggleFloatingFps: () => void;
  onResetFloatingFpsPos: () => void;

  // Source Code & APK ZIP Extractor Config
  zipExportConfig: ZipExportConfig;
  onZipExportConfigChange: (next: ZipExportConfig) => void;
  onResetZipExportConfig: () => void;

  // Stages, Motion Editor, Rendering & Experimental
  stageConfig: StageAdvancedConfig;
  onStageConfigChange: (c: StageAdvancedConfig) => void;
  experimentalSettings: ExperimentalSettings;
  onExperimentalSettingsChange: (e: ExperimentalSettings) => void;
  resolutionPreset: ResolutionPreset;
  onResolutionPresetChange: (preset: ResolutionPreset) => void;
  customResolutionScale: number;
  customTargetFps: number;
  onCustomResolutionChange: (scale: number, fps: number) => void;
  engineOptimizer: MobileEngineOptimizerConfig;
  onEngineOptimizerChange: (next: MobileEngineOptimizerConfig) => void;
  onResetEngineOptimizer: () => void;
  helioFastPath: HelioFastPathConfig;
  onHelioFastPathChange: (next: HelioFastPathConfig) => void;
  onResetHelioFastPath: () => void;
  initialStats: StageRenderStats;
  latestStatsRef?: React.RefObject<StageRenderStats>;
  subscribeStats?: (cb: (s: StageRenderStats) => void) => () => void;
  importedStageName: string | null;
  importedStageVMDName: string | null;
  importedStageMorphs: ImportedStageMorphItem[];
  importedStageStats: ImportedStageStatsInfo | null;
  importedStageProps?: StagePropInfo[];
  activeStagePropId?: string | null;
  onSelectStageProp?: (id: string | null) => void;
  onUploadStageFiles: (files: FileList | File[]) => void;
  onClearStageProp: () => void;
  onUploadStageVMD: (files: FileList | File[]) => void;
  onClearStageVMD: () => void;
  onStageMorphChange: (name: string, weight: number) => void;
  onResetStageMorphs: () => void;
  onApplyEditedVMD: (vmd: ParsedVMD) => void;
  smoothMotionEnabled: boolean;
  smoothMotionStrength: number;
  onSmoothMotionChange: (enabled: boolean, strength: number) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface MainSectionMeta {
  id: DockTab;
  label: string;
  icon: React.ReactNode;
}

const MAIN_SECTIONS: MainSectionMeta[] = [
  {
    id: 'import',
    label: 'Import',
    icon: <FolderOpen className="w-4 h-4" />,
  },
  {
    id: 'resource_editor',
    label: 'Resource Editor',
    icon: <Sliders className="w-4 h-4" />,
  },
  {
    id: 'builtin_stages',
    label: 'Built-in Stages',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    id: 'custom_stages',
    label: 'Custom Stages',
    icon: <Layers className="w-4 h-4 text-cyan-400" />,
  },
  {
    id: 'physics',
    label: 'Fizik',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: 'motion',
    label: 'Motion Editor',
    icon: <Film className="w-4 h-4" />,
  },
  {
    id: 'shaders',
    label: 'Shaders',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    id: 'rendering',
    label: 'Rendering',
    icon: <Monitor className="w-4 h-4" />,
  },
  {
    id: 'export',
    label: 'Export',
    icon: <Download className="w-4 h-4" />,
  },
  {
    id: 'experimental',
    label: 'Experimental',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: 'ui',
    label: 'UI Customisation',
    icon: <Palette className="w-4 h-4 text-cyan-400" />,
  },
];

const SPEED_STEPS = [0.25, 0.5, 1, 1.5, 2];

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function resolveWindowMetrics(
  viewportW: number,
  viewportH: number,
  measuredVisualH: number,
  ui: UiHudSettings
) {
  const scale = clampNum(ui.windowScale ?? 0.75, 0.5, 1.1);
  const baseW = clampNum(ui.windowWidthPx ?? 328, 250, 400);
  const maxPct = clampNum(ui.windowMaxHeightPct ?? 78, 28, 90);
  const snapMode: WindowSnapMode = ui.windowSnapMode ?? 'top_right';

  const maxUnscaledW = Math.max(220, Math.floor((viewportW - 8) / scale));
  const effWidth =
    snapMode === 'bottom_sheet'
      ? Math.max(240, Math.min(Math.max(baseW, 340), maxUnscaledW))
      : Math.min(baseW, maxUnscaledW);

  const visualW = Math.round(effWidth * scale);
  const availVisualH = Math.max(120, viewportH - 12);
  const visualMaxH = Math.round(clampNum((viewportH * maxPct) / 100, 120, availVisualH));
  const effMaxH = Math.round(visualMaxH / scale);
  const estVisualH =
    measuredVisualH > 40 ? Math.min(measuredVisualH, visualMaxH) : Math.min(visualMaxH, Math.round(viewportH * 0.65));

  const minX = 4;
  const maxX = Math.max(minX, viewportW - visualW - 4);
  const minY = 4;
  const maxY = Math.max(minY, viewportH - estVisualH - 4);

  let rawX = maxX - 2;
  let rawY = Math.min(maxY, 48);

  if (snapMode === 'top_left') {
    rawX = 8;
    rawY = 52;
  } else if (snapMode === 'bottom_right') {
    rawX = maxX - 2;
    rawY = Math.max(48, viewportH - estVisualH - 6);
  } else if (snapMode === 'bottom_left') {
    rawX = 6;
    rawY = Math.max(48, viewportH - estVisualH - 6);
  } else if (snapMode === 'bottom_sheet') {
    rawX = Math.round((viewportW - visualW) / 2);
    rawY = Math.max(48, viewportH - estVisualH - 6);
  } else if (snapMode === 'free') {
    rawX = typeof ui.windowPosX === 'number' && ui.windowPosX >= 0 ? ui.windowPosX : rawX;
    rawY = typeof ui.windowPosY === 'number' && ui.windowPosY >= 0 ? ui.windowPosY : rawY;
  }

  return {
    scale,
    effWidth,
    effMaxH,
    visualW,
    estVisualH,
    minX,
    maxX,
    minY,
    maxY,
    x: Math.round(clampNum(rawX, minX, maxX)),
    y: Math.round(clampNum(rawY, minY, maxY)),
  };
}

export const StudioDock: React.FC<StudioDockProps> = React.memo((props) => {
  const {
    activeTab,
    onTabChange,
    dockView,
    onDockViewChange,
    collapsed,
    onToggleCollapse,
    isPlaying,
    onTogglePlay,
    loopPlayback,
    onToggleLoop,
    onStepFrame,
    timeTextRef,
    durationTextRef,
    frameTextRef,
    timeRangeRef,
    initialTime = 0,
    initialDuration = 8,
    onSeek,
    playbackSpeed,
    onSpeedChange,
    cameraMode,
    cameraFov,
    onCameraFovChange,
    followActiveChar,
    onToggleFollowActiveChar,
    autoCenterMode,
    onCycleAutoCenterMode,
    cameraPresets,
    onUpdateCameraPreset,
    onCaptureCurrentAsPreset,
    onResetCameraPreset,
    camCreatorEnabled,
    onToggleCamCreatorEnabled,
    camCreatorMode,
    onCamCreatorModeChange,
    camCreatorPlaying,
    onToggleCamCreatorPlaying,
    camKeyframes,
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
    hasVMDCamera,
    onCameraModeChange,
    autoOrbit360,
    onToggleAutoOrbit360,
    onSelectCameraPreset,
    onResetCamera,
    audioTrack,
    audioMuted,
    onToggleMute,
    audioVolume,
    onVolumeChange,
    audioOffset,
    onAudioOffsetChange,
    lipSync,
    onToggleLipSync,
    studioBeatEnabled,
    onRemoveAudio,
    onToggleStudioBeat,
    model,
    cast,
    activeCharacterId,
    onSelectCharacter,
    onCloneCharacter,
    onToggleCharacterVisible,
    onRemoveCharacter,
    onApplyFormation,
    importMode,
    onImportModeChange,
    onAddBuiltinModel,
    onUploadExtraModelFiles,
    stageInteractionMode,
    onStageInteractionModeChange,
    bodyProportions,
    onBodyProportionsChange,
    characterTransform,
    onCharacterTransformChange,
    onResetCharacterTransform,
    parts,
    onTogglePart,
    onTogglePartKeyword,
    onRestoreAllParts,
    activeBuiltinModel,
    onSelectBuiltinModel,
    activeVMD,
    activeCameraVMD,
    vmdCameraAdapt,
    deviceOrientation,
    viewportAspect,
    onSelectBuiltinVMD,
    onClearVMD,
    onClearCameraVMD,
    onUploadFiles,
    onUploadCameraVMD,
    onVmdCameraAdaptChange,
    onResetVmdCameraAdapt,
    floorGrounding,
    onFloorGroundingChange,
    onResetFloorGrounding,
    importStatus,
    cachedAssets,
    onLoadCachedAsset,
    onDeleteCachedAsset,
    savedModels,
    hasSavedForActive,
    activeSaveKey,
    saveStatus,
    onSaveModelChanges,
    onApplySavedChanges,
    onDeleteSavedChanges,
    onExportPMX,
    bhhPhysics,
    onBhhPhysicsChange,
    bhhCustomPresets,
    onBhhCustomPresetsChange,
    physicsFrozen,
    onTogglePhysicsFrozen,
    onTriggerImpulse,
    onExportVaultBackup,
    onImportVaultBackup,
    vaultUpdatedAt,
    onOpenDiagnostics,
    shaderId,
    shaderParams,
    onSelectShader,
    onShaderChange,
    onResetShader,
    backdrop,
    onBackdropChange,
    showGrid,
    onToggleGrid,
    showAxes,
    onToggleAxes,
    shadowsEnabled,
    onToggleShadows,
    fogEnabled,
    onToggleFog,
    showFreeViewHud,
    onToggleFreeViewHud,
    showSkeleton,
    onToggleSkeleton,
    eyeTracking,
    onToggleEyeTracking,
    autoBlink,
    onToggleAutoBlink,
    selectedBone,
    onSelectBone,
    boneOffset,
    onBoneOffsetChange,
    onApplyPosePreset,
    onMirrorPose,
    onCopyPose,
    onPastePose,
    hasCopiedPose,
    onResetSingleBone,
    onResetPose,
    morphValues,
    onMorphChange,
    onApplyMorphPreset,
    exportQuality,
    onExportQualityChange,
    isRecording,
    recordingSeconds,
    onToggleRecording,
    transparentSnapshot,
    onToggleTransparentSnapshot,
    onCapturePNG,
    onDownloadAPKBundle,
    onDownloadSourceZip,
    onDownloadShadersPack,
    onDownloadStagesPack,
    onSaveAllSettingsNow,
    onExportSettingsBackup,
    onImportSettingsBackup,
    exportStatus,
    uiSettings,
    onUiSettingsChange,
    onResetUiSettings,
    zipExportConfig,
    onZipExportConfigChange,
    onResetZipExportConfig,
    customResolutionScale,
    customTargetFps,
    onCustomResolutionChange,
  } = props;

  const uiSettingsRef = useRef(uiSettings);
  uiSettingsRef.current = uiSettings;

  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 412,
    h: typeof window !== 'undefined' ? window.innerHeight : 915,
  }));
  const [measuredVisualH, setMeasuredVisualH] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    dragOpacity: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const updateViewport = () => {
      setViewportSize((prev) =>
        prev.w === window.innerWidth && prev.h === window.innerHeight
          ? prev
          : { w: window.innerWidth, h: window.innerHeight }
      );
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const winMetrics = resolveWindowMetrics(
    viewportSize.w,
    viewportSize.h,
    measuredVisualH,
    uiSettings
  );

  useLayoutEffect(() => {
    if (collapsed || !panelRef.current) return;
    const h = Math.round(panelRef.current.offsetHeight * winMetrics.scale);
    if (h > 40 && Math.abs(h - measuredVisualH) > 4) {
      setMeasuredVisualH(h);
    }
  }, [
    collapsed,
    activeTab,
    dockView,
    winMetrics.scale,
    winMetrics.effWidth,
    uiSettings.windowCompactMode,
    uiSettings.windowMaxHeightPct,
    measuredVisualH,
  ]);

  const handleAdjustScale = useCallback(
    (delta: number) => {
      const cur = uiSettingsRef.current;
      const nextScale = Number(clampNum((cur.windowScale ?? 0.75) + delta, 0.5, 1.1).toFixed(2));
      onUiSettingsChange({ ...cur, windowScale: nextScale });
    },
    [onUiSettingsChange]
  );

  const startWindowDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>, fromHeader: boolean) => {
      const cur = uiSettingsRef.current;
      if (cur.windowDraggable === false) return;
      if (!fromHeader && cur.windowDragHeaderOnly !== false) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, select, textarea, a, label, [data-no-drag="true"]')) {
        return;
      }
      if (!fromHeader && target && target.closest('.studio-scroll')) {
        return;
      }

      const panelH = panelRef.current
        ? Math.round(panelRef.current.offsetHeight * winMetrics.scale)
        : winMetrics.estVisualH;
      const freshMetrics = resolveWindowMetrics(viewportSize.w, viewportSize.h, panelH, cur);
      const startPos = dragPosRef.current ?? { x: freshMetrics.x, y: freshMetrics.y };

      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported pointer capture
      }

      const dragOpacity = clampNum(cur.windowDragOpacity ?? 0.72, 0.35, 1.0);
      dragPosRef.current = { x: startPos.x, y: startPos.y };
      dragSessionRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: startPos.x,
        originY: startPos.y,
        minX: freshMetrics.minX,
        maxX: freshMetrics.maxX,
        minY: freshMetrics.minY,
        maxY: freshMetrics.maxY,
        dragOpacity,
        moved: false,
      };
    },
    [viewportSize.h, viewportSize.w, winMetrics.estVisualH, winMetrics.scale]
  );

  const moveWindowDrag = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    const dx = e.clientX - sess.startClientX;
    const dy = e.clientY - sess.startClientY;
    if (!sess.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    sess.moved = true;

    const nx = Math.round(clampNum(sess.originX + dx, sess.minX, sess.maxX));
    const ny = Math.round(clampNum(sess.originY + dy, sess.minY, sess.maxY));
    dragPosRef.current = { x: nx, y: ny };

    if (containerRef.current) {
      containerRef.current.style.left = `${nx}px`;
      containerRef.current.style.top = `${ny}px`;
    }
    if (panelRef.current) {
      panelRef.current.style.opacity = String(sess.dragOpacity);
    }
  }, []);

  const endWindowDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const sess = dragSessionRef.current;
      if (!sess || sess.pointerId !== e.pointerId) return;
      dragSessionRef.current = null;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      if (panelRef.current) {
        panelRef.current.style.opacity = '1';
      }

      const curPos = dragPosRef.current;
      dragPosRef.current = null;
      if (!sess.moved || !curPos) return;

      const cur = uiSettingsRef.current;
      let finalX = curPos.x;
      let finalY = curPos.y;
      if (cur.windowEdgeSnap !== false) {
        const margin = clampNum(cur.windowEdgeSnapMargin ?? 14, 4, 32);
        if (finalX - sess.minX <= margin) finalX = sess.minX;
        else if (sess.maxX - finalX <= margin) finalX = sess.maxX;
        if (finalY - sess.minY <= margin) finalY = sess.minY;
        else if (sess.maxY - finalY <= margin) finalY = sess.maxY;
      }

      if (containerRef.current) {
        containerRef.current.style.left = `${finalX}px`;
        containerRef.current.style.top = `${finalY}px`;
      }

      onUiSettingsChange({
        ...cur,
        windowSnapMode: 'free',
        windowPosX: finalX,
        windowPosY: finalY,
      });
    },
    [onUiSettingsChange]
  );

  const windowDraggable = uiSettings.windowDraggable !== false;
  const windowCompact = Boolean(uiSettings.windowCompactMode);
  const activePos = dragPosRef.current ?? { x: winMetrics.x, y: winMetrics.y };

  const [visitedTabs, setVisitedTabs] = useState<Record<DockTab, boolean>>(() => ({
    import: activeTab === 'import',
    resource_editor: activeTab === 'resource_editor',
    builtin_stages: activeTab === 'builtin_stages',
    custom_stages: activeTab === 'custom_stages',
    physics: activeTab === 'physics',
    motion: activeTab === 'motion',
    shaders: activeTab === 'shaders',
    rendering: activeTab === 'rendering',
    export: activeTab === 'export',
    experimental: activeTab === 'experimental',
    ui: activeTab === 'ui',
  }));

  useEffect(() => {
    if (dockView === 'detail') {
      setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
    }
  }, [activeTab, dockView]);

  // Per-section scroll-safe precautions against accidental touch dragging while scrolling
  const [physicsLocked, setPhysicsLocked] = useState(false);
  const [shaderControlsLocked, setShaderControlsLocked] = useState(true);
  const [shapeLocked, setShapeLocked] = useState(true);
  const [poseLocked, setPoseLocked] = useState(true);
  const [morphsLocked, setMorphsLocked] = useState(true);
  const [uiLocked, setUiLocked] = useState(false);

  const togglePhysicsLock = useCallback(() => setPhysicsLocked((l) => !l), []);
  const toggleShaderLock = useCallback(() => setShaderControlsLocked((l) => !l), []);
  const toggleShapeLock = useCallback(() => setShapeLocked((l) => !l), []);
  const togglePoseLock = useCallback(() => setPoseLocked((l) => !l), []);
  const toggleMorphsLock = useCallback(() => setMorphsLocked((l) => !l), []);
  const toggleUiLock = useCallback(() => setUiLocked((l) => !l), []);

  const anySliderUnlocked =
    !physicsLocked ||
    !shaderControlsLocked ||
    !shapeLocked ||
    !poseLocked ||
    !morphsLocked ||
    !uiLocked;

  const toggleAllSliderLocks = useCallback(() => {
    const nextLocked = anySliderUnlocked;
    setPhysicsLocked(nextLocked);
    setShaderControlsLocked(nextLocked);
    setShapeLocked(nextLocked);
    setPoseLocked(nextLocked);
    setMorphsLocked(nextLocked);
    setUiLocked(nextLocked);
  }, [anySliderUnlocked]);

  const classicPhysicsEnabled = bhhPhysics.enabled;

  const cycleSpeed = useCallback(() => {
    const idx = SPEED_STEPS.indexOf(playbackSpeed);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    onSpeedChange(next);
  }, [playbackSpeed, onSpeedChange]);

  const handleOpenSection = useCallback(
    (tabId: DockTab) => {
      onTabChange(tabId);
      onDockViewChange('detail');
    },
    [onTabChange, onDockViewChange]
  );

  const activeSectionMeta =
    MAIN_SECTIONS.find((s) => s.id === activeTab) ?? MAIN_SECTIONS[1];

  return (
    <div
      ref={containerRef}
      style={{
        left: `${activePos.x}px`,
        top: `${activePos.y}px`,
        width: `${winMetrics.visualW}px`,
      }}
      className="fixed z-20 pointer-events-none neon-ui"
    >
      {/* Moveable Customisable Neon Studio Panel */}
      <div
        ref={panelRef}
        onPointerDown={(e) => startWindowDrag(e, false)}
        onPointerMove={moveWindowDrag}
        onPointerUp={endWindowDrag}
        onPointerCancel={endWindowDrag}
        style={{
          width: `${winMetrics.effWidth}px`,
          maxHeight: `${winMetrics.effMaxH}px`,
          transform: `scale(${winMetrics.scale})`,
          transformOrigin: 'top left',
        }}
        className={`relative ui-panel-surface border overflow-hidden flex flex-col neon-frame-anim transition-opacity duration-100 ${
          collapsed ? 'hidden' : 'pointer-events-auto'
        }`}
      >
        <NeonOutlineOrbit />

        <div className="h-[2px] w-full neon-laser-bar shrink-0 relative z-10" />

        {/* Moveable Panel Header Bar (Hold & Drag top bar to move UI Settings) */}
        <div
          onPointerDown={(e) => startWindowDrag(e, true)}
          onPointerMove={moveWindowDrag}
          onPointerUp={endWindowDrag}
          onPointerCancel={endWindowDrag}
          title={windowDraggable ? 'Hold & drag top bar to move UI Settings window' : undefined}
          className={`flex items-center justify-between gap-1.5 border-b border-white/20 bg-black/45 shrink-0 relative z-10 select-none ${
            windowCompact ? 'px-2 py-1' : 'px-2.5 py-1.5'
          } ${windowDraggable ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
        >
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {windowDraggable && (
              <GripHorizontal className="w-3.5 h-3.5 neon-cyan opacity-85 shrink-0 pointer-events-none" />
            )}
            {dockView === 'detail' && (
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onDockViewChange('menu')}
                className="flex items-center gap-0.5 px-2 rounded bg-[#0d1016] border border-white/55 hover:border-white text-[10px] font-semibold neon-cyan min-h-[24px] shrink-0"
                title="Back to all main sections"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Menu</span>
              </button>
            )}
            <span className="metallic-title-plate text-[10.5px] font-bold uppercase truncate pointer-events-none">
              {dockView === 'menu' ? 'UI Settings' : activeSectionMeta.label}
            </span>
          </div>

          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="flex items-center gap-1 shrink-0"
          >
            <div className="flex items-center rounded bg-[#0d1016] border border-white/35 min-h-[22px]">
              <button
                onClick={() => handleAdjustScale(-0.05)}
                aria-label="Decrease UI size"
                className="px-1.5 text-[10px] font-bold neon-cyan hover:opacity-80"
              >
                -
              </button>
              <span className="px-1 text-[9px] font-mono-tabular neon-ui">
                {Math.round(winMetrics.scale * 100)}%
              </span>
              <button
                onClick={() => handleAdjustScale(0.05)}
                aria-label="Increase UI size"
                className="px-1.5 text-[10px] font-bold neon-cyan hover:opacity-80"
              >
                +
              </button>
            </div>
            <button
              onClick={onToggleCollapse}
              className="flex items-center gap-0.5 px-1.5 rounded bg-[#0d1016] border border-white/45 text-[9.5px] font-semibold neon-cyan min-h-[22px]"
            >
              <ChevronUp className="w-3 h-3 neon-cyan" />
              <span>Hide</span>
            </button>
          </div>
        </div>

        {/* VIEW 1: VERTICAL MAIN SECTIONS MENU (Title-Only Main Sections) */}
        {dockView === 'menu' && (
          <div
            className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden studio-scroll bg-transparent relative z-10 ${
              windowCompact ? 'p-1.5 space-y-1' : 'p-2.5 space-y-1.5'
            }`}
          >
            {MAIN_SECTIONS.map((sec) => {
              const isLastActive = activeTab === sec.id;
              return (
                <button
                  key={sec.id}
                  onClick={() => handleOpenSection(sec.id)}
                  className={`w-full rounded-lg border flex items-center justify-between gap-2 text-left transition-colors active:scale-[0.99] ${
                    windowCompact ? 'min-h-[36px] px-2 py-1' : 'min-h-[44px] px-2.5 py-1.5'
                  } ${
                    isLastActive
                      ? 'border-white/75 bg-[#0e1118]/95 shadow-[0_0_12px_rgba(255,255,255,0.12)]'
                      : sec.id === 'ui'
                        ? 'border-cyan-400/60 bg-[#071018]/90 hover:border-cyan-300'
                        : 'border-white/25 bg-[#090b0f]/85 hover:border-white/60'
                  }`}
                >
                  <div className="w-7 h-7 rounded-md bg-black/75 border border-white/30 flex items-center justify-center shrink-0 neon-cyan">
                    {sec.icon}
                  </div>
                  <div className="flex-1 min-w-0 flex items-center justify-between gap-1.5">
                    <div className="metallic-title-plate text-[11px] font-bold uppercase tracking-wider">
                      {sec.label}
                    </div>
                    {sec.id === 'ui' && (
                      <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-cyan-950/90 border border-cyan-400/80 neon-cyan shrink-0">
                        NEON FX
                      </span>
                    )}
                    {sec.id === 'physics' && (
                      <span
                        className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                          classicPhysicsEnabled
                            ? 'bg-zinc-800/90 border-white/75 neon-cyan'
                            : 'bg-[#090b0f] border-white/25 neon-ui opacity-65'
                        }`}
                      >
                        {classicPhysicsEnabled ? 'AKTIF' : 'MATI'}
                      </span>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 neon-cyan shrink-0 opacity-85" />
                </button>
              );
            })}
          </div>
        )}

        {/* VIEW 2: TRANSFORMED SECTION DETAIL VIEW (Playback Strip + Active Properties) */}
        {dockView === 'detail' && (
          <>
            <div className="px-2 py-1.5 border-b border-white/20 space-y-1.5 bg-black/20 shrink-0 relative z-10">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-6 h-6 rounded bg-[#0d1016] border border-white/75 neon-cyan flex items-center justify-center shrink-0"
                >
                  {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current ml-0.5" />}
                </button>

                <span ref={timeTextRef} className="font-mono-tabular text-[10px] neon-cyan neon-live shrink-0">
                  {formatTime(initialTime)}
                </span>

                <input
                  ref={timeRangeRef}
                  type="range"
                  min={0}
                  max={Math.max(0.1, initialDuration)}
                  step={0.01}
                  defaultValue={Math.min(initialTime, initialDuration)}
                  onChange={(e) => onSeek(parseFloat(e.target.value))}
                  className="studio-slider flex-1 min-w-0"
                />

                <span ref={durationTextRef} className="font-mono-tabular text-[10px] neon-ui neon-live shrink-0">
                  {formatTime(initialDuration)}
                </span>

                <span
                  ref={frameTextRef}
                  className="font-mono-tabular text-[9.5px] neon-pink neon-live shrink-0 pl-0.5"
                  title="MMD 30FPS Frame Counter"
                >
                  F{Math.round(initialTime * 30)}
                </span>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                <button
                  onClick={() => onSeek(0)}
                  title="Jump to frame 0"
                  className="shrink-0 min-h-[24px] px-1.5 rounded bg-[#0a0c10] border border-white/25 text-[9.5px] font-mono-tabular neon-ui hover:border-white/70"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                </button>

                <button
                  onClick={() => onStepFrame(-1)}
                  title="Step -1 frame (30fps)"
                  className="shrink-0 min-h-[24px] px-1.5 rounded bg-[#0a0c10] border border-white/25 text-[9.5px] font-mono-tabular neon-ui hover:border-white/70 flex items-center"
                >
                  <ChevronLeft className="w-2.5 h-2.5" />1f
                </button>

                <button
                  onClick={() => onStepFrame(1)}
                  title="Step +1 frame (30fps)"
                  className="shrink-0 min-h-[24px] px-1.5 rounded bg-[#0a0c10] border border-white/25 text-[9.5px] font-mono-tabular neon-ui hover:border-white/70 flex items-center"
                >
                  1f<ChevronRight className="w-2.5 h-2.5" />
                </button>

                <button
                  onClick={onToggleLoop}
                  title="Loop playback"
                  className={`shrink-0 min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold flex items-center gap-0.5 border ${
                    loopPlayback ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/20 bg-[#0a0c10] neon-ui opacity-65'
                  }`}
                >
                  <Repeat className="w-2.5 h-2.5" />
                </button>

                <button
                  onClick={cycleSpeed}
                  className="shrink-0 whitespace-nowrap min-h-[24px] px-1.5 rounded bg-[#0a0c10] border border-white/25 text-[9.5px] font-mono-tabular neon-ui hover:border-white/70"
                  title="Cycle playback speed"
                >
                  {playbackSpeed}x
                </button>

                <button
                  onClick={() => {
                    if (cameraMode === 'vmd' || cameraMode === 'walk') onCameraModeChange('free360');
                    else if (hasVMDCamera) onCameraModeChange('vmd');
                    else onResetCamera();
                  }}
                  className={`shrink-0 whitespace-nowrap min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold flex items-center gap-1 border ${
                    cameraMode === 'vmd' || cameraMode === 'walk'
                      ? 'neon-cyan border-white bg-zinc-800/85'
                      : 'neon-ui border-white/40 bg-[#0a0c10]'
                  }`}
                  title={hasVMDCamera ? 'Switch 360° Free View, Walk, or VMD Camera' : 'Reset 360° Camera'}
                >
                  <Camera className="w-2.5 h-2.5" />
                  <span>{cameraMode === 'vmd' ? 'VMD' : cameraMode === 'walk' ? 'WALK' : '360°'}</span>
                </button>

                <button
                  onClick={onToggleMute}
                  aria-label={audioMuted ? 'Unmute audio' : 'Mute audio'}
                  className={`shrink-0 min-w-[24px] min-h-[24px] rounded border flex items-center justify-center ${
                    audioMuted ? 'border-zinc-400/65 bg-[#0a0c10]' : 'border-white/55 bg-zinc-800/75'
                  }`}
                >
                  {audioMuted ? <VolumeX className="w-3 h-3 neon-pink" /> : <Volume2 className="w-3 h-3 neon-cyan" />}
                </button>

                <button
                  onClick={toggleAllSliderLocks}
                  title={anySliderUnlocked ? 'Lock all settings sliders so scrolling cannot move them' : 'Unlock all settings sliders'}
                  className={`shrink-0 whitespace-nowrap min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border flex items-center gap-0.5 ${
                    anySliderUnlocked
                      ? 'border-white/70 bg-zinc-800/80 neon-cyan'
                      : 'border-white/30 bg-[#0a0c10] neon-ui'
                  }`}
                >
                  {anySliderUnlocked ? <Unlock className="w-2.5 h-2.5" /> : <Shield className="w-2.5 h-2.5" />}
                  <span>{anySliderUnlocked ? 'Lock' : 'Safe'}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-2.5 overflow-y-auto overflow-x-hidden studio-scroll bg-transparent relative z-10">
              {visitedTabs.import && (
                <div className={activeTab === 'import' ? 'block dock-tab-panel' : 'hidden'}>
                  <ImportTab
                    cast={cast}
                    activeCharacterId={activeCharacterId}
                    importMode={importMode}
                    stageImportMode={props.stageImportMode}
                    loadedModelEntries={props.loadedModelEntries}
                    loadedStageEntries={props.loadedStageEntries}
                    activeVMD={activeVMD}
                    activeCameraVMD={activeCameraVMD}
                    audioTrack={audioTrack}
                    audioVolume={audioVolume}
                    audioOffset={audioOffset}
                    lipSync={lipSync}
                    importStatus={importStatus}
                    cachedAssets={cachedAssets}
                    importedStageName={props.importedStageName}
                    autoLoadSettings={props.autoLoadSettings}
                    lastResourcesSnapshot={props.lastResourcesSnapshot}
                    isAutoLoadingResources={props.isAutoLoadingResources}
                    onAutoLoadSettingsChange={props.onAutoLoadSettingsChange}
                    onResetAutoLoadSettings={props.onResetAutoLoadSettings}
                    onRestorePreviousNow={props.onRestorePreviousNow}
                    onImportModeChange={onImportModeChange}
                    onStageImportModeChange={props.onStageImportModeChange}
                    onUploadFiles={onUploadFiles}
                    onUploadCameraVMD={onUploadCameraVMD}
                    onUploadStageFiles={props.onUploadStageFiles}
                    onClearStageProp={props.onClearStageProp}
                    onSelectBuiltinVMD={onSelectBuiltinVMD}
                    onClearVMD={onClearVMD}
                    onClearCameraVMD={onClearCameraVMD}
                    onSelectCharacter={onSelectCharacter}
                    onCloneCharacter={onCloneCharacter}
                    onToggleCharacterVisible={onToggleCharacterVisible}
                    onRemoveCharacter={onRemoveCharacter}
                    onVolumeChange={onVolumeChange}
                    onAudioOffsetChange={onAudioOffsetChange}
                    onToggleLipSync={onToggleLipSync}
                    studioBeatEnabled={studioBeatEnabled}
                    onRemoveAudio={onRemoveAudio}
                    onToggleStudioBeat={onToggleStudioBeat}
                    onLoadCachedAsset={onLoadCachedAsset}
                    onDeleteCachedAsset={onDeleteCachedAsset}
                  />
                </div>
              )}

              {visitedTabs.resource_editor && (
                <div className={activeTab === 'resource_editor' ? 'block dock-tab-panel' : 'hidden'}>
                  <ResourceEditorTab
                    model={model}
                    cast={cast}
                    activeCharacterId={activeCharacterId}
                    bodyProportions={bodyProportions}
                    characterTransform={characterTransform}
                    stageInteractionMode={stageInteractionMode}
                    shapeLocked={shapeLocked}
                    onToggleShapeLock={toggleShapeLock}
                    onStageInteractionModeChange={onStageInteractionModeChange}
                    onBodyProportionsChange={onBodyProportionsChange}
                    onCharacterTransformChange={onCharacterTransformChange}
                    onResetCharacterTransform={onResetCharacterTransform}
                    parts={parts}
                    cameraMode={cameraMode}
                    cameraFov={cameraFov}
                    followActiveChar={followActiveChar}
                    autoCenterMode={autoCenterMode}
                    cameraPresets={cameraPresets}
                    camCreatorEnabled={camCreatorEnabled}
                    camCreatorMode={camCreatorMode}
                    camCreatorPlaying={camCreatorPlaying}
                    camKeyframes={camKeyframes}
                    hasVMDCamera={hasVMDCamera}
                    activeCameraVMD={activeCameraVMD}
                    vmdCameraAdapt={vmdCameraAdapt}
                    deviceOrientation={deviceOrientation}
                    viewportAspect={viewportAspect}
                    autoOrbit360={autoOrbit360}
                    showSkeleton={showSkeleton}
                    showAxes={showAxes}
                    eyeTracking={eyeTracking}
                    autoBlink={autoBlink}
                    lipSync={lipSync}
                    selectedBone={selectedBone}
                    boneOffset={boneOffset}
                    hasCopiedPose={hasCopiedPose}
                    morphValues={morphValues}
                    savedModels={savedModels}
                    hasSavedForActive={hasSavedForActive}
                    activeSaveKey={activeSaveKey}
                    saveStatus={saveStatus}
                    poseLocked={poseLocked}
                    morphsLocked={morphsLocked}
                    onTogglePoseLock={togglePoseLock}
                    onToggleMorphsLock={toggleMorphsLock}
                    onSaveModelChanges={onSaveModelChanges}
                    onExportPMX={onExportPMX}
                    onApplySavedChanges={onApplySavedChanges}
                    onDeleteSavedChanges={onDeleteSavedChanges}
                    onAddBuiltinModel={onAddBuiltinModel}
                    onUploadExtraModelFiles={onUploadExtraModelFiles}
                    onSelectCharacter={onSelectCharacter}
                    onCloneCharacter={onCloneCharacter}
                    onToggleCharacterVisible={onToggleCharacterVisible}
                    onRemoveCharacter={onRemoveCharacter}
                    onApplyFormation={onApplyFormation}
                    onTogglePart={onTogglePart}
                    onTogglePartKeyword={onTogglePartKeyword}
                    onRestoreAllParts={onRestoreAllParts}
                    onCameraModeChange={onCameraModeChange}
                    onCameraFovChange={onCameraFovChange}
                    onToggleFollowActiveChar={onToggleFollowActiveChar}
                    onCycleAutoCenterMode={onCycleAutoCenterMode}
                    onUpdateCameraPreset={onUpdateCameraPreset}
                    onCaptureCurrentAsPreset={onCaptureCurrentAsPreset}
                    onResetCameraPreset={onResetCameraPreset}
                    onToggleCamCreatorEnabled={onToggleCamCreatorEnabled}
                    onCamCreatorModeChange={onCamCreatorModeChange}
                    onToggleCamCreatorPlaying={onToggleCamCreatorPlaying}
                    onApplySimpleCamRecipe={onApplySimpleCamRecipe}
                    onApplySimpleCamChain={onApplySimpleCamChain}
                    onAddCamKeyframeAtNow={onAddCamKeyframeAtNow}
                    onUpdateCamKeyframeFromNow={onUpdateCamKeyframeFromNow}
                    onUpdateCamKeyframeFields={onUpdateCamKeyframeFields}
                    onDuplicateCamKeyframe={onDuplicateCamKeyframe}
                    onDeleteCamKeyframe={onDeleteCamKeyframe}
                    onClearCamKeyframes={onClearCamKeyframes}
                    onPreviewCamKeyframe={onPreviewCamKeyframe}
                    onFocusFace={onFocusFace}
                    onToggleAutoOrbit360={onToggleAutoOrbit360}
                    onSelectCameraPreset={onSelectCameraPreset}
                    onResetCamera={onResetCamera}
                    onUploadCameraVMD={onUploadCameraVMD}
                    onClearCameraVMD={onClearCameraVMD}
                    onVmdCameraAdaptChange={onVmdCameraAdaptChange}
                    onResetVmdCameraAdapt={onResetVmdCameraAdapt}
                    floorGrounding={floorGrounding}
                    onFloorGroundingChange={onFloorGroundingChange}
                    onResetFloorGrounding={onResetFloorGrounding}
                    onApplyPosePreset={onApplyPosePreset}
                    onMirrorPose={onMirrorPose}
                    onCopyPose={onCopyPose}
                    onPastePose={onPastePose}
                    onResetSingleBone={onResetSingleBone}
                    onResetPose={onResetPose}
                    onToggleSkeleton={onToggleSkeleton}
                    onToggleAxes={onToggleAxes}
                    onToggleEyeTracking={onToggleEyeTracking}
                    onToggleAutoBlink={onToggleAutoBlink}
                    onToggleLipSync={onToggleLipSync}
                    onSelectBone={onSelectBone}
                    onBoneOffsetChange={onBoneOffsetChange}
                    onMorphChange={onMorphChange}
                    onApplyMorphPreset={onApplyMorphPreset}
                    onOpenDiagnostics={onOpenDiagnostics}
                    showFreeViewHud={showFreeViewHud}
                    onToggleFreeViewHud={onToggleFreeViewHud}
                  />
                </div>
              )}

              {visitedTabs.physics && (
                <div className={activeTab === 'physics' ? 'block dock-tab-panel' : 'hidden'}>
                  <PhysicsTab
                    bhhPhysics={bhhPhysics}
                    onBhhPhysicsChange={onBhhPhysicsChange}
                    bhhCustomPresets={bhhCustomPresets}
                    onBhhCustomPresetsChange={onBhhCustomPresetsChange}
                    physicsFrozen={physicsFrozen}
                    onTogglePhysicsFrozen={onTogglePhysicsFrozen}
                    locked={physicsLocked}
                    onToggleLock={togglePhysicsLock}
                    onTriggerImpulse={onTriggerImpulse}
                    onExportVaultBackup={onExportVaultBackup}
                    onImportVaultBackup={onImportVaultBackup}
                    vaultUpdatedAt={vaultUpdatedAt}
                  />
                </div>
              )}

              {visitedTabs.shaders && (
                <div className={activeTab === 'shaders' ? 'block dock-tab-panel' : 'hidden'}>
                  <ShadersTab
                    shaderId={shaderId}
                    shaderParams={shaderParams}
                    backdrop={backdrop}
                    showGrid={showGrid}
                    showAxes={showAxes}
                    shadowsEnabled={shadowsEnabled}
                    fogEnabled={fogEnabled}
                    locked={shaderControlsLocked}
                    onToggleLock={toggleShaderLock}
                    onSelectShader={onSelectShader}
                    onShaderChange={onShaderChange}
                    onResetShader={onResetShader}
                    onBackdropChange={onBackdropChange}
                    onToggleGrid={onToggleGrid}
                    onToggleAxes={onToggleAxes}
                    onToggleShadows={onToggleShadows}
                    onToggleFog={onToggleFog}
                    advancedRender={props.advancedRender}
                    onAdvancedRenderChange={props.onAdvancedRenderChange}
                    materialSlots={props.materialSlots}
                    onMaterialSlotOverride={props.onMaterialSlotOverride}
                    onResetMaterialOverrides={props.onResetMaterialOverrides}
                    onAutoDetectMaterialRoles={props.onAutoDetectMaterialRoles}
                  />
                </div>
              )}

              {visitedTabs.rendering && (
                <div className={activeTab === 'rendering' ? 'block dock-tab-panel' : 'hidden'}>
                  <RenderingTab
                    resolutionPreset={props.resolutionPreset}
                    onResolutionPresetChange={props.onResolutionPresetChange}
                    customResolutionScale={customResolutionScale}
                    customTargetFps={customTargetFps}
                    onCustomResolutionChange={onCustomResolutionChange}
                    engineOptimizer={props.engineOptimizer}
                    onEngineOptimizerChange={props.onEngineOptimizerChange}
                    onResetEngineOptimizer={props.onResetEngineOptimizer}
                    helioFastPath={props.helioFastPath}
                    onHelioFastPathChange={props.onHelioFastPathChange}
                    onResetHelioFastPath={props.onResetHelioFastPath}
                    initialStats={props.initialStats}
                    latestStatsRef={props.latestStatsRef}
                    subscribeStats={props.subscribeStats}
                  />
                </div>
              )}

              {visitedTabs.builtin_stages && (
                <div className={activeTab === 'builtin_stages' ? 'block dock-tab-panel' : 'hidden'}>
                  <StagesTab
                    sectionMode="builtin"
                    config={props.stageConfig}
                    onChange={props.onStageConfigChange}
                    locked={shapeLocked}
                    onToggleLock={toggleShapeLock}
                    importedStageName={props.importedStageName}
                    importedStageVMDName={props.importedStageVMDName}
                    importedStageMorphs={props.importedStageMorphs}
                    importedStageStats={props.importedStageStats}
                    importedStageProps={props.importedStageProps}
                    activeStagePropId={props.activeStagePropId}
                    onSelectStageProp={props.onSelectStageProp}
                    onUploadStageFiles={props.onUploadStageFiles}
                    onClearStageProp={props.onClearStageProp}
                    onUploadStageVMD={props.onUploadStageVMD}
                    onClearStageVMD={props.onClearStageVMD}
                    onStageMorphChange={props.onStageMorphChange}
                    onResetStageMorphs={props.onResetStageMorphs}
                  />
                </div>
              )}

              {visitedTabs.custom_stages && (
                <div className={activeTab === 'custom_stages' ? 'block dock-tab-panel' : 'hidden'}>
                  <StagesTab
                    sectionMode="custom"
                    config={props.stageConfig}
                    onChange={props.onStageConfigChange}
                    locked={shapeLocked}
                    onToggleLock={toggleShapeLock}
                    stageImportMode={props.stageImportMode}
                    onStageImportModeChange={props.onStageImportModeChange}
                    loadedStageEntries={props.loadedStageEntries}
                    cachedAssets={cachedAssets}
                    onLoadCachedAsset={onLoadCachedAsset}
                    onDeleteCachedAsset={onDeleteCachedAsset}
                    importedStageName={props.importedStageName}
                    importedStageVMDName={props.importedStageVMDName}
                    importedStageMorphs={props.importedStageMorphs}
                    importedStageStats={props.importedStageStats}
                    importedStageProps={props.importedStageProps}
                    activeStagePropId={props.activeStagePropId}
                    onSelectStageProp={props.onSelectStageProp}
                    onUploadStageFiles={props.onUploadStageFiles}
                    onClearStageProp={props.onClearStageProp}
                    onUploadStageVMD={props.onUploadStageVMD}
                    onClearStageVMD={props.onClearStageVMD}
                    onStageMorphChange={props.onStageMorphChange}
                    onResetStageMorphs={props.onResetStageMorphs}
                  />
                </div>
              )}

              {visitedTabs.motion && (
                <div className={activeTab === 'motion' ? 'block dock-tab-panel' : 'hidden'}>
                  <MotionEditorTab
                    activeVMD={activeVMD}
                    onApplyEditedVMD={props.onApplyEditedVMD}
                    onClearVMD={onClearVMD}
                    smoothMotionEnabled={props.smoothMotionEnabled}
                    smoothMotionStrength={props.smoothMotionStrength}
                    onSmoothMotionChange={props.onSmoothMotionChange}
                  />
                </div>
              )}

              {visitedTabs.experimental && (
                <div className={activeTab === 'experimental' ? 'block dock-tab-panel' : 'hidden'}>
                  <ExperimentalTab
                    experimental={props.experimentalSettings}
                    onExperimentalChange={props.onExperimentalSettingsChange}
                    advancedRender={props.advancedRender}
                    onAdvancedRenderChange={props.onAdvancedRenderChange}
                    locked={physicsLocked}
                    onToggleLock={togglePhysicsLock}
                  />
                </div>
              )}

              {visitedTabs.ui && (
                <div className={activeTab === 'ui' ? 'block dock-tab-panel' : 'hidden'}>
                  <UiTab
                    uiSettings={uiSettings}
                    freeViewPlayer={props.freeViewPlayer}
                    showFreeViewHud={showFreeViewHud}
                    showFloatingFps={props.showFloatingFps}
                    locked={uiLocked}
                    onToggleLock={toggleUiLock}
                    onUiSettingsChange={onUiSettingsChange}
                    onResetUiSettings={onResetUiSettings}
                    onFreeViewPlayerChange={props.onFreeViewPlayerChange}
                    onResetFreeViewPlayer={props.onResetFreeViewPlayer}
                    onToggleFreeViewHud={onToggleFreeViewHud}
                    onToggleFloatingFps={props.onToggleFloatingFps}
                    onResetFloatingFpsPos={props.onResetFloatingFpsPos}
                  />
                </div>
              )}

              {visitedTabs.export && (
                <div className={activeTab === 'export' ? 'block dock-tab-panel' : 'hidden'}>
                  <ExportTab
                    exportQuality={exportQuality}
                    isRecording={isRecording}
                    recordingSeconds={recordingSeconds}
                    transparentSnapshot={transparentSnapshot}
                    exportStatus={exportStatus}
                    zipExportConfig={zipExportConfig}
                    onZipExportConfigChange={onZipExportConfigChange}
                    onResetZipExportConfig={onResetZipExportConfig}
                    onExportQualityChange={onExportQualityChange}
                    onToggleRecording={onToggleRecording}
                    onToggleTransparentSnapshot={onToggleTransparentSnapshot}
                    onCapturePNG={onCapturePNG}
                    onDownloadAPKBundle={onDownloadAPKBundle}
                    onDownloadSourceZip={onDownloadSourceZip}
                    onDownloadShadersPack={onDownloadShadersPack}
                    onDownloadStagesPack={onDownloadStagesPack}
                    onSaveAllSettingsNow={onSaveAllSettingsNow}
                    onExportSettingsBackup={onExportSettingsBackup}
                    onImportSettingsBackup={onImportSettingsBackup}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
});
