import {
  AutoCenterMode,
  AutoLoadResourcesSettings,
  BhhUnifiedCustomPreset,
  BhhUnifiedJiggleConfig,
  CameraPreset,
  CameraPresetConfig,
  CameraViewMode,
  CrowdSilhouetteConfig,
  CustomCameraKeyframe,
  DEFAULT_STAGE_PROPERTIES,
  DockTab,
  EffectTargetScope,
  ExperimentalBodyPart,
  ExperimentalSettings,
  FloorGroundingConfig,
  FreeViewPlayerConfig,
  FullStudioSettingsBackup,
  HelioFastPathConfig,
  LastUsedResourcesSnapshot,
  MobileEngineOptimizerConfig,
  KawaiiFloorFinish,
  KawaiiRingStyle,
  KawaiiTrimStyle,
  ModularAccentMetal,
  ModularCeilingStyle,
  ModularEnvMood,
  ModularParticleMotion,
  ModularStageVariant,
  ModularTrimStyle,
  ModularWallStyle,
  PerformanceMode,
  ResolutionPreset,
  ShaderId,
  ShaderParams,
  StageAdvancedConfig,
  StageAutoLuminousConfig,
  StageBackdrop,
  StageFloorPattern,
  StageFloorReflectionConfig,
  StageFloorShape,
  StageFloorType,
  StageParticleType,
  StagePropBillboardMode,
  StagePropTransformConfig,
  StageProperties,
  StudioAppSettings,
  UnifiedCustomPreset,
  UnifiedJiggleConfig,
  UserPhysicsVault,
  VideoExportQuality,
  Wiggle2CustomPreset,
  Wiggle2PhysicsConfig,
  ZipArchivePrefix,
  ZipExportConfig,
} from '../types';
import { clampNum, detectIsMobileRuntime } from './mmdCommon';
import {
  DEFAULT_CROWD_CONFIG,
  DEFAULT_EXPERIMENTAL_SETTINGS,
  DEFAULT_FLOOR_GROUNDING_CONFIG,
  DEFAULT_STAGE_ADVANCED_CONFIG,
  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG,
  DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG,
  DEFAULT_STAGE_PROP_CONFIG,
  sanitizeFloorGroundingConfig,
} from './StageThemes';
import { loadUserVaultRecord, saveUserVaultRecord } from './AssetCache';
import {
  CAMERA_PRESET_ORDER,
  DEFAULT_CAMERA_PRESETS,
  loadSavedCameraPresets,
  saveCameraPresets,
} from './CameraPresets';
import {
  createDefaultShaderSettingsMap,
  DEFAULT_PER_SHADER_PARAMS,
  SHADER_PRESETS,
} from './ShaderLibrary';
import {
  cloneBhhPartOverrides,
  DEFAULT_BHH_JIGGLE_CONFIG,
  loadSavedBhhCustomUnifiedPresets,
  loadSavedBhhUnifiedPhysics,
  sanitizeBhhUnifiedPhysicsConfig,
  saveBhhCustomUnifiedPresets,
  saveBhhUnifiedPhysics,
} from './bhh/BhhUnifiedJiggleEngine';
import {
  DEFAULT_FREE_VIEW_PLAYER_CONFIG,
  DEFAULT_UI_HUD_SETTINGS,
  sanitizeFreeViewPlayerConfig,
  sanitizeUiHudSettings,
} from './UiTheme';
import { DEFAULT_VMD_CAMERA_ADAPT_CONFIG, sanitizeVmdCameraAdaptConfig } from './VMDParser';
import {
  createDefaultAdvancedRenderConfig,
  sanitizeAdvancedRenderConfig,
} from './AdvancedRenderConfig';

const VAULT_LOCAL_KEY = 'mmd_studio_user_vault_v1';
const VAULT_IDB_RECORD_ID = 'physics_vault_v1';
const APP_SETTINGS_LOCAL_KEY = 'mmd_studio_app_settings_v1';
const APP_SETTINGS_IDB_RECORD_ID = 'studio_app_settings_v1';
const LAST_RESOURCES_LOCAL_KEY = 'mmd_studio_last_resources_v1';
const LAST_RESOURCES_IDB_RECORD_ID = 'last_resources_v1';

export const DEFAULT_AUTO_LOAD_SETTINGS: AutoLoadResourcesSettings = {
  enabled: true,
  autoLoadModels: true,
  modelLoadMode: 'replace',
  maxAutoModels:
    typeof window !== 'undefined' &&
    (window.innerWidth < 820 || /Android|Mobile|Mali|Helio/i.test(navigator.userAgent))
      ? 2
      : 3,
  autoLoadDanceVmd: true,
  autoLoadCameraVmd: true,
  autoLoadAudio: true,
  autoLoadStageProp: true,
  autoLoadStageVmd: true,
  autoPlayOnRestore: true,
  applySavedPoseOnRestore: true,
  startupDelayMs: 150,
  maxAssetSizeMb: 120,
  fastParallelLoad: false,
};

export const DEFAULT_ZIP_EXPORT_CONFIG: ZipExportConfig = {
  compressionLevel: 6,
  includeCompiledApkRoot: true,
  includeSourceFolder: true,
  includeAssets: true,
  includeDocs: true,
  includeServerFiles: true,
  includeStageShaders: true,
  customArchivePrefix: 'mmd-studio',
  timestampFilenames: true,
  platformMode: 'UNIX',
  preferLiveServerSource: true,
  autoExportCurrentSettings: true,
};

export const DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG: MobileEngineOptimizerConfig = {
  visibilitySleepEnabled: true,
  idleSleepEnabled: true,
  idleSleepDelayMs: 650,
  idleWakeFps: 0,
  postFxMinClampBypass: true,
  scopeMaskHalfRate: true,
  reflectorStrictThrottle: true,
  reflectorFrameSkip: 2,
  stageRaycastSkipFrames: 2,
  physicsFrameBudgetHz: 60,
  frustumCullingSmart: true,
  releaseTextureCanvasBacking: true,
  maxTextureDimMobile: 1024,
  shaderPrewarmOnLoad: true,
};

const IS_MOBILE_RUNTIME =
  typeof window !== 'undefined' &&
  (window.innerWidth < 820 || /Android|Mobile|Mali|Helio/i.test(navigator.userAgent));

export const DEFAULT_HELIO_FAST_PATH_CONFIG: HelioFastPathConfig = {
  enabled: true,
  characterFastShader: IS_MOBILE_RUNTIME,
  stageCpuSrgbPreconvert: true,
  stageFastLighting: IS_MOBILE_RUNTIME,
  autoLuminousDirectBypass: false,
  bloomMipScale: IS_MOBILE_RUNTIME ? 0.26 : 0.36,
  bloomFast3MipChain: IS_MOBILE_RUNTIME,
  mirrorFastShaderPass: true,
  mirrorHideParticlesAndFx: true,
  mirrorSingleTapBlur: IS_MOBILE_RUNTIME,
  suppressDuplicateOutlineMeshes: false,
  kawaiiOverdrawReduction: IS_MOBILE_RUNTIME,
  allowDynamicResOnCustomScale: true,
};

let hadLocalVaultOnBoot: boolean | null = null;
let hadLocalStudioOnBoot: boolean | null = null;

interface BakedSettingsWindowPayload {
  vault?: Partial<UserPhysicsVault>;
  studioSettings?: Partial<StudioAppSettings>;
  extras?: Record<string, string>;
}

function getBakedSettingsPayload(): BakedSettingsWindowPayload | null {
  if (typeof window === 'undefined') return null;
  const raw = (window as unknown as { __MMD_BAKED_SETTINGS__?: unknown }).__MMD_BAKED_SETTINGS__;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return raw as BakedSettingsWindowPayload;
}

export function loadSavedBhhEnginePhysics(): BhhUnifiedJiggleConfig {
  const saved = loadSavedBhhUnifiedPhysics();
  if (saved) return saved;
  const baked = getBakedSettingsPayload()?.vault?.bhhPhysics;
  if (baked && typeof baked === 'object') {
    return sanitizeBhhUnifiedPhysicsConfig(baked, DEFAULT_BHH_JIGGLE_CONFIG);
  }
  return {
    ...DEFAULT_BHH_JIGGLE_CONFIG,
    parts: cloneBhhPartOverrides(DEFAULT_BHH_JIGGLE_CONFIG.parts),
  };
}

export function loadCustomBhhEnginePresets(): BhhUnifiedCustomPreset[] {
  const saved = loadSavedBhhCustomUnifiedPresets();
  if (saved.length > 0) return saved;
  const baked = getBakedSettingsPayload()?.vault?.bhhCustomPresets;
  if (Array.isArray(baked)) {
    return baked
      .filter((item): item is BhhUnifiedCustomPreset => Boolean(item && item.id && item.name && item.config))
      .map((item) => ({
        ...item,
        config: sanitizeBhhUnifiedPhysicsConfig(item.config, DEFAULT_BHH_JIGGLE_CONFIG),
      }));
  }
  return [];
}

export function loadInitialUserVault(): UserPhysicsVault {
  const savedBhh = loadSavedBhhEnginePhysics();
  const savedBhhPresets = loadCustomBhhEnginePresets();
  try {
    const raw = localStorage.getItem(VAULT_LOCAL_KEY);
    if (hadLocalVaultOnBoot === null) {
      hadLocalVaultOnBoot = Boolean(raw);
    }
    if (!raw) {
      const bakedVault = getBakedSettingsPayload()?.vault;
      if (bakedVault && typeof bakedVault === 'object') {
        return normalizeVault(bakedVault, {
          version: 1,
          updatedAt: typeof bakedVault.updatedAt === 'number' ? bakedVault.updatedAt : Date.now(),
          bhhPhysics: savedBhh,
          bhhCustomPresets: savedBhhPresets,
        });
      }
      return {
        version: 1,
        updatedAt: Date.now(),
        bhhPhysics: savedBhh,
        bhhCustomPresets: savedBhhPresets,
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserPhysicsVault>;
    return normalizeVault(parsed, {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      bhhPhysics: savedBhh,
      bhhCustomPresets: savedBhhPresets,
    });
  } catch {
    if (hadLocalVaultOnBoot === null) hadLocalVaultOnBoot = false;
    const bakedVault = getBakedSettingsPayload()?.vault;
    if (bakedVault && typeof bakedVault === 'object') {
      return normalizeVault(bakedVault, {
        version: 1,
        updatedAt: typeof bakedVault.updatedAt === 'number' ? bakedVault.updatedAt : Date.now(),
        bhhPhysics: savedBhh,
        bhhCustomPresets: savedBhhPresets,
      });
    }
    return {
      version: 1,
      updatedAt: Date.now(),
      bhhPhysics: savedBhh,
      bhhCustomPresets: savedBhhPresets,
    };
  }
}

export function normalizeVault(
  raw: Partial<UserPhysicsVault>,
  fallback: UserPhysicsVault
): UserPhysicsVault {
  const bhhPhysics = raw.bhhPhysics
    ? sanitizeBhhUnifiedPhysicsConfig(raw.bhhPhysics, DEFAULT_BHH_JIGGLE_CONFIG)
    : sanitizeBhhUnifiedPhysicsConfig(fallback.bhhPhysics ?? DEFAULT_BHH_JIGGLE_CONFIG, DEFAULT_BHH_JIGGLE_CONFIG);

  const bhhCustomPresets = Array.isArray(raw.bhhCustomPresets)
    ? raw.bhhCustomPresets
        .filter((item): item is BhhUnifiedCustomPreset => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.config))
        .map((item) => ({
          ...item,
          config: sanitizeBhhUnifiedPhysicsConfig(item.config, DEFAULT_BHH_JIGGLE_CONFIG),
        }))
    : fallback.bhhCustomPresets ?? [];

  return {
    version: 1,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    bhhPhysics,
    bhhCustomPresets,
  };
}

let pendingVaultLocalTimer: number | null = null;
let pendingVaultIdbTimer: number | null = null;
let latestPendingVault: UserPhysicsVault | null = null;
let latestVaultForIdb: UserPhysicsVault | null = null;

function flushVaultLocal(vault: UserPhysicsVault): void {
  try {
    localStorage.setItem(VAULT_LOCAL_KEY, JSON.stringify(vault));
    if (vault.bhhPhysics) {
      saveBhhUnifiedPhysics(vault.bhhPhysics);
    }
    if (Array.isArray(vault.bhhCustomPresets)) {
      saveBhhCustomUnifiedPresets(vault.bhhCustomPresets);
    }
  } catch {
    // Ignore localStorage quota issues
  }
}

export function persistUserVault(vault: UserPhysicsVault, immediateIdb = false): void {
  ensureFlushListeners();
  const stamped: UserPhysicsVault = {
    ...vault,
    version: 1,
    updatedAt: vault.updatedAt || Date.now(),
  };

  latestPendingVault = stamped;
  latestVaultForIdb = stamped;

  if (pendingVaultLocalTimer !== null) {
    window.clearTimeout(pendingVaultLocalTimer);
    pendingVaultLocalTimer = null;
  }
  if (pendingVaultIdbTimer !== null) {
    window.clearTimeout(pendingVaultIdbTimer);
    pendingVaultIdbTimer = null;
  }

  if (immediateIdb) {
    flushVaultLocal(stamped);
    latestPendingVault = null;
    latestVaultForIdb = null;
    void saveUserVaultRecord(VAULT_IDB_RECORD_ID, stamped);
  } else {
    pendingVaultLocalTimer = window.setTimeout(() => {
      pendingVaultLocalTimer = null;
      if (latestPendingVault) {
        flushVaultLocal(latestPendingVault);
        latestPendingVault = null;
      }
    }, 500);
    pendingVaultIdbTimer = window.setTimeout(() => {
      pendingVaultIdbTimer = null;
      if (latestVaultForIdb) {
        const snap = latestVaultForIdb;
        latestVaultForIdb = null;
        void saveUserVaultRecord(VAULT_IDB_RECORD_ID, snap);
      }
    }, 1000);
  }
}

export async function hydrateUserVaultFromIDB(
  currentVault: UserPhysicsVault
): Promise<UserPhysicsVault | null> {
  const idbVault = await loadUserVaultRecord<Partial<UserPhysicsVault>>(VAULT_IDB_RECORD_ID);
  if (!idbVault || typeof idbVault !== 'object') {
    // Seed IndexedDB copy immediately from localStorage so future browser updates cannot lose it
    void saveUserVaultRecord(VAULT_IDB_RECORD_ID, currentVault);
    return null;
  }
  const normalizedIdb = normalizeVault(idbVault, currentVault);
  // Restore from IndexedDB if boot localStorage had no vault record or IDB copy is strictly newer
  let hasLocalVault = hadLocalVaultOnBoot ?? false;
  if (hadLocalVaultOnBoot === null) {
    try {
      hasLocalVault = Boolean(localStorage.getItem(VAULT_LOCAL_KEY));
    } catch {
      hasLocalVault = false;
    }
  }

  if (!hasLocalVault || normalizedIdb.updatedAt > currentVault.updatedAt + 500) {
    flushVaultLocal(normalizedIdb);
    return normalizedIdb;
  }
  return null;
}

export function exportFullVaultBackupJson(vault: UserPhysicsVault): string {
  return JSON.stringify(
    {
      app: 'MMD Studio Physics Vault',
      exportedAt: new Date().toISOString(),
      ...vault,
    },
    null,
    2
  );
}

export function parseFullVaultBackupJson(
  rawText: string,
  fallback: UserPhysicsVault
): UserPhysicsVault {
  const parsed = JSON.parse(rawText) as Partial<UserPhysicsVault>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup file is not a valid JSON object.');
  }
  const normalized = normalizeVault(parsed, fallback);
  normalized.updatedAt = Date.now();
  return normalized;
}

const VALID_SHADER_IDS = new Set<ShaderId>(SHADER_PRESETS.map((s) => s.id));
const VALID_BACKDROPS = new Set<StageBackdrop>([
  'idol_concert',
  'cyberpunk_arena',
  'sakura_shrine',
  'obsidian',
  'studio_grid',
  'midnight_cyclorama',
  'transparent_dark',
  'vanilla_normal',
  'sakura_dream',
  'butterfly_fairy',
  'crystal_prism',
  'aurora_borealis',
  'sunset_idol',
  'midnight_galaxy',
  'nothing_at_all',
  'neon_light',
]);
const VALID_STAGE_FLOOR_PATTERNS = new Set<StageFloorPattern>([
  'clean',
  'grid',
  'hearts',
  'stars',
  'petals',
  'rays',
]);
const VALID_KAWAII_FLOOR_FINISHES = new Set<KawaiiFloorFinish>([
  'pearl',
  'marble',
  'satin',
  'velvet_dark',
  'frosted_grid',
]);
const VALID_KAWAII_RING_STYLES = new Set<KawaiiRingStyle>([
  'double_halo',
  'minimal_hairline',
  'stepped_dais',
  'none',
]);
const VALID_KAWAII_TRIM_STYLES = new Set<KawaiiTrimStyle>([
  'silk_minimal',
  'celestial_aura',
  'ember_groove',
  'off',
]);
const VALID_WALL_STYLES = new Set<ModularWallStyle>([
  'frosted_glass',
  'fluted_panels',
  'open_pillars',
  'solid_matte',
]);
const VALID_CEILING_STYLES = new Set<ModularCeilingStyle>([
  'canopy_oculus',
  'ring_truss',
  'solid_soft',
  'ribbed_dome',
]);
const VALID_MODULAR_TRIM_STYLES = new Set<ModularTrimStyle>([
  'minimal_hairline',
  'luminous_glow',
  'champagne_metal',
  'off',
]);
const VALID_ACCENT_METALS = new Set<ModularAccentMetal>([
  'silver',
  'champagne_gold',
  'rose_gold',
  'obsidian',
]);
const VALID_ENV_MOODS = new Set<ModularEnvMood>([
  'midnight',
  'pearl_studio',
  'warm_champagne',
  'twilight_rose',
  'velvet_indigo',
  'emerald_glass',
]);
const VALID_PARTICLE_MOTIONS = new Set<ModularParticleMotion>(['rise', 'float', 'fall']);

const VALID_DOCK_TABS = new Set<DockTab>([
  'import',
  'resource_editor',
  'builtin_stages',
  'custom_stages',
  'physics',
  'motion',
  'shaders',
  'rendering',
  'export',
  'experimental',
  'ui',
]);

const VALID_EXPORT_QUALITIES = new Set<VideoExportQuality>([
  'mobile_720p_60',
  'native_60',
  'lite_30',
  'hd_1080p_60',
  'hd_1080p_30',
  'hd_720p_30',
  'native_30',
]);

const VALID_RESOLUTIONS = new Set<ResolutionPreset>([
  'custom',
  '1080p_60',
  '1080p_30',
  '720p_60',
  '720p_30',
  'native_60',
  'native_30',
  'true_native_25',
  'true_native_30',
  'true_native_35',
  'true_native_40',
  'true_native_45',
  'true_native_60',
]);

const VALID_FLOOR_SHAPES = new Set<StageFloorShape>(['square', 'triangle', 'circle', 'hexagon', 'octagon']);
const VALID_FLOOR_TYPES = new Set<StageFloorType>([
  'office',
  'mosaic',
  'white',
  'grid',
  'mirror',
  'marble',
  'slate',
  'pearl',
]);
const VALID_MODULAR_VARIANTS = new Set<ModularStageVariant>([
  'classic_room',
  'neon_catwalk',
  'halo_arena',
  'prism_shrine',
  'skydeck_monolith',
]);
const VALID_PARTICLES = new Set<StageParticleType>(['love', 'sakura', 'ice', 'fire', 'star', 'ember', 'bubble']);
const VALID_EFFECT_SCOPES = new Set<EffectTargetScope>(['scene', 'model', 'body_part', 'stage_floor']);
const VALID_BODY_PARTS = new Set<ExperimentalBodyPart>(['all', 'chest', 'ass', 'thighs', 'head']);

function sanitizeHexColor(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : fallback;
}

export const STUDIO_SETTINGS_SCHEMA_VERSION = 34;

export function migrateLegacyShaderId(rawId: unknown): ShaderId | null {
  if (typeof rawId !== 'string' || !rawId.trim()) return null;
  return rawId.trim() === 'wet_clearcoat' ? 'wet_clearcoat' : 'unified_mmd';
}

export function createDefaultStudioAppSettings(): StudioAppSettings {
  return {
    version: STUDIO_SETTINGS_SCHEMA_VERSION,
    updatedAt: Date.now(),
    shaderId: 'unified_mmd',
    shaderSettings: createDefaultShaderSettingsMap(),
    backdrop: 'obsidian',
    showGrid: true,
    showAxes: false,
    shadowsEnabled: false,
    fogEnabled: true,
    physicsFrozen: false,
    cameraMode: 'free360',
    cameraFov: 40,
    followActiveChar: false,
    autoCenterMode: 'active',
    autoOrbit360: false,
    cameraPresets: loadSavedCameraPresets(),
    camKeyframes: [],
    vmdCameraAdapt: { ...DEFAULT_VMD_CAMERA_ADAPT_CONFIG },
    floorGrounding: { ...DEFAULT_FLOOR_GROUNDING_CONFIG },
    perfMode: 'helio_60fps',
    audioVolume: 0.85,
    audioMuted: false,
    audioOffset: 0,
    lipSync: false,
    studioBeatEnabled: false,
    eyeTracking: true,
    autoBlink: true,
    exportQuality: 'mobile_720p_60',
    transparentSnapshot: false,
    showFreeViewHud: true,
    showFloatingPause: true,
    activeTab: 'resource_editor',
    dockCollapsed: false,
    playbackSpeed: 1.0,
    loopPlayback: true,
    uiSettings: { ...DEFAULT_UI_HUD_SETTINGS },
    stageConfig: { ...DEFAULT_STAGE_ADVANCED_CONFIG },
    crowdConfig: { ...DEFAULT_CROWD_CONFIG, enabled: false },
    experimentalSettings: { ...DEFAULT_EXPERIMENTAL_SETTINGS },
    resolutionPreset: 'custom',
    customResolutionScale:
      typeof window !== 'undefined' &&
      (window.innerWidth < 820 || /Android|Mobile|Mali|Helio/i.test(navigator.userAgent))
        ? 0.75
        : 1.0,
    customTargetFps: 60,
    autoLoadSettings: { ...DEFAULT_AUTO_LOAD_SETTINGS },
    advancedRender: createDefaultAdvancedRenderConfig(),
    zipExportConfig: { ...DEFAULT_ZIP_EXPORT_CONFIG },
    freeViewPlayer: { ...DEFAULT_FREE_VIEW_PLAYER_CONFIG },
    engineOptimizer: { ...DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG },
    helioFastPath: { ...DEFAULT_HELIO_FAST_PATH_CONFIG },
  };
}

const VALID_ZIP_PREFIXES = new Set<ZipArchivePrefix>([
  'mmd-studio',
  'mmd-mobile',
  'mmd-release',
  'mmd-backup',
]);

export function sanitizeZipExportConfig(
  raw: unknown,
  fallback: ZipExportConfig = DEFAULT_ZIP_EXPORT_CONFIG
): ZipExportConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const inc = raw as Partial<ZipExportConfig>;
  return {
    compressionLevel: Math.round(clampNum(inc.compressionLevel, 0, 9, fallback.compressionLevel)),
    includeCompiledApkRoot:
      typeof inc.includeCompiledApkRoot === 'boolean'
        ? inc.includeCompiledApkRoot
        : fallback.includeCompiledApkRoot,
    includeSourceFolder:
      typeof inc.includeSourceFolder === 'boolean'
        ? inc.includeSourceFolder
        : fallback.includeSourceFolder,
    includeAssets:
      typeof inc.includeAssets === 'boolean' ? inc.includeAssets : fallback.includeAssets,
    includeDocs:
      typeof inc.includeDocs === 'boolean' ? inc.includeDocs : fallback.includeDocs,
    includeServerFiles:
      typeof inc.includeServerFiles === 'boolean'
        ? inc.includeServerFiles
        : fallback.includeServerFiles,
    includeStageShaders:
      typeof inc.includeStageShaders === 'boolean'
        ? inc.includeStageShaders
        : fallback.includeStageShaders,
    customArchivePrefix:
      typeof inc.customArchivePrefix === 'string' && VALID_ZIP_PREFIXES.has(inc.customArchivePrefix as ZipArchivePrefix)
        ? (inc.customArchivePrefix as ZipArchivePrefix)
        : fallback.customArchivePrefix,
    timestampFilenames:
      typeof inc.timestampFilenames === 'boolean'
        ? inc.timestampFilenames
        : fallback.timestampFilenames,
    platformMode: inc.platformMode === 'DOS' || inc.platformMode === 'UNIX' ? inc.platformMode : fallback.platformMode,
    preferLiveServerSource:
      typeof inc.preferLiveServerSource === 'boolean'
        ? inc.preferLiveServerSource
        : fallback.preferLiveServerSource,
    autoExportCurrentSettings:
      typeof inc.autoExportCurrentSettings === 'boolean'
        ? inc.autoExportCurrentSettings
        : fallback.autoExportCurrentSettings,
  };
}

export function sanitizeMobileEngineOptimizerConfig(
  raw: unknown,
  fallback: MobileEngineOptimizerConfig = DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG
): MobileEngineOptimizerConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const inc = raw as Partial<MobileEngineOptimizerConfig>;
  const validTexDim = [256, 512, 768, 1024, 1536, 2048];
  const rawTexDim = clampNum(inc.maxTextureDimMobile, 256, 2048, fallback.maxTextureDimMobile);
  let snappedTexDim = fallback.maxTextureDimMobile;
  let bestDiff = Infinity;
  for (const d of validTexDim) {
    const diff = Math.abs(d - rawTexDim);
    if (diff < bestDiff) {
      bestDiff = diff;
      snappedTexDim = d;
    }
  }
  return {
    visibilitySleepEnabled:
      typeof inc.visibilitySleepEnabled === 'boolean'
        ? inc.visibilitySleepEnabled
        : fallback.visibilitySleepEnabled,
    idleSleepEnabled:
      typeof inc.idleSleepEnabled === 'boolean' ? inc.idleSleepEnabled : fallback.idleSleepEnabled,
    idleSleepDelayMs: Math.round(clampNum(inc.idleSleepDelayMs, 150, 3000, fallback.idleSleepDelayMs)),
    idleWakeFps: Math.round(clampNum(inc.idleWakeFps, 0, 15, fallback.idleWakeFps)),
    postFxMinClampBypass:
      typeof inc.postFxMinClampBypass === 'boolean'
        ? inc.postFxMinClampBypass
        : fallback.postFxMinClampBypass,
    scopeMaskHalfRate:
      typeof inc.scopeMaskHalfRate === 'boolean' ? inc.scopeMaskHalfRate : fallback.scopeMaskHalfRate,
    reflectorStrictThrottle:
      typeof inc.reflectorStrictThrottle === 'boolean'
        ? inc.reflectorStrictThrottle
        : fallback.reflectorStrictThrottle,
    reflectorFrameSkip: Math.round(clampNum(inc.reflectorFrameSkip, 1, 6, fallback.reflectorFrameSkip)),
    stageRaycastSkipFrames: Math.round(
      clampNum(inc.stageRaycastSkipFrames, 1, 4, fallback.stageRaycastSkipFrames)
    ),
    physicsFrameBudgetHz: Math.round(
      clampNum(inc.physicsFrameBudgetHz, 30, 120, fallback.physicsFrameBudgetHz)
    ),
    frustumCullingSmart:
      typeof inc.frustumCullingSmart === 'boolean'
        ? inc.frustumCullingSmart
        : fallback.frustumCullingSmart,
    releaseTextureCanvasBacking:
      typeof inc.releaseTextureCanvasBacking === 'boolean'
        ? inc.releaseTextureCanvasBacking
        : fallback.releaseTextureCanvasBacking,
    maxTextureDimMobile: snappedTexDim,
    shaderPrewarmOnLoad:
      typeof inc.shaderPrewarmOnLoad === 'boolean'
        ? inc.shaderPrewarmOnLoad
        : fallback.shaderPrewarmOnLoad,
  };
}

export function sanitizeHelioFastPathConfig(
  raw: unknown,
  fallback: HelioFastPathConfig = DEFAULT_HELIO_FAST_PATH_CONFIG
): HelioFastPathConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const inc = raw as Partial<HelioFastPathConfig>;
  return {
    enabled: typeof inc.enabled === 'boolean' ? inc.enabled : fallback.enabled,
    characterFastShader:
      typeof inc.characterFastShader === 'boolean'
        ? inc.characterFastShader
        : fallback.characterFastShader,
    stageCpuSrgbPreconvert:
      typeof inc.stageCpuSrgbPreconvert === 'boolean'
        ? inc.stageCpuSrgbPreconvert
        : fallback.stageCpuSrgbPreconvert,
    stageFastLighting:
      typeof inc.stageFastLighting === 'boolean'
        ? inc.stageFastLighting
        : fallback.stageFastLighting,
    autoLuminousDirectBypass:
      typeof inc.autoLuminousDirectBypass === 'boolean'
        ? inc.autoLuminousDirectBypass
        : fallback.autoLuminousDirectBypass,
    bloomMipScale: Number(clampNum(inc.bloomMipScale, 0.18, 0.50, fallback.bloomMipScale).toFixed(2)),
    bloomFast3MipChain:
      typeof inc.bloomFast3MipChain === 'boolean'
        ? inc.bloomFast3MipChain
        : fallback.bloomFast3MipChain,
    mirrorFastShaderPass:
      typeof inc.mirrorFastShaderPass === 'boolean'
        ? inc.mirrorFastShaderPass
        : fallback.mirrorFastShaderPass,
    mirrorHideParticlesAndFx:
      typeof inc.mirrorHideParticlesAndFx === 'boolean'
        ? inc.mirrorHideParticlesAndFx
        : fallback.mirrorHideParticlesAndFx,
    mirrorSingleTapBlur:
      typeof inc.mirrorSingleTapBlur === 'boolean'
        ? inc.mirrorSingleTapBlur
        : fallback.mirrorSingleTapBlur,
    suppressDuplicateOutlineMeshes:
      typeof inc.suppressDuplicateOutlineMeshes === 'boolean'
        ? inc.suppressDuplicateOutlineMeshes
        : fallback.suppressDuplicateOutlineMeshes,
    kawaiiOverdrawReduction:
      typeof inc.kawaiiOverdrawReduction === 'boolean'
        ? inc.kawaiiOverdrawReduction
        : fallback.kawaiiOverdrawReduction,
    allowDynamicResOnCustomScale:
      typeof inc.allowDynamicResOnCustomScale === 'boolean'
        ? inc.allowDynamicResOnCustomScale
        : fallback.allowDynamicResOnCustomScale,
  };
}

export function sanitizeAutoLoadSettings(
  raw: unknown,
  fallback: AutoLoadResourcesSettings = DEFAULT_AUTO_LOAD_SETTINGS
): AutoLoadResourcesSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const inc = raw as Partial<AutoLoadResourcesSettings>;
  return {
    enabled: typeof inc.enabled === 'boolean' ? inc.enabled : fallback.enabled,
    autoLoadModels: typeof inc.autoLoadModels === 'boolean' ? inc.autoLoadModels : fallback.autoLoadModels,
    modelLoadMode: inc.modelLoadMode === 'add' || inc.modelLoadMode === 'replace' ? inc.modelLoadMode : fallback.modelLoadMode,
    maxAutoModels: Math.round(clampNum(inc.maxAutoModels, 1, 4, fallback.maxAutoModels)),
    autoLoadDanceVmd: typeof inc.autoLoadDanceVmd === 'boolean' ? inc.autoLoadDanceVmd : fallback.autoLoadDanceVmd,
    autoLoadCameraVmd: typeof inc.autoLoadCameraVmd === 'boolean' ? inc.autoLoadCameraVmd : fallback.autoLoadCameraVmd,
    autoLoadAudio: typeof inc.autoLoadAudio === 'boolean' ? inc.autoLoadAudio : fallback.autoLoadAudio,
    autoLoadStageProp: typeof inc.autoLoadStageProp === 'boolean' ? inc.autoLoadStageProp : fallback.autoLoadStageProp,
    autoLoadStageVmd: typeof inc.autoLoadStageVmd === 'boolean' ? inc.autoLoadStageVmd : fallback.autoLoadStageVmd,
    autoPlayOnRestore: typeof inc.autoPlayOnRestore === 'boolean' ? inc.autoPlayOnRestore : fallback.autoPlayOnRestore,
    applySavedPoseOnRestore:
      typeof inc.applySavedPoseOnRestore === 'boolean'
        ? inc.applySavedPoseOnRestore
        : fallback.applySavedPoseOnRestore,
    startupDelayMs: Math.round(clampNum(inc.startupDelayMs, 0, 2000, fallback.startupDelayMs)),
    maxAssetSizeMb: Math.round(clampNum(inc.maxAssetSizeMb, 10, 300, fallback.maxAssetSizeMb)),
    fastParallelLoad: typeof inc.fastParallelLoad === 'boolean' ? inc.fastParallelLoad : fallback.fastParallelLoad,
  };
}

export function normalizeStudioAppSettings(
  raw: Partial<StudioAppSettings>,
  fallback: StudioAppSettings
): StudioAppSettings {
  const migratedId = migrateLegacyShaderId(raw.shaderId);
  const shaderId: ShaderId =
    migratedId && VALID_SHADER_IDS.has(migratedId)
      ? migratedId
      : fallback.shaderId;

  // Preserve & migrate existing user shader values cleanly across schema updates
  const shaderSettings = createDefaultShaderSettingsMap();
  const rawMap = raw.shaderSettings as Record<string, Partial<ShaderParams> | undefined> | undefined;
  for (const preset of SHADER_PRESETS) {
    const id = preset.id;
    const base = fallback.shaderSettings[id] ?? DEFAULT_PER_SHADER_PARAMS[id];
    const incoming = rawMap?.[id];
    if (incoming && typeof incoming === 'object') {
      const cleaned: ShaderParams = { ...base };
      (Object.keys(DEFAULT_PER_SHADER_PARAMS[id]) as (keyof ShaderParams)[]).forEach((k) => {
        const v = incoming[k];
        if (
          k === 'keyLightTint' ||
          k === 'animeOutlineTint' ||
          k === 'skinToneTint' ||
          k === 'toonShadowColor' ||
          k === 'outlineColor' ||
          k === 'sweatTintColor'
        ) {
          if (typeof v === 'string' && v.trim()) (cleaned[k] as string) = v.trim();
        } else if (k === 'matcapStyle') {
          if (
            v === 'soft_studio' ||
            v === 'anime_pearl' ||
            v === 'satin_silk' ||
            v === 'metallic_chrome' ||
            v === 'model_sphere'
          ) {
            cleaned.matcapStyle = v;
          }
        } else if (k === 'outlineEnabled') {
          if (typeof v === 'boolean') cleaned.outlineEnabled = v;
        } else if (typeof v === 'number' && Number.isFinite(v)) {
          (cleaned[k] as number) = v;
        }
      });
      shaderSettings[id] = cleaned;
    } else {
      shaderSettings[id] = { ...base };
    }
  }

  const backdrop: StageBackdrop =
    typeof raw.backdrop === 'string' && VALID_BACKDROPS.has(raw.backdrop as StageBackdrop)
      ? (raw.backdrop as StageBackdrop)
      : fallback.backdrop;

  const cameraMode: CameraViewMode =
    raw.cameraMode === 'free360' || raw.cameraMode === 'vmd' || raw.cameraMode === 'walk'
      ? raw.cameraMode
      : fallback.cameraMode;
  const autoCenterMode: AutoCenterMode =
    raw.autoCenterMode === 'off' || raw.autoCenterMode === 'active' || raw.autoCenterMode === 'all'
      ? raw.autoCenterMode
      : fallback.autoCenterMode;
  const perfMode: PerformanceMode =
    raw.perfMode === 'helio_60fps' || raw.perfMode === 'native_max' ? raw.perfMode : fallback.perfMode;
  const exportQuality: VideoExportQuality =
    typeof raw.exportQuality === 'string' && VALID_EXPORT_QUALITIES.has(raw.exportQuality as VideoExportQuality)
      ? (raw.exportQuality as VideoExportQuality)
      : fallback.exportQuality;

  const cameraPresets = {} as Record<CameraPreset, CameraPresetConfig>;
  for (const id of CAMERA_PRESET_ORDER) {
    const fbPreset = fallback.cameraPresets[id] ?? DEFAULT_CAMERA_PRESETS[id];
    const inc = raw.cameraPresets?.[id];
    cameraPresets[id] =
      inc && typeof inc === 'object'
        ? {
            ...fbPreset,
            yawDeg: clampNum(inc.yawDeg, -180, 180, fbPreset.yawDeg),
            pitchDeg: clampNum(inc.pitchDeg, -88, 88, fbPreset.pitchDeg),
            distance: clampNum(inc.distance, 0.35, 7.0, fbPreset.distance),
            targetYFrac: clampNum(inc.targetYFrac, -0.2, 1.3, fbPreset.targetYFrac),
            targetOffsetX: clampNum(inc.targetOffsetX, -1.5, 1.5, fbPreset.targetOffsetX),
            fov: clampNum(inc.fov, 16, 85, fbPreset.fov),
          }
        : { ...fbPreset };
  }

  const camKeyframes: CustomCameraKeyframe[] = Array.isArray(raw.camKeyframes)
    ? raw.camKeyframes.filter(
        (k) =>
          k &&
          typeof k.id === 'string' &&
          typeof k.frame === 'number' &&
          typeof k.yawDeg === 'number' &&
          typeof k.distance === 'number'
      )
    : fallback.camKeyframes;

  const fbStage = fallback.stageConfig ?? DEFAULT_STAGE_ADVANCED_CONFIG;
  const fbKawaii = fbStage.kawaiiProperties ?? DEFAULT_STAGE_PROPERTIES;
  const incStage = raw.stageConfig;
  const incKawaii = incStage?.kawaiiProperties;
  const kawaiiProperties: StageProperties =
    incKawaii && typeof incKawaii === 'object'
      ? {
          floorAmbient: clampNum(incKawaii.floorAmbient, 0.03, 0.55, fbKawaii.floorAmbient),
          spotlightIntensity: clampNum(incKawaii.spotlightIntensity, 0, 2.2, fbKawaii.spotlightIntensity),
          neonGlow: clampNum(incKawaii.neonGlow, 0, 2.2, fbKawaii.neonGlow),
          skyBrightness: clampNum(incKawaii.skyBrightness, 0, 2.0, fbKawaii.skyBrightness),
          skyRotationSpeed: clampNum(incKawaii.skyRotationSpeed, 0, 2.0, fbKawaii.skyRotationSpeed),
          particleDensity: clampNum(incKawaii.particleDensity, 0, 1.0, fbKawaii.particleDensity),
          particleSpeed: clampNum(incKawaii.particleSpeed, 0.1, 2.5, fbKawaii.particleSpeed),
          particleSize: clampNum(incKawaii.particleSize, 0.4, 2.4, fbKawaii.particleSize),
          fogDensity: clampNum(incKawaii.fogDensity, 0, 1.5, fbKawaii.fogDensity),
          fogSpeed: clampNum(incKawaii.fogSpeed, 0, 2.5, fbKawaii.fogSpeed),
          stageScale: clampNum(incKawaii.stageScale, 0.75, 1.35, fbKawaii.stageScale),
          propsVisible: typeof incKawaii.propsVisible === 'boolean' ? incKawaii.propsVisible : fbKawaii.propsVisible,
          lampsVisible:
            typeof incKawaii.lampsVisible === 'boolean'
              ? incKawaii.lampsVisible
              : (fbKawaii.lampsVisible ?? true),
          benchesVisible:
            typeof incKawaii.benchesVisible === 'boolean'
              ? incKawaii.benchesVisible
              : (fbKawaii.benchesVisible ?? true),
          daisVisible:
            typeof incKawaii.daisVisible === 'boolean'
              ? incKawaii.daisVisible
              : (fbKawaii.daisVisible ?? true),
          showCelestialMoon:
            typeof incKawaii.showCelestialMoon === 'boolean'
              ? incKawaii.showCelestialMoon
              : (fbKawaii.showCelestialMoon ?? true),
          floorPattern: VALID_STAGE_FLOOR_PATTERNS.has(incKawaii.floorPattern)
            ? incKawaii.floorPattern
            : fbKawaii.floorPattern,
          floorFinish:
            typeof incKawaii.floorFinish === 'string' &&
            VALID_KAWAII_FLOOR_FINISHES.has(incKawaii.floorFinish as KawaiiFloorFinish)
              ? (incKawaii.floorFinish as KawaiiFloorFinish)
              : (fbKawaii.floorFinish ?? 'pearl'),
          ringStyle:
            typeof incKawaii.ringStyle === 'string' &&
            VALID_KAWAII_RING_STYLES.has(incKawaii.ringStyle as KawaiiRingStyle)
              ? (incKawaii.ringStyle as KawaiiRingStyle)
              : (fbKawaii.ringStyle ?? 'double_halo'),
          trimStyle:
            typeof incKawaii.trimStyle === 'string' &&
            VALID_KAWAII_TRIM_STYLES.has(incKawaii.trimStyle as KawaiiTrimStyle)
              ? (incKawaii.trimStyle as KawaiiTrimStyle)
              : (fbKawaii.trimStyle ?? 'silk_minimal'),
          customTintEnabled:
            typeof incKawaii.customTintEnabled === 'boolean'
              ? incKawaii.customTintEnabled
              : fbKawaii.customTintEnabled,
          customNeonColor: sanitizeHexColor(incKawaii.customNeonColor, fbKawaii.customNeonColor),
          secondaryTintEnabled:
            typeof incKawaii.secondaryTintEnabled === 'boolean'
              ? incKawaii.secondaryTintEnabled
              : Boolean(fbKawaii.secondaryTintEnabled),
          secondaryNeonColor: sanitizeHexColor(
            incKawaii.secondaryNeonColor,
            fbKawaii.secondaryNeonColor ?? '#c4b5fd'
          ),
          floorTintEnabled:
            typeof incKawaii.floorTintEnabled === 'boolean'
              ? incKawaii.floorTintEnabled
              : Boolean(fbKawaii.floorTintEnabled),
          floorCustomColor: sanitizeHexColor(
            incKawaii.floorCustomColor,
            fbKawaii.floorCustomColor ?? '#f5dbe8'
          ),
          skyTintEnabled:
            typeof incKawaii.skyTintEnabled === 'boolean'
              ? incKawaii.skyTintEnabled
              : Boolean(fbKawaii.skyTintEnabled),
          skyCustomTopColor: sanitizeHexColor(
            incKawaii.skyCustomTopColor,
            fbKawaii.skyCustomTopColor ?? '#0e0918'
          ),
          skyCustomHorizonColor: sanitizeHexColor(
            incKawaii.skyCustomHorizonColor,
            fbKawaii.skyCustomHorizonColor ?? '#3a1b33'
          ),
          keyLightWarmth: clampNum(incKawaii.keyLightWarmth, 0, 1, fbKawaii.keyLightWarmth ?? 0.55),
          moodPresetId:
            typeof incKawaii.moodPresetId === 'string' ? incKawaii.moodPresetId : fbKawaii.moodPresetId,
          outlineGrooveEnabled:
            typeof incKawaii.outlineGrooveEnabled === 'boolean'
              ? incKawaii.outlineGrooveEnabled
              : fbKawaii.outlineGrooveEnabled,
          outlineGrooveSpeed: clampNum(incKawaii.outlineGrooveSpeed, 0, 3.0, fbKawaii.outlineGrooveSpeed),
          outlineGrooveDensity: clampNum(incKawaii.outlineGrooveDensity, 0.1, 1.5, fbKawaii.outlineGrooveDensity),
          outlineGrooveSize: clampNum(incKawaii.outlineGrooveSize, 0.35, 2.4, fbKawaii.outlineGrooveSize),
          outlineGrooveBloom: clampNum(incKawaii.outlineGrooveBloom, 0, 2.5, fbKawaii.outlineGrooveBloom),
          outlineGrooveFireMix: clampNum(incKawaii.outlineGrooveFireMix, 0, 1.0, fbKawaii.outlineGrooveFireMix),
        }
      : { ...fbKawaii };

  const fbAL = fbStage.stageAutoLuminous ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG;
  const incAL = incStage?.stageAutoLuminous;
  const stageAutoLuminous: StageAutoLuminousConfig =
    incAL && typeof incAL === 'object'
      ? {
          enabled: typeof incAL.enabled === 'boolean' ? incAL.enabled : fbAL.enabled,
          intensity: clampNum(incAL.intensity, 0, 5.0, fbAL.intensity),
          powerThreshold: clampNum(incAL.powerThreshold, 10, 150, fbAL.powerThreshold),
          powerCurve: clampNum(incAL.powerCurve, 0.4, 2.5, fbAL.powerCurve),
          saturation: clampNum(incAL.saturation, 0.5, 2.0, fbAL.saturation),
          ambientBoost: clampNum(incAL.ambientBoost, 0, 2.5, fbAL.ambientBoost),
          diffuseTintMix: clampNum(incAL.diffuseTintMix, 0, 1.5, fbAL.diffuseTintMix),
          sphereMapStrength: clampNum(incAL.sphereMapStrength, 0, 2.0, fbAL.sphereMapStrength),
          toonShadowLift: clampNum(incAL.toonShadowLift, 0, 1.0, fbAL.toonShadowLift),
          stageExposure: clampNum(incAL.stageExposure, 0.3, 2.5, fbAL.stageExposure),
          stageMorphSpeed: clampNum(incAL.stageMorphSpeed, 0.25, 3.0, fbAL.stageMorphSpeed),
          vmdLightStrength: clampNum(incAL.vmdLightStrength, 0, 2.0, fbAL.vmdLightStrength),
          stageShadowReceive:
            typeof incAL.stageShadowReceive === 'boolean' ? incAL.stageShadowReceive : fbAL.stageShadowReceive,
          fallbackNeonDetect:
            typeof incAL.fallbackNeonDetect === 'boolean' ? incAL.fallbackNeonDetect : fbAL.fallbackNeonDetect,
          stageScale: clampNum(incAL.stageScale, 0.25, 2.5, fbAL.stageScale),
          stageOffsetY: clampNum(incAL.stageOffsetY, -3.0, 3.0, fbAL.stageOffsetY),
          preserveOriginalColors:
            typeof incAL.preserveOriginalColors === 'boolean'
              ? incAL.preserveOriginalColors
              : fbAL.preserveOriginalColors,
          neutralLightBalance: clampNum(incAL.neutralLightBalance, 0, 1.5, fbAL.neutralLightBalance),
          xEmissiveFidelity: clampNum(incAL.xEmissiveFidelity, 0, 1.5, fbAL.xEmissiveFidelity),
          doubleSidedStage:
            typeof incAL.doubleSidedStage === 'boolean'
              ? incAL.doubleSidedStage
              : fbAL.doubleSidedStage,
          stageColorSaturation: clampNum(incAL.stageColorSaturation, 0.5, 2.2, fbAL.stageColorSaturation),
          stageContrast: clampNum(incAL.stageContrast, 0.7, 1.65, fbAL.stageContrast),
          neonAmplifier: clampNum(incAL.neonAmplifier, 0.0, 4.0, fbAL.neonAmplifier),
          antiWhitePreserve: clampNum(incAL.antiWhitePreserve, 0.0, 1.0, fbAL.antiWhitePreserve),
          stageBloomBoost: clampNum(incAL.stageBloomBoost, 0.0, 3.5, fbAL.stageBloomBoost),
          stageBloomSpread: clampNum(incAL.stageBloomSpread, 0.1, 1.5, fbAL.stageBloomSpread),
          allowSkyOverlay:
            typeof incAL.allowSkyOverlay === 'boolean' ? incAL.allowSkyOverlay : fbAL.allowSkyOverlay,
          allowParticleOverlay:
            typeof incAL.allowParticleOverlay === 'boolean'
              ? incAL.allowParticleOverlay
              : fbAL.allowParticleOverlay,
          allowFloorFogOverlay:
            typeof incAL.allowFloorFogOverlay === 'boolean'
              ? incAL.allowFloorFogOverlay
              : fbAL.allowFloorFogOverlay,
          autoGroundStairs:
            typeof incAL.autoGroundStairs === 'boolean' ? incAL.autoGroundStairs : fbAL.autoGroundStairs,
          stairMaxClimb: clampNum(incAL.stairMaxClimb, 0.2, 4.0, fbAL.stairMaxClimb),
          stairStepSmoothness: clampNum(incAL.stairStepSmoothness, 2.0, 35.0, fbAL.stairStepSmoothness),
          objectLuminousEnabled:
            typeof incAL.objectLuminousEnabled === 'boolean'
              ? incAL.objectLuminousEnabled
              : Boolean(fbAL.objectLuminousEnabled),
          objectLuminousIntensity: clampNum(
            incAL.objectLuminousIntensity,
            0.0,
            3.0,
            fbAL.objectLuminousIntensity ?? 0.95
          ),
          objectLuminousThreshold: clampNum(
            incAL.objectLuminousThreshold,
            0.0,
            0.9,
            fbAL.objectLuminousThreshold ?? 0.08
          ),
          objectLuminousSaturation: clampNum(
            incAL.objectLuminousSaturation,
            0.5,
            2.5,
            fbAL.objectLuminousSaturation ?? 1.28
          ),
          objectLuminousTarget:
            incAL.objectLuminousTarget === 'selected_prop' ? 'selected_prop' : 'stage',
        }
      : { ...fbAL };

  const fbFR = fbStage.floorReflection ?? DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG;
  const incFR = incStage?.floorReflection;
  const floorReflection: StageFloorReflectionConfig =
    incFR && typeof incFR === 'object'
      ? {
          enabled: typeof incFR.enabled === 'boolean' ? incFR.enabled : fbFR.enabled,
          opacity: clampNum(incFR.opacity, 0.05, 0.95, fbFR.opacity),
          fresnelPower: clampNum(incFR.fresnelPower, 0.0, 4.0, fbFR.fresnelPower),
          heightFade: clampNum(incFR.heightFade, 0.3, 6.0, fbFR.heightFade),
          blurRadius: clampNum(incFR.blurRadius, 0.0, 2.5, fbFR.blurRadius),
          tintColor: sanitizeHexColor(incFR.tintColor, fbFR.tintColor),
          brightness: clampNum(incFR.brightness, 0.3, 2.0, fbFR.brightness),
          saturation: clampNum(incFR.saturation, 0.0, 2.0, fbFR.saturation),
          floorOffsetY: clampNum(incFR.floorOffsetY, -0.25, 0.25, fbFR.floorOffsetY),
          autoMatchStageFloor:
            typeof incFR.autoMatchStageFloor === 'boolean'
              ? incFR.autoMatchStageFloor
              : fbFR.autoMatchStageFloor,
          reflectionRadius: clampNum(incFR.reflectionRadius, 3.0, 28.0, fbFR.reflectionRadius),
          edgeFeather: clampNum(incFR.edgeFeather, 0.02, 0.85, fbFR.edgeFeather),
          resolutionScale: clampNum(incFR.resolutionScale, 0.2, 1.0, fbFR.resolutionScale),
          halfRateMobile:
            typeof incFR.halfRateMobile === 'boolean' ? incFR.halfRateMobile : fbFR.halfRateMobile,
          hideMirrorProxyQuads:
            typeof incFR.hideMirrorProxyQuads === 'boolean'
              ? incFR.hideMirrorProxyQuads
              : fbFR.hideMirrorProxyQuads,
        }
      : { ...fbFR };

  const fbSP = fbStage.stagePropTransform ?? DEFAULT_STAGE_PROP_CONFIG;
  const incSP = incStage?.stagePropTransform;
  const VALID_BILLBOARD_MODES = new Set<StagePropBillboardMode>(['fixed', 'cylinder_yaw', 'spherical']);
  const stagePropTransform: StagePropTransformConfig =
    incSP && typeof incSP === 'object'
      ? {
          elevationY: clampNum(incSP.elevationY, -20.0, 50.0, fbSP.elevationY),
          scale: clampNum(incSP.scale, 0.1, 30.0, fbSP.scale),
          scaleX: clampNum(incSP.scaleX, 0.1, 30.0, fbSP.scaleX),
          scaleY: clampNum(incSP.scaleY, 0.1, 30.0, fbSP.scaleY),
          scaleZ: clampNum(incSP.scaleZ, 0.1, 30.0, fbSP.scaleZ),
          offsetX: clampNum(incSP.offsetX, -50.0, 50.0, fbSP.offsetX),
          offsetZ: clampNum(incSP.offsetZ, -50.0, 50.0, fbSP.offsetZ),
          rotationY: clampNum(incSP.rotationY, -180, 180, fbSP.rotationY),
          rotationX: clampNum(incSP.rotationX, -90, 90, fbSP.rotationX),
          rotationZ: clampNum(incSP.rotationZ, -180, 180, fbSP.rotationZ),
          billboardMode: VALID_BILLBOARD_MODES.has(incSP.billboardMode) ? incSP.billboardMode : fbSP.billboardMode,
          emissiveBoost: clampNum(incSP.emissiveBoost, 0.0, 5.0, fbSP.emissiveBoost),
          doubleSided: typeof incSP.doubleSided === 'boolean' ? incSP.doubleSided : fbSP.doubleSided,
          opacity: clampNum(incSP.opacity, 0.05, 1.0, fbSP.opacity),
        }
      : { ...fbSP };

  const stageConfig: StageAdvancedConfig =
    incStage && typeof incStage === 'object'
      ? {
          stageMode:
            incStage.stageMode === 'modular' || incStage.stageMode === 'kawaii360'
              ? incStage.stageMode
              : (fbStage.stageMode ?? 'kawaii360'),
          modularVariant:
            typeof incStage.modularVariant === 'string' &&
            VALID_MODULAR_VARIANTS.has(incStage.modularVariant as ModularStageVariant)
              ? (incStage.modularVariant as ModularStageVariant)
              : (fbStage.modularVariant ?? 'classic_room'),
          kawaiiBackdrop:
            typeof incStage.kawaiiBackdrop === 'string' && VALID_BACKDROPS.has(incStage.kawaiiBackdrop)
              ? incStage.kawaiiBackdrop
              : (fbStage.kawaiiBackdrop ?? 'vanilla_normal'),
          kawaiiFloorFog:
            typeof incStage.kawaiiFloorFog === 'boolean'
              ? incStage.kawaiiFloorFog
              : (fbStage.kawaiiFloorFog ?? true),
          kawaiiProperties,
          stageAutoLuminous,
          floorReflection,
          stagePropTransform,
          tvScreenMode:
            incStage.tvScreenMode === 'original' || incStage.tvScreenMode === 'live'
              ? incStage.tvScreenMode
              : (fbStage.tvScreenMode ?? 'live'),
          tvScreenFit:
            incStage.tvScreenFit === 'stretch' || incStage.tvScreenFit === 'cover'
              ? incStage.tvScreenFit
              : (fbStage.tvScreenFit ?? 'cover'),
          floorEnabled: typeof incStage.floorEnabled === 'boolean' ? incStage.floorEnabled : fbStage.floorEnabled,
          ceilingEnabled: typeof incStage.ceilingEnabled === 'boolean' ? incStage.ceilingEnabled : fbStage.ceilingEnabled,
          wallEnabled: typeof incStage.wallEnabled === 'boolean' ? incStage.wallEnabled : fbStage.wallEnabled,
          floorShape: VALID_FLOOR_SHAPES.has(incStage.floorShape) ? incStage.floorShape : fbStage.floorShape,
          floorType: VALID_FLOOR_TYPES.has(incStage.floorType) ? incStage.floorType : fbStage.floorType,
          floorSize: clampNum(incStage.floorSize, 4, 24, fbStage.floorSize),
          wallHeight: clampNum(incStage.wallHeight, 2, 10, fbStage.wallHeight),
          ceilingHeight: clampNum(incStage.ceilingHeight, 2.5, 10, fbStage.ceilingHeight),
          wallOpacity: clampNum(incStage.wallOpacity, 0.05, 1.0, fbStage.wallOpacity),
          ceilingOpacity: clampNum(incStage.ceilingOpacity, 0.05, 1.0, fbStage.ceilingOpacity),
          reflectiveReflection: clampNum(incStage.reflectiveReflection, 0, 1.0, fbStage.reflectiveReflection),
          neonOutlines: typeof incStage.neonOutlines === 'boolean' ? incStage.neonOutlines : fbStage.neonOutlines,
          outlineIntensity: clampNum(incStage.outlineIntensity, 0.1, 3.0, fbStage.outlineIntensity),
          grooveFog: typeof incStage.grooveFog === 'boolean' ? incStage.grooveFog : fbStage.grooveFog,
          fogDensity: clampNum(incStage.fogDensity, 0, 2.0, fbStage.fogDensity),
          themeIndex: Math.round(clampNum(incStage.themeIndex, 0, 99, fbStage.themeIndex)),
          customColorsEnabled:
            typeof incStage.customColorsEnabled === 'boolean'
              ? incStage.customColorsEnabled
              : fbStage.customColorsEnabled,
          primaryColor: sanitizeHexColor(incStage.primaryColor, fbStage.primaryColor),
          secondaryColor: sanitizeHexColor(incStage.secondaryColor, fbStage.secondaryColor),
          floorColor: sanitizeHexColor(incStage.floorColor, fbStage.floorColor),
          fogColor: sanitizeHexColor(incStage.fogColor, fbStage.fogColor),
          wallColor: sanitizeHexColor(incStage.wallColor, fbStage.wallColor ?? '#1b1d28'),
          wallStyle:
            typeof incStage.wallStyle === 'string' &&
            VALID_WALL_STYLES.has(incStage.wallStyle as ModularWallStyle)
              ? (incStage.wallStyle as ModularWallStyle)
              : (fbStage.wallStyle ?? 'fluted_panels'),
          ceilingStyle:
            typeof incStage.ceilingStyle === 'string' &&
            VALID_CEILING_STYLES.has(incStage.ceilingStyle as ModularCeilingStyle)
              ? (incStage.ceilingStyle as ModularCeilingStyle)
              : (fbStage.ceilingStyle ?? 'canopy_oculus'),
          trimStyle:
            typeof incStage.trimStyle === 'string' &&
            VALID_MODULAR_TRIM_STYLES.has(incStage.trimStyle as ModularTrimStyle)
              ? (incStage.trimStyle as ModularTrimStyle)
              : (fbStage.trimStyle ?? 'minimal_hairline'),
          accentMetal:
            typeof incStage.accentMetal === 'string' &&
            VALID_ACCENT_METALS.has(incStage.accentMetal as ModularAccentMetal)
              ? (incStage.accentMetal as ModularAccentMetal)
              : (fbStage.accentMetal ?? 'champagne_gold'),
          envMood:
            typeof incStage.envMood === 'string' &&
            VALID_ENV_MOODS.has(incStage.envMood as ModularEnvMood)
              ? (incStage.envMood as ModularEnvMood)
              : (fbStage.envMood ?? 'midnight'),
          plinthEnabled:
            typeof incStage.plinthEnabled === 'boolean'
              ? incStage.plinthEnabled
              : (fbStage.plinthEnabled ?? true),
          plinthRadius: clampNum(incStage.plinthRadius, 1.0, 4.0, fbStage.plinthRadius ?? 2.0),
          plinthHeight: clampNum(incStage.plinthHeight, 0.03, 0.35, fbStage.plinthHeight ?? 0.08),
          particleMotion:
            typeof incStage.particleMotion === 'string' &&
            VALID_PARTICLE_MOTIONS.has(incStage.particleMotion as ModularParticleMotion)
              ? (incStage.particleMotion as ModularParticleMotion)
              : (fbStage.particleMotion ?? 'float'),
          particleTypeOverride:
            incStage.particleTypeOverride === 'auto' || VALID_PARTICLES.has(incStage.particleTypeOverride)
              ? incStage.particleTypeOverride
              : fbStage.particleTypeOverride,
          particleSize: clampNum(incStage.particleSize, 0.3, 3.0, fbStage.particleSize),
          particleSpeed: clampNum(incStage.particleSpeed, 0.2, 3.0, fbStage.particleSpeed),
          particleGlow: clampNum(incStage.particleGlow, 0.2, 3.5, fbStage.particleGlow),
          particleCount: Math.round(clampNum(incStage.particleCount, 12, 240, fbStage.particleCount)),
        }
      : { ...fbStage };

  const fbCrowd = fallback.crowdConfig ?? DEFAULT_CROWD_CONFIG;
  const incCrowd = raw.crowdConfig;
  const crowdConfig: CrowdSilhouetteConfig =
    incCrowd && typeof incCrowd === 'object'
      ? {
          enabled: typeof incCrowd.enabled === 'boolean' ? incCrowd.enabled : fbCrowd.enabled,
          outlineNeonOnly:
            typeof incCrowd.outlineNeonOnly === 'boolean' ? incCrowd.outlineNeonOnly : fbCrowd.outlineNeonOnly,
          backgroundOpacity: clampNum(incCrowd.backgroundOpacity, 0, 1.0, fbCrowd.backgroundOpacity),
          count: Math.round(clampNum(incCrowd.count, 4, 64, fbCrowd.count)),
          cheerSpeed: clampNum(incCrowd.cheerSpeed, 0.3, 3.0, fbCrowd.cheerSpeed),
        }
      : { ...fbCrowd };

  const isPreV6Schema = typeof raw.version !== 'number' || raw.version < 6;
  const fbExp = fallback.experimentalSettings ?? DEFAULT_EXPERIMENTAL_SETTINGS;
  const incExp = raw.experimentalSettings;
  const hadUntouchedOldBloomDefaults =
    isPreV6Schema &&
    incExp &&
    typeof incExp === 'object' &&
    Math.abs((incExp.bloomIntensity ?? 0.45) - 0.45) < 0.001 &&
    Math.abs((incExp.bloomRadius ?? 0.45) - 0.45) < 0.001 &&
    Math.abs((incExp.bloomThreshold ?? 0.65) - 0.65) < 0.001;

  const experimentalSettings: ExperimentalSettings =
    incExp && typeof incExp === 'object'
      ? {
          bloomEnabled: typeof incExp.bloomEnabled === 'boolean' ? incExp.bloomEnabled : fbExp.bloomEnabled,
          bloomIntensity: hadUntouchedOldBloomDefaults
            ? fbExp.bloomIntensity
            : clampNum(incExp.bloomIntensity, 0.05, 2.5, fbExp.bloomIntensity),
          bloomRadius: hadUntouchedOldBloomDefaults
            ? fbExp.bloomRadius
            : clampNum(incExp.bloomRadius, 0.05, 1.2, fbExp.bloomRadius),
          bloomThreshold: hadUntouchedOldBloomDefaults
            ? fbExp.bloomThreshold
            : clampNum(incExp.bloomThreshold, 0.05, 0.98, fbExp.bloomThreshold),
          bloomSoftKnee: clampNum(incExp.bloomSoftKnee, 0, 1.0, fbExp.bloomSoftKnee),
          bloomClamp: clampNum(incExp.bloomClamp, 0.5, 5.0, fbExp.bloomClamp),
          bloomSaturation: clampNum(incExp.bloomSaturation, 0.2, 2.2, fbExp.bloomSaturation),
          bloomScatterMix: clampNum(incExp.bloomScatterMix, 0, 1.0, fbExp.bloomScatterMix),
          bloomFloorReaction: clampNum(incExp.bloomFloorReaction, 0, 2.5, fbExp.bloomFloorReaction),
          bloomModelPreserve: clampNum(incExp.bloomModelPreserve, 0, 1.0, fbExp.bloomModelPreserve),
          bloomTintMix: clampNum(incExp.bloomTintMix, 0, 1.0, fbExp.bloomTintMix),
          bloomTint: sanitizeHexColor(incExp.bloomTint, fbExp.bloomTint),
          bloomTarget: VALID_EFFECT_SCOPES.has(incExp.bloomTarget) ? incExp.bloomTarget : fbExp.bloomTarget,
          bloomBodyPart:
            incExp.bloomBodyPart && VALID_BODY_PARTS.has(incExp.bloomBodyPart)
              ? incExp.bloomBodyPart
              : (fbExp.bloomBodyPart ?? 'all'),
          motionBlurEnabled:
            typeof incExp.motionBlurEnabled === 'boolean' ? incExp.motionBlurEnabled : fbExp.motionBlurEnabled,
          motionBlurStrength: clampNum(incExp.motionBlurStrength, 0.05, 2.5, fbExp.motionBlurStrength),
          motionBlurTarget: VALID_EFFECT_SCOPES.has(incExp.motionBlurTarget)
            ? incExp.motionBlurTarget
            : fbExp.motionBlurTarget,
          motionBlurBodyPart:
            incExp.motionBlurBodyPart && VALID_BODY_PARTS.has(incExp.motionBlurBodyPart)
              ? incExp.motionBlurBodyPart
              : (fbExp.motionBlurBodyPart ?? 'all'),
          motionBlurModelReact: clampNum(incExp.motionBlurModelReact, 0, 3.0, fbExp.motionBlurModelReact),
          motionBlurCameraReact: clampNum(incExp.motionBlurCameraReact, 0, 2.0, fbExp.motionBlurCameraReact),
          motionBlurShutterAngle: clampNum(incExp.motionBlurShutterAngle, 0, 1.0, fbExp.motionBlurShutterAngle),
          motionBlurTrailBleed: clampNum(incExp.motionBlurTrailBleed, 0, 1.0, fbExp.motionBlurTrailBleed),
          motionBlurMaxRadius: clampNum(incExp.motionBlurMaxRadius, 0.008, 0.08, fbExp.motionBlurMaxRadius),
          motionBlurThreshold: clampNum(incExp.motionBlurThreshold, 0, 0.015, fbExp.motionBlurThreshold),
          motionBlurLimbFalloff: clampNum(incExp.motionBlurLimbFalloff, 0.1, 0.65, fbExp.motionBlurLimbFalloff),
          motionBlurTrailFade: clampNum(incExp.motionBlurTrailFade, 0, 1.0, fbExp.motionBlurTrailFade),
          motionBlurEdgeProtect: clampNum(incExp.motionBlurEdgeProtect, 0, 1.0, fbExp.motionBlurEdgeProtect),
          motionBlurSamples: Math.round(clampNum(incExp.motionBlurSamples, 4, 8, fbExp.motionBlurSamples)),
        }
      : { ...fbExp };

  const isMobileViewport = detectIsMobileRuntime();
  const isPreV16Mobile =
    (typeof raw.version !== 'number' || raw.version < 16) && isMobileViewport;

  let resolutionPreset: ResolutionPreset =
    typeof raw.resolutionPreset === 'string' && VALID_RESOLUTIONS.has(raw.resolutionPreset as ResolutionPreset)
      ? (raw.resolutionPreset as ResolutionPreset)
      : (fallback.resolutionPreset ?? 'custom');

  let customResolutionScale = clampNum(raw.customResolutionScale, 0.08, 3.0, fallback.customResolutionScale ?? 0.85);
  let customTargetFps = Math.round(clampNum(raw.customTargetFps, 15, 120, fallback.customTargetFps ?? 60));

  if (!resolutionPreset.startsWith('true_native_') && resolutionPreset !== 'custom') {
    if (resolutionPreset === '720p_30' || resolutionPreset === '720p_60') {
      customResolutionScale = 0.65;
    } else if (resolutionPreset === '1080p_30' || resolutionPreset === '1080p_60' || resolutionPreset === 'native_30') {
      customResolutionScale = 0.85;
    } else if (resolutionPreset === 'native_60') {
      customResolutionScale = 1.0;
    }
    customTargetFps = resolutionPreset.endsWith('_30') ? 30 : 60;
    resolutionPreset = 'custom';
  }
  if (isPreV16Mobile && customTargetFps === 30) {
    customTargetFps = 60;
  }

  const rawTab: string = typeof raw.activeTab === 'string' ? raw.activeTab : '';
  const migratedTab: DockTab =
    rawTab === 'model_editor' || rawTab === 'editor'
      ? 'resource_editor'
      : rawTab === 'stages'
        ? 'builtin_stages'
        : VALID_DOCK_TABS.has(rawTab as DockTab)
          ? (rawTab as DockTab)
          : (fallback.activeTab ?? 'resource_editor');

  let advancedRender = sanitizeAdvancedRenderConfig(
    raw.advancedRender,
    fallback.advancedRender ?? createDefaultAdvancedRenderConfig()
  );
  const isPreV21 = typeof raw.version !== 'number' || raw.version < 21;
  if (isPreV21 && advancedRender.quality.presetId === 'balanced_mobile') {
    advancedRender = {
      ...advancedRender,
      quality: {
        ...advancedRender.quality,
        dynamicResTargetFps: 60,
        dynamicResMinScale: Math.min(advancedRender.quality.dynamicResMinScale, 0.55),
        maxAnisotropy: 1,
        postFxPrecision: 'fast_rgba8',
      },
    };
  }
  const isPreV27 = typeof raw.version !== 'number' || raw.version < 27;
  if (isPreV27) {
    advancedRender = {
      ...advancedRender,
      lighting: {
        ...advancedRender.lighting,
        rimEnabled: false,
        rimIntensity: 0.0,
      },
      skin: {
        ...advancedRender.skin,
        fresnelIntensity: 0.0,
      },
      hair: {
        ...advancedRender.hair,
        fresnelRimIntensity: 0.0,
      },
      toon: {
        ...advancedRender.toon,
        rimIntensity: 0.0,
      },
    };
    if (shaderSettings.unified_mmd) {
      shaderSettings.unified_mmd = {
        ...shaderSettings.unified_mmd,
        rimIntensity: 0.0,
        animeRimGlow: 0.0,
        hairRim: 0.0,
        matcapStrength: 0.0,
      };
    }
  }
  const isPreV28 = typeof raw.version !== 'number' || raw.version < 28;
  if (isPreV28) {
    advancedRender = {
      ...advancedRender,
      toon: {
        ...advancedRender.toon,
        outlineEnabled: true,
        outlineWidth: 0.85,
        outlineOpacity: 0.90,
        outlineSoftness: 0.35,
        outlineColor: '#24192b',
      },
      lighting: {
        ...advancedRender.lighting,
        rimEnabled: false,
        rimIntensity: 0.0,
      },
      skin: {
        ...advancedRender.skin,
        fresnelIntensity: 0.0,
      },
      hair: {
        ...advancedRender.hair,
        fresnelRimIntensity: 0.0,
      },
    };
    shaderSettings.unified_mmd = {
      ...DEFAULT_PER_SHADER_PARAMS.unified_mmd,
      saturation: shaderSettings.unified_mmd?.saturation ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.saturation,
      contrast: shaderSettings.unified_mmd?.contrast ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.contrast,
      exposure: shaderSettings.unified_mmd?.exposure ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.exposure,
      lightAzimuth: shaderSettings.unified_mmd?.lightAzimuth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightAzimuth,
      lightElevation: shaderSettings.unified_mmd?.lightElevation ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightElevation,
      keyLightTint: shaderSettings.unified_mmd?.keyLightTint ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.keyLightTint,
      hairRim: 0.0,
      matcapStrength: 0.0,
      outlineEnabled: true,
    };
  }
  const isPreV29 = typeof raw.version !== 'number' || raw.version < 29;
  if (isPreV29) {
    if (advancedRender.lighting.presetId === 'studio_three_point' && (advancedRender.lighting.keyColor || '').toLowerCase() === '#fff8f0') {
      advancedRender = {
        ...advancedRender,
        lighting: {
          ...advancedRender.lighting,
          keyIntensity: 1.18,
          keyColor: '#ffffff',
          fillIntensity: 0.40,
          fillColor: '#e4eeff',
        },
      };
    }
    if (advancedRender.colorGrading.colorPresetId === 'natural' && advancedRender.colorGrading.exposure >= 1.03) {
      advancedRender = {
        ...advancedRender,
        colorGrading: {
          ...advancedRender.colorGrading,
          exposure: 0.96,
        },
      };
    }
    const prevUni = shaderSettings.unified_mmd;
    shaderSettings.unified_mmd = {
      ...DEFAULT_PER_SHADER_PARAMS.unified_mmd,
      lightAzimuth: prevUni?.lightAzimuth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightAzimuth,
      lightElevation: prevUni?.lightElevation ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightElevation,
      outlineEnabled: prevUni?.outlineEnabled ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineEnabled,
      outlineWidth: prevUni?.outlineWidth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineWidth,
      outlineOpacity: prevUni?.outlineOpacity ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineOpacity,
      outlineSoftness: prevUni?.outlineSoftness ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineSoftness,
      outlineColor: prevUni?.outlineColor ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineColor,
      skinWet: prevUni?.skinWet ?? 0.0,
      skinClearcoat: prevUni?.skinClearcoat ?? 0.0,
      hairRim: 0.0,
      matcapStrength: 0.0,
    };
  }
  const isPreV30 = typeof raw.version !== 'number' || raw.version < 30;
  if (isPreV30) {
    advancedRender = {
      ...advancedRender,
      lighting: {
        ...advancedRender.lighting,
        rimEnabled: false,
        rimIntensity: 0.0,
        hdrEnvEnabled: false,
        hdrEnvIntensity: 0.0,
      },
      skin: {
        ...advancedRender.skin,
        fresnelIntensity: 0.0,
      },
      hair: {
        ...advancedRender.hair,
        fresnelRimIntensity: 0.0,
      },
      toon: {
        ...advancedRender.toon,
        rimIntensity: 0.0,
      },
      wetCoat: {
        ...advancedRender.wetCoat,
        fresnelReflections: 0.0,
      },
    };
    if (shaderSettings.unified_mmd) {
      shaderSettings.unified_mmd = {
        ...shaderSettings.unified_mmd,
        rimIntensity: 0.0,
        animeRimGlow: 0.0,
        hairRim: 0.0,
        fabricSheen: 0.0,
      };
    }
  }
  const isPreV31 = typeof raw.version !== 'number' || raw.version < 31;
  if (isPreV31) {
    const prevUni = shaderSettings.unified_mmd;
    shaderSettings.unified_mmd = {
      ...DEFAULT_PER_SHADER_PARAMS.unified_mmd,
      lightAzimuth: prevUni?.lightAzimuth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightAzimuth,
      lightElevation: prevUni?.lightElevation ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightElevation,
      keyLightTint: prevUni?.keyLightTint ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.keyLightTint,
      outlineEnabled: prevUni?.outlineEnabled ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineEnabled,
      outlineWidth: prevUni?.outlineWidth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineWidth,
      outlineOpacity: prevUni?.outlineOpacity ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineOpacity,
      outlineSoftness: prevUni?.outlineSoftness ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineSoftness,
      outlineColor: prevUni?.outlineColor ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineColor,
      celShading: prevUni?.celShading ?? 0.0,
      matcapStrength: prevUni?.matcapStrength ?? 0.0,
      skinWet: prevUni?.skinWet ?? 0.0,
      skinClearcoat: prevUni?.skinClearcoat ?? 0.0,
      skinToneStrength: prevUni?.skinToneStrength ?? 0.0,
    };
  }
  const isPreV32 = typeof raw.version !== 'number' || raw.version < 32;
  if (isPreV32) {
    const prevUni = shaderSettings.unified_mmd;
    shaderSettings.unified_mmd = {
      ...DEFAULT_PER_SHADER_PARAMS.unified_mmd,
      lightAzimuth: prevUni?.lightAzimuth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightAzimuth,
      lightElevation: prevUni?.lightElevation ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.lightElevation,
      keyLightTint: prevUni?.keyLightTint ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.keyLightTint,
      outlineEnabled: prevUni?.outlineEnabled ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineEnabled,
      outlineWidth: prevUni?.outlineWidth ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineWidth,
      outlineOpacity: prevUni?.outlineOpacity ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineOpacity,
      outlineSoftness: prevUni?.outlineSoftness ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineSoftness,
      outlineColor: prevUni?.outlineColor ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd.outlineColor,
      celShading: prevUni?.celShading ?? 0.0,
      matcapStrength: prevUni?.matcapStrength ?? 0.0,
      skinWet: prevUni?.skinWet ?? 0.0,
      skinClearcoat: prevUni?.skinClearcoat ?? 0.0,
      skinToneStrength: prevUni?.skinToneStrength ?? 0.0,
      metallic: DEFAULT_PER_SHADER_PARAMS.unified_mmd.metallic,
      metalAnisotropy: DEFAULT_PER_SHADER_PARAMS.unified_mmd.metalAnisotropy,
      metalChromeDepth: DEFAULT_PER_SHADER_PARAMS.unified_mmd.metalChromeDepth,
      glossiness: DEFAULT_PER_SHADER_PARAMS.unified_mmd.glossiness,
      specularIntensity: DEFAULT_PER_SHADER_PARAMS.unified_mmd.specularIntensity,
    };
  }
  const isPreV20 = typeof raw.version !== 'number' || raw.version < 20;
  let migratedStageConfig = stageConfig;
  if (isPreV20) {
    migratedStageConfig = {
      ...migratedStageConfig,
      stagePropTransform: { ...DEFAULT_STAGE_PROP_CONFIG },
    };
  }
  const isPreV33 = typeof raw.version !== 'number' || raw.version < 33;
  if (isPreV33) {
    const al = migratedStageConfig.stageAutoLuminous;
    if (al) {
      const nextAl = { ...al };
      if (Math.abs(nextAl.intensity - 1.35) < 0.02) nextAl.intensity = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.intensity;
      if (Math.abs(nextAl.saturation - 1.18) < 0.02) nextAl.saturation = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.saturation;
      if (Math.abs(nextAl.ambientBoost - 1.0) < 0.02) nextAl.ambientBoost = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.ambientBoost;
      if (Math.abs(nextAl.toonShadowLift - 0.12) < 0.01) nextAl.toonShadowLift = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.toonShadowLift;
      if (Math.abs((nextAl.stageColorSaturation ?? 1.05) - 1.05) < 0.02) {
        nextAl.stageColorSaturation = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageColorSaturation;
      }
      if (Math.abs((nextAl.stageContrast ?? 1.0) - 1.0) < 0.02) {
        nextAl.stageContrast = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageContrast;
      }
      if (Math.abs((nextAl.neonAmplifier ?? 1.15) - 1.15) < 0.02) {
        nextAl.neonAmplifier = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.neonAmplifier;
      }
      if (Math.abs((nextAl.stageBloomBoost ?? 1.0) - 1.0) < 0.02) {
        nextAl.stageBloomBoost = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageBloomBoost;
      }
      if (Math.abs((nextAl.stageBloomSpread ?? 0.68) - 0.68) < 0.02) {
        nextAl.stageBloomSpread = DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageBloomSpread;
      }
      migratedStageConfig = { ...migratedStageConfig, stageAutoLuminous: nextAl };
    }
    const fr = migratedStageConfig.floorReflection;
    if (fr) {
      const nextFr = { ...fr };
      if (IS_MOBILE_RUNTIME && !nextFr.enabled) {
        nextFr.enabled = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.enabled;
      }
      if (Math.abs(nextFr.opacity - 0.36) < 0.02) nextFr.opacity = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.opacity;
      if (Math.abs(nextFr.fresnelPower - 1.35) < 0.02) nextFr.fresnelPower = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.fresnelPower;
      if (Math.abs(nextFr.heightFade - 1.65) < 0.05) nextFr.heightFade = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.heightFade;
      if (Math.abs(nextFr.blurRadius - 0.65) < 0.02) nextFr.blurRadius = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.blurRadius;
      if (Math.abs(nextFr.brightness - 1.05) < 0.02) nextFr.brightness = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.brightness;
      if (Math.abs(nextFr.saturation - 1.05) < 0.02) nextFr.saturation = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.saturation;
      if (Math.abs(nextFr.floorOffsetY - 0.012) < 0.002) nextFr.floorOffsetY = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.floorOffsetY;
      if (Math.abs(nextFr.edgeFeather - 0.24) < 0.02) nextFr.edgeFeather = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.edgeFeather;
      if (IS_MOBILE_RUNTIME && Math.abs(nextFr.resolutionScale - 0.55) < 0.02) {
        nextFr.resolutionScale = DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.resolutionScale;
      }
      migratedStageConfig = { ...migratedStageConfig, floorReflection: nextFr };
    }
    migratedStageConfig = {
      ...migratedStageConfig,
      tvScreenFit: migratedStageConfig.tvScreenFit ?? 'cover',
    };
  }

  return {
    version: STUDIO_SETTINGS_SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    shaderId,
    shaderSettings,
    backdrop,
    showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : fallback.showGrid,
    showAxes: typeof raw.showAxes === 'boolean' ? raw.showAxes : fallback.showAxes,
    shadowsEnabled: isPreV6Schema
      ? false
      : typeof raw.shadowsEnabled === 'boolean'
        ? raw.shadowsEnabled
        : fallback.shadowsEnabled,
    fogEnabled: typeof raw.fogEnabled === 'boolean' ? raw.fogEnabled : fallback.fogEnabled,
    physicsFrozen: typeof raw.physicsFrozen === 'boolean' ? raw.physicsFrozen : fallback.physicsFrozen,
    cameraMode,
    cameraFov: clampNum(raw.cameraFov, 16, 85, fallback.cameraFov),
    followActiveChar: typeof raw.followActiveChar === 'boolean' ? raw.followActiveChar : fallback.followActiveChar,
    autoCenterMode,
    autoOrbit360: typeof raw.autoOrbit360 === 'boolean' ? raw.autoOrbit360 : fallback.autoOrbit360,
    cameraPresets,
    camKeyframes,
    vmdCameraAdapt: (() => {
      if (typeof raw.version !== 'number' || raw.version < 12) {
        return { ...DEFAULT_VMD_CAMERA_ADAPT_CONFIG };
      }
      const nextAdapt = sanitizeVmdCameraAdaptConfig(
        raw.vmdCameraAdapt,
        fallback.vmdCameraAdapt ?? DEFAULT_VMD_CAMERA_ADAPT_CONFIG
      );
      if (raw.version < 23) {
        if (Math.abs((nextAdapt.smallStageZoomCompress ?? 0) - 0.72) < 0.005) {
          nextAdapt.smallStageZoomCompress = DEFAULT_VMD_CAMERA_ADAPT_CONFIG.smallStageZoomCompress;
        }
        if (Math.abs((nextAdapt.maxStageCamDist ?? 0) - 9.5) < 0.05) {
          nextAdapt.maxStageCamDist = DEFAULT_VMD_CAMERA_ADAPT_CONFIG.maxStageCamDist;
        }
      }
      if (raw.version < 25) {
        if (Math.abs((nextAdapt.minStageCamDist ?? 0) - 0.55) < 0.005) {
          nextAdapt.minStageCamDist = DEFAULT_VMD_CAMERA_ADAPT_CONFIG.minStageCamDist;
        }
        if (nextAdapt.stairElevationFollow === true) {
          nextAdapt.stairElevationFollow = DEFAULT_VMD_CAMERA_ADAPT_CONFIG.stairElevationFollow;
        }
      }
      return nextAdapt;
    })(),
    floorGrounding: sanitizeFloorGroundingConfig(
      raw.floorGrounding,
      fallback.floorGrounding ?? DEFAULT_FLOOR_GROUNDING_CONFIG
    ),
    perfMode,
    audioVolume: clampNum(raw.audioVolume, 0, 1, fallback.audioVolume),
    audioMuted: typeof raw.audioMuted === 'boolean' ? raw.audioMuted : fallback.audioMuted,
    audioOffset: clampNum(raw.audioOffset, -0.5, 0.5, fallback.audioOffset),
    lipSync: typeof raw.lipSync === 'boolean' ? raw.lipSync : fallback.lipSync,
    studioBeatEnabled: typeof raw.studioBeatEnabled === 'boolean' ? raw.studioBeatEnabled : fallback.studioBeatEnabled,
    eyeTracking: typeof raw.eyeTracking === 'boolean' ? raw.eyeTracking : fallback.eyeTracking,
    autoBlink: typeof raw.autoBlink === 'boolean' ? raw.autoBlink : fallback.autoBlink,
    exportQuality,
    transparentSnapshot:
      typeof raw.transparentSnapshot === 'boolean' ? raw.transparentSnapshot : fallback.transparentSnapshot,
    showFreeViewHud:
      typeof raw.showFreeViewHud === 'boolean' ? raw.showFreeViewHud : fallback.showFreeViewHud,
    showFloatingPause:
      typeof raw.showFloatingPause === 'boolean' ? raw.showFloatingPause : fallback.showFloatingPause,
    activeTab: migratedTab,
    dockCollapsed:
      typeof raw.dockCollapsed === 'boolean' ? raw.dockCollapsed : fallback.dockCollapsed,
    playbackSpeed: clampNum(raw.playbackSpeed, 0.25, 2.0, fallback.playbackSpeed ?? 1.0),
    loopPlayback:
      typeof raw.loopPlayback === 'boolean' ? raw.loopPlayback : (fallback.loopPlayback ?? true),
    uiSettings:
      typeof raw.version !== 'number' || raw.version < 8
        ? { ...DEFAULT_UI_HUD_SETTINGS }
        : sanitizeUiHudSettings(raw.uiSettings, fallback.uiSettings),
    stageConfig: migratedStageConfig,
    crowdConfig: { ...crowdConfig, enabled: false },
    experimentalSettings,
    resolutionPreset,
    customResolutionScale,
    customTargetFps,
    autoLoadSettings: sanitizeAutoLoadSettings(
      raw.autoLoadSettings,
      fallback.autoLoadSettings ?? DEFAULT_AUTO_LOAD_SETTINGS
    ),
    advancedRender,
    zipExportConfig: sanitizeZipExportConfig(
      raw.zipExportConfig,
      fallback.zipExportConfig ?? DEFAULT_ZIP_EXPORT_CONFIG
    ),
    freeViewPlayer: (() => {
      const sanitizedPlayer = sanitizeFreeViewPlayerConfig(
        raw.freeViewPlayer,
        fallback.freeViewPlayer ?? DEFAULT_FREE_VIEW_PLAYER_CONFIG
      );
      const isPreV19 = typeof raw.version !== 'number' || raw.version < 19;
      const isPreV22 = typeof raw.version !== 'number' || raw.version < 22;
      const rawFvp = raw.freeViewPlayer as Partial<FreeViewPlayerConfig> | undefined;
      if (
        isPreV19 &&
        (!rawFvp ||
          (typeof rawFvp === 'object' &&
            ((rawFvp.enabled === false && rawFvp.posX === 50 && rawFvp.posY === 88) ||
              (rawFvp.posX === 54 &&
                rawFvp.posY === 89 &&
                rawFvp.widthPct === 74 &&
                rawFvp.showPlayPauseBtn === true))))
      ) {
        return { ...DEFAULT_FREE_VIEW_PLAYER_CONFIG };
      }
      if (isPreV22 && sanitizedPlayer.onlyInFree360Cam) {
        return { ...sanitizedPlayer, onlyInFree360Cam: false };
      }
      return sanitizedPlayer;
    })(),
    engineOptimizer: sanitizeMobileEngineOptimizerConfig(
      raw.engineOptimizer,
      fallback.engineOptimizer ?? DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG
    ),
    helioFastPath: (() => {
      let sanitizedHelio = sanitizeHelioFastPathConfig(
        raw.helioFastPath,
        fallback.helioFastPath ?? DEFAULT_HELIO_FAST_PATH_CONFIG
      );
      const isPreV26 = typeof raw.version !== 'number' || raw.version < 26;
      if (isPreV26 && sanitizedHelio.autoLuminousDirectBypass) {
        sanitizedHelio = { ...sanitizedHelio, autoLuminousDirectBypass: false };
      }
      if (isPreV28 && sanitizedHelio.suppressDuplicateOutlineMeshes) {
        sanitizedHelio = { ...sanitizedHelio, suppressDuplicateOutlineMeshes: false };
      }
      if (isPreV21 && !sanitizedHelio.allowDynamicResOnCustomScale) {
        sanitizedHelio = { ...sanitizedHelio, allowDynamicResOnCustomScale: true };
      }
      return sanitizedHelio;
    })(),
  };
}

export function loadInitialStudioAppSettings(): StudioAppSettings {
  const defaults = createDefaultStudioAppSettings();
  try {
    const raw = localStorage.getItem(APP_SETTINGS_LOCAL_KEY);
    if (hadLocalStudioOnBoot === null) {
      hadLocalStudioOnBoot = Boolean(raw);
    }
    if (!raw) {
      const bakedStudio = getBakedSettingsPayload()?.studioSettings;
      if (bakedStudio && typeof bakedStudio === 'object') {
        return normalizeStudioAppSettings(bakedStudio, defaults);
      }
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<StudioAppSettings>;
    return normalizeStudioAppSettings(parsed, defaults);
  } catch {
    if (hadLocalStudioOnBoot === null) hadLocalStudioOnBoot = false;
    const bakedStudio = getBakedSettingsPayload()?.studioSettings;
    if (bakedStudio && typeof bakedStudio === 'object') {
      return normalizeStudioAppSettings(bakedStudio, defaults);
    }
    return defaults;
  }
}

let pendingAppSettingsLocalTimer: number | null = null;
let pendingAppSettingsIdbTimer: number | null = null;
let latestPendingAppSettings: StudioAppSettings | null = null;
let latestStudioForIdb: StudioAppSettings | null = null;
let flushListenersAttached = false;

function flushStudioSettingsLocal(settings: StudioAppSettings): void {
  try {
    localStorage.setItem(APP_SETTINGS_LOCAL_KEY, JSON.stringify(settings));
    saveCameraPresets(settings.cameraPresets);
  } catch {
    // ignore quota issues
  }
}

function flushAllPendingSettings(): void {
  if (pendingVaultLocalTimer !== null) {
    window.clearTimeout(pendingVaultLocalTimer);
    pendingVaultLocalTimer = null;
  }
  if (pendingVaultIdbTimer !== null) {
    window.clearTimeout(pendingVaultIdbTimer);
    pendingVaultIdbTimer = null;
  }
  if (pendingAppSettingsLocalTimer !== null) {
    window.clearTimeout(pendingAppSettingsLocalTimer);
    pendingAppSettingsLocalTimer = null;
  }
  if (pendingAppSettingsIdbTimer !== null) {
    window.clearTimeout(pendingAppSettingsIdbTimer);
    pendingAppSettingsIdbTimer = null;
  }
  if (latestPendingVault) {
    flushVaultLocal(latestPendingVault);
    latestPendingVault = null;
  }
  if (latestVaultForIdb) {
    const vaultSnap = latestVaultForIdb;
    latestVaultForIdb = null;
    void saveUserVaultRecord(VAULT_IDB_RECORD_ID, vaultSnap);
  }
  if (latestPendingAppSettings) {
    flushStudioSettingsLocal(latestPendingAppSettings);
    latestPendingAppSettings = null;
  }
  if (latestStudioForIdb) {
    const studioSnap = latestStudioForIdb;
    latestStudioForIdb = null;
    void saveUserVaultRecord(APP_SETTINGS_IDB_RECORD_ID, studioSnap);
  }
}

function ensureFlushListeners(): void {
  if (flushListenersAttached || typeof window === 'undefined') return;
  flushListenersAttached = true;
  window.addEventListener('pagehide', flushAllPendingSettings);
  window.addEventListener('beforeunload', flushAllPendingSettings);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushAllPendingSettings();
      }
    });
  }
}

export function persistStudioAppSettings(settings: StudioAppSettings, immediateIdb = false): void {
  ensureFlushListeners();
  const stamped: StudioAppSettings = {
    ...settings,
    version: STUDIO_SETTINGS_SCHEMA_VERSION,
    updatedAt: settings.updatedAt || Date.now(),
  };

  latestPendingAppSettings = stamped;
  latestStudioForIdb = stamped;

  if (pendingAppSettingsLocalTimer !== null) {
    window.clearTimeout(pendingAppSettingsLocalTimer);
    pendingAppSettingsLocalTimer = null;
  }
  if (pendingAppSettingsIdbTimer !== null) {
    window.clearTimeout(pendingAppSettingsIdbTimer);
    pendingAppSettingsIdbTimer = null;
  }

  if (immediateIdb) {
    flushStudioSettingsLocal(stamped);
    latestPendingAppSettings = null;
    latestStudioForIdb = null;
    void saveUserVaultRecord(APP_SETTINGS_IDB_RECORD_ID, stamped);
  } else {
    pendingAppSettingsLocalTimer = window.setTimeout(() => {
      pendingAppSettingsLocalTimer = null;
      if (latestPendingAppSettings) {
        flushStudioSettingsLocal(latestPendingAppSettings);
        latestPendingAppSettings = null;
      }
    }, 500);
    pendingAppSettingsIdbTimer = window.setTimeout(() => {
      pendingAppSettingsIdbTimer = null;
      if (latestStudioForIdb) {
        const snap = latestStudioForIdb;
        latestStudioForIdb = null;
        void saveUserVaultRecord(APP_SETTINGS_IDB_RECORD_ID, snap);
      }
    }, 1000);
  }
}

export async function hydrateStudioAppSettingsFromIDB(
  currentSettings: StudioAppSettings
): Promise<StudioAppSettings | null> {
  const idbSettings = await loadUserVaultRecord<Partial<StudioAppSettings>>(APP_SETTINGS_IDB_RECORD_ID);
  if (!idbSettings || typeof idbSettings !== 'object') {
    void saveUserVaultRecord(APP_SETTINGS_IDB_RECORD_ID, currentSettings);
    return null;
  }
  const normalizedIdb = normalizeStudioAppSettings(idbSettings, currentSettings);
  let hasLocal = hadLocalStudioOnBoot ?? false;
  if (hadLocalStudioOnBoot === null) {
    try {
      hasLocal = Boolean(localStorage.getItem(APP_SETTINGS_LOCAL_KEY));
    } catch {
      hasLocal = false;
    }
  }
  if (!hasLocal || normalizedIdb.updatedAt > currentSettings.updatedAt + 500) {
    flushStudioSettingsLocal(normalizedIdb);
    return normalizedIdb;
  }
  return null;
}

export function exportFullSettingsBackupJson(backup: FullStudioSettingsBackup): string {
  return JSON.stringify(
    {
      app: 'MMD Studio Full Settings',
      formatVersion: 2,
      exportedAt: new Date().toISOString(),
      ...backup,
    },
    null,
    2
  );
}

export function parseFullSettingsBackupJson(
  rawText: string,
  fallback: FullStudioSettingsBackup
): { backup: FullStudioSettingsBackup; hasStudioSettings: boolean } {
  const parsed = JSON.parse(rawText) as Partial<FullStudioSettingsBackup>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Settings file is not a valid JSON object.');
  }

  const now = Date.now();
  const normalizedVault = normalizeVault(parsed, fallback);
  normalizedVault.updatedAt = now;

  const hasStudioSettings = Boolean(
    parsed.studioSettings && typeof parsed.studioSettings === 'object' && !Array.isArray(parsed.studioSettings)
  );

  const normalizedStudio = hasStudioSettings
    ? normalizeStudioAppSettings(parsed.studioSettings!, fallback.studioSettings)
    : { ...fallback.studioSettings };
  normalizedStudio.updatedAt = now;

  return {
    backup: {
      ...normalizedVault,
      studioSettings: normalizedStudio,
    },
    hasStudioSettings,
  };
}

export function createEmptyLastResourcesSnapshot(): LastUsedResourcesSnapshot {
  return {
    version: 1,
    updatedAt: 0,
    modelCacheIds: [],
    danceVmdCacheId: null,
    cameraVmdCacheId: null,
    audioCacheId: null,
    stagePropCacheId: null,
    stageVmdCacheId: null,
  };
}

export function normalizeLastResourcesSnapshot(raw: unknown): LastUsedResourcesSnapshot {
  const empty = createEmptyLastResourcesSnapshot();
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Partial<LastUsedResourcesSnapshot>;
  return {
    version: 1,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
    modelCacheIds: Array.isArray(r.modelCacheIds)
      ? r.modelCacheIds.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 8)
      : [],
    danceVmdCacheId: typeof r.danceVmdCacheId === 'string' && r.danceVmdCacheId ? r.danceVmdCacheId : null,
    cameraVmdCacheId: typeof r.cameraVmdCacheId === 'string' && r.cameraVmdCacheId ? r.cameraVmdCacheId : null,
    audioCacheId: typeof r.audioCacheId === 'string' && r.audioCacheId ? r.audioCacheId : null,
    stagePropCacheId: typeof r.stagePropCacheId === 'string' && r.stagePropCacheId ? r.stagePropCacheId : null,
    stageVmdCacheId: typeof r.stageVmdCacheId === 'string' && r.stageVmdCacheId ? r.stageVmdCacheId : null,
  };
}

export function loadLastUsedResourcesSnapshot(): LastUsedResourcesSnapshot {
  try {
    const raw = localStorage.getItem(LAST_RESOURCES_LOCAL_KEY);
    if (!raw) return createEmptyLastResourcesSnapshot();
    return normalizeLastResourcesSnapshot(JSON.parse(raw));
  } catch {
    return createEmptyLastResourcesSnapshot();
  }
}

export function saveLastUsedResourcesSnapshot(snapshot: LastUsedResourcesSnapshot): void {
  const clean = normalizeLastResourcesSnapshot({ ...snapshot, updatedAt: Date.now() });
  try {
    localStorage.setItem(LAST_RESOURCES_LOCAL_KEY, JSON.stringify(clean));
  } catch {
    // ignore quota issues
  }
  void saveUserVaultRecord(LAST_RESOURCES_IDB_RECORD_ID, clean);
}

export async function hydrateLastUsedResourcesFromIDB(
  current: LastUsedResourcesSnapshot
): Promise<LastUsedResourcesSnapshot | null> {
  const idbSnap = await loadUserVaultRecord<Partial<LastUsedResourcesSnapshot>>(LAST_RESOURCES_IDB_RECORD_ID);
  if (!idbSnap || typeof idbSnap !== 'object') {
    if (current.updatedAt > 0) {
      void saveUserVaultRecord(LAST_RESOURCES_IDB_RECORD_ID, current);
    }
    return null;
  }
  const normalized = normalizeLastResourcesSnapshot(idbSnap);
  if (current.updatedAt === 0 || normalized.updatedAt > current.updatedAt + 500) {
    try {
      localStorage.setItem(LAST_RESOURCES_LOCAL_KEY, JSON.stringify(normalized));
    } catch {
      // ignore
    }
    return normalized;
  }
  return null;
}
