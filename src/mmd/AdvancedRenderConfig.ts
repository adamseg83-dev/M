import type { ModelPartInfo, PMXMaterialMeta } from '../types';
import { detectIsMobileRuntime } from './mmdCommon';

export type RenderQualityPresetId =
  | 'low_battery'
  | 'balanced_mobile'
  | 'high_studio'
  | 'ultra_cinema';

export type ShaderComplexityTier = 'minimal' | 'standard' | 'full';
export type TextureResolutionTier = '512' | '1024' | '2048' | 'native';
export type ShadowQualityTier = 'off' | '512' | '1024' | '2048';
export type PostFxPrecisionTier = 'fast_rgba8' | 'balanced' | 'cinema_hdr';

export interface RenderQualityProfileConfig {
  presetId: RenderQualityPresetId;
  shaderComplexity: ShaderComplexityTier;
  textureResolutionTier: TextureResolutionTier;
  dynamicResolutionEnabled: boolean;
  dynamicResTargetFps: number;
  dynamicResMinScale: number;
  maxAnisotropy: number;
  shadowQuality: ShadowQualityTier;
  outlinePassEnabled: boolean;
  postFxPrecision: PostFxPrecisionTier;
  specularAntialiasing: number;
}

export type SkinPresetId = 'porcelain_anime' | 'soft_peach' | 'sunlit_studio' | 'velvet_sss';

export interface AdvancedSkinShaderConfig {
  enabled: boolean;
  presetId: SkinPresetId;
  sssStrength: number;
  sssRadius: number;
  sssTint: string;
  softLightingWrap: number;
  skinRoughness: number;
  specularResponse: number;
  microfacetBrdfBoost: number;
  fresnelIntensity: number;
  fresnelPower: number;
  softHighlightGain: number;
  microdetailStrength: number;
  microdetailScale: number;
  faceSoftnessBias: number;
}

export type WetPresetId = 'dewy_fresh' | 'rain_mist' | 'studio_sweat' | 'glass_glow';
export type WetnessMaskMode = 'full_body' | 'upper_glow' | 'sweat_streaks' | 'collar_shoulders';

export interface WetSkinClearcoatConfig {
  enabled: boolean;
  presetId: WetPresetId;
  clearcoatStrength: number;
  clearcoatRoughness: number;
  specularIntensity: number;
  fresnelReflections: number;
  wetnessMaskMode: WetnessMaskMode;
  wetMaskThreshold: number;
  wetMaskContrast: number;
  dropletMicroRelief: number;
  saturationPreserve: number;
  albedoDarkenLimit: number;
  wetClothingBleed: number;
  rainSlideSpeed: number;
  wetGlowBoost: number;
  wetTintColor: string;
  wetTintMix: number;
}

export type HairPresetId = 'silky_idol' | 'dual_halo' | 'velvet_strands' | 'crisp_anime';

export interface AdvancedHairShaderConfig {
  enabled: boolean;
  presetId: HairPresetId;
  anisotropyStrength: number;
  primaryRoughness: number;
  primarySpecular: number;
  primaryHighlightShift: number;
  secondaryLobeIntensity: number;
  secondaryLobeShift: number;
  secondaryLobeTintMix: number;
  fresnelRimIntensity: number;
  fresnelRimWidth: number;
  translucencyStrength: number;
  normalDetailStrength: number;
  strandFrequency: number;
}

export type ToonPresetId = 'faithful_mmd' | 'modern_hybrid' | 'pastel_cel' | 'ink_graphic';
export type ToonRampMode = 'procedural_smooth' | 'pmx_sharp_cel' | 'soft_watercolor';

export interface AnimeToonConfig {
  enabled: boolean;
  presetId: ToonPresetId;
  rampMode: ToonRampMode;
  celBands: number;
  shadowTransitionSoftness: number;
  shadowShiftBias: number;
  shadowDarkness: number;
  shadowTint: string;
  toonWarmth: number;
  rimIntensity: number;
  rimWidth: number;
  rimThreshold: number;
  hybridPbrMix: number;
  outlineEnabled: boolean;
  outlineWidth: number;
  outlineColor: string;
  outlineDistanceFade: number;
  hdOutlineEnabled: boolean;
  outlineHdResScale: number;
  outlineMinScreenPx: number;
  outlineMaxScreenPx: number;
  outlineDistanceScale: number;
  outlineOpacity: number;
  outlineSoftness: number;
  outlineFaceWeight: number;
  outlineHairWeight: number;
  outlineDepthBias: number;
}

export type LightingRigPresetId =
  | 'studio_three_point'
  | 'idol_warm_stage'
  | 'cyber_cool_rim'
  | 'soft_dramatic'
  | 'golden_hour';

export interface AdvancedLightingConfig {
  presetId: LightingRigPresetId;
  keyIntensity: number;
  keyColor: string;
  keyAzimuthDeg: number;
  keyElevationDeg: number;
  fillEnabled: boolean;
  fillIntensity: number;
  fillColor: string;
  fillAzimuthDeg: number;
  fillElevationDeg: number;
  rimEnabled: boolean;
  rimIntensity: number;
  rimColor: string;
  rimWidth: number;
  pointEnabled: boolean;
  pointIntensity: number;
  pointColor: string;
  pointRadius: number;
  pointPosX: number;
  pointPosY: number;
  pointPosZ: number;
  spotEnabled: boolean;
  spotIntensity: number;
  spotColor: string;
  spotAngleDeg: number;
  spotPenumbra: number;
  hdrEnvEnabled: boolean;
  hdrEnvIntensity: number;
  ambientOcclusionStrength: number;
  contactShadowStrength: number;
  shadowQuality: ShadowQualityTier;
  shadowBias: number;
  shadowSoftness: number;
}

export type ColorGradingPresetId = 'natural' | 'anime_pop' | 'warm_film' | 'cool_cinema' | 'vivid_stage';

export interface ColorGradingPostConfig {
  exposure: number;
  colorGradingEnabled: boolean;
  colorPresetId: ColorGradingPresetId;
  temperature: number;
  tint: number;
  saturation: number;
  vibrance: number;
  contrast: number;
  shadowLift: number;
  highlightGain: number;
  gamma: number;
  vignetteEnabled: boolean;
  vignetteIntensity: number;
  vignetteSmoothness: number;
  vignetteRoundness: number;
}

export interface DepthPostEffectsConfig {
  dofEnabled: boolean;
  dofFocusDistance: number;
  dofFocalRange: number;
  dofBlurStrength: number;
  dofBokehEdge: number;
  ssaoEnabled: boolean;
  ssaoIntensity: number;
  ssaoRadius: number;
  ssaoBias: number;
  ssrEnabled: boolean;
  ssrIntensity: number;
  ssrMaxSteps: number;
  ssrRoughnessCutoff: number;
  ssrEdgeFade: number;
}

export type MaterialRole = 'cloth' | 'skin' | 'face' | 'hair' | 'eye' | 'metal' | 'accessory';

export interface MaterialSlotOverride {
  materialIndex: number;
  name: string;
  role: MaterialRole;
  overrideEnabled: boolean;
  roughnessOverride: number;   // -1 = auto, 0.04..1.0
  specularOverride: number;    // 0.0..2.5 multiplier (1.0 = neutral)
  clearcoatOverride: number;   // 0.0..2.0 multiplier
  sssWeight: number;           // 0.0..2.0 multiplier
  hairAnisoWeight: number;     // 0.0..2.0 multiplier
  wetnessWeight: number;       // 0.0..2.0 multiplier
  toonWeight: number;          // 0.0..2.0 multiplier
  rimWeight: number;           // 0.0..2.0 multiplier
  normalStrength: number;      // 0.0..2.0 multiplier
  outlineWeight: number;       // 0.0..2.5 multiplier
}

export interface MaterialSlotSummary extends MaterialSlotOverride {
  category: ModelPartInfo['category'];
  visible: boolean;
  hasTexture: boolean;
  hasSphereMap: boolean;
  edgeSize: number;
}

export interface AdvancedRenderConfig {
  quality: RenderQualityProfileConfig;
  skin: AdvancedSkinShaderConfig;
  wetCoat: WetSkinClearcoatConfig;
  hair: AdvancedHairShaderConfig;
  toon: AnimeToonConfig;
  lighting: AdvancedLightingConfig;
  colorGrading: ColorGradingPostConfig;
  depthFx: DepthPostEffectsConfig;
}

export const isMobileDevice = detectIsMobileRuntime();

export const QUALITY_PROFILE_PRESETS: Record<RenderQualityPresetId, RenderQualityProfileConfig> = {
  low_battery: {
    presetId: 'low_battery',
    shaderComplexity: 'minimal',
    textureResolutionTier: '512',
    dynamicResolutionEnabled: true,
    dynamicResTargetFps: 30,
    dynamicResMinScale: 0.5,
    maxAnisotropy: 1,
    shadowQuality: 'off',
    outlinePassEnabled: false,
    postFxPrecision: 'fast_rgba8',
    specularAntialiasing: 0.25,
  },
  balanced_mobile: {
    presetId: 'balanced_mobile',
    shaderComplexity: 'standard',
    textureResolutionTier: '1024',
    dynamicResolutionEnabled: true,
    dynamicResTargetFps: 60,
    dynamicResMinScale: 0.55,
    maxAnisotropy: 1,
    shadowQuality: '512',
    outlinePassEnabled: true,
    postFxPrecision: 'fast_rgba8',
    specularAntialiasing: 0.65,
  },
  high_studio: {
    presetId: 'high_studio',
    shaderComplexity: 'full',
    textureResolutionTier: '2048',
    dynamicResolutionEnabled: false,
    dynamicResTargetFps: 60,
    dynamicResMinScale: 0.8,
    maxAnisotropy: 4,
    shadowQuality: '1024',
    outlinePassEnabled: true,
    postFxPrecision: 'balanced',
    specularAntialiasing: 0.85,
  },
  ultra_cinema: {
    presetId: 'ultra_cinema',
    shaderComplexity: 'full',
    textureResolutionTier: 'native',
    dynamicResolutionEnabled: false,
    dynamicResTargetFps: 60,
    dynamicResMinScale: 0.9,
    maxAnisotropy: 8,
    shadowQuality: '2048',
    outlinePassEnabled: true,
    postFxPrecision: 'cinema_hdr',
    specularAntialiasing: 1.0,
  },
};

export const SKIN_SHADER_PRESETS: Record<SkinPresetId, AdvancedSkinShaderConfig> = {
  porcelain_anime: {
    enabled: true,
    presetId: 'porcelain_anime',
    sssStrength: 0.68,
    sssRadius: 0.62,
    sssTint: '#ff7d6b',
    softLightingWrap: 0.72,
    skinRoughness: 0.44,
    specularResponse: 0.56,
    microfacetBrdfBoost: 0.62,
    fresnelIntensity: 0.0,
    fresnelPower: 3.4,
    softHighlightGain: 0.58,
    microdetailStrength: 0.22,
    microdetailScale: 24.0,
    faceSoftnessBias: 0.65,
  },
  soft_peach: {
    enabled: true,
    presetId: 'soft_peach',
    sssStrength: 0.85,
    sssRadius: 0.74,
    sssTint: '#ff8a66',
    softLightingWrap: 0.85,
    skinRoughness: 0.48,
    specularResponse: 0.62,
    microfacetBrdfBoost: 0.68,
    fresnelIntensity: 0.0,
    fresnelPower: 3.1,
    softHighlightGain: 0.68,
    microdetailStrength: 0.18,
    microdetailScale: 28.0,
    faceSoftnessBias: 0.78,
  },
  sunlit_studio: {
    enabled: true,
    presetId: 'sunlit_studio',
    sssStrength: 0.76,
    sssRadius: 0.68,
    sssTint: '#ff6f59',
    softLightingWrap: 0.78,
    skinRoughness: 0.36,
    specularResponse: 0.82,
    microfacetBrdfBoost: 0.92,
    fresnelIntensity: 0.0,
    fresnelPower: 3.6,
    softHighlightGain: 0.8,
    microdetailStrength: 0.34,
    microdetailScale: 32.0,
    faceSoftnessBias: 0.55,
  },
  velvet_sss: {
    enabled: true,
    presetId: 'velvet_sss',
    sssStrength: 1.05,
    sssRadius: 0.9,
    sssTint: '#ff5d64',
    softLightingWrap: 0.96,
    skinRoughness: 0.54,
    specularResponse: 0.45,
    microfacetBrdfBoost: 0.55,
    fresnelIntensity: 0.0,
    fresnelPower: 2.7,
    softHighlightGain: 0.64,
    microdetailStrength: 0.14,
    microdetailScale: 22.0,
    faceSoftnessBias: 0.88,
  },
};

export const WET_COAT_PRESETS: Record<WetPresetId, WetSkinClearcoatConfig> = {
  dewy_fresh: {
    enabled: false,
    presetId: 'dewy_fresh',
    clearcoatStrength: 0.92,
    clearcoatRoughness: 0.08,
    specularIntensity: 1.12,
    fresnelReflections: 0.92,
    wetnessMaskMode: 'upper_glow',
    wetMaskThreshold: 0.16,
    wetMaskContrast: 0.65,
    dropletMicroRelief: 0.58,
    saturationPreserve: 0.96,
    albedoDarkenLimit: 0.12,
    wetClothingBleed: 0.22,
    rainSlideSpeed: 0.35,
    wetGlowBoost: 1.22,
    wetTintColor: '#d8f3ff',
    wetTintMix: 0.18,
  },
  rain_mist: {
    enabled: true,
    presetId: 'rain_mist',
    clearcoatStrength: 1.18,
    clearcoatRoughness: 0.06,
    specularIntensity: 1.32,
    fresnelReflections: 1.08,
    wetnessMaskMode: 'full_body',
    wetMaskThreshold: 0.12,
    wetMaskContrast: 0.62,
    dropletMicroRelief: 0.88,
    saturationPreserve: 0.97,
    albedoDarkenLimit: 0.16,
    wetClothingBleed: 0.42,
    rainSlideSpeed: 0.65,
    wetGlowBoost: 1.38,
    wetTintColor: '#bfeaff',
    wetTintMix: 0.26,
  },
  studio_sweat: {
    enabled: true,
    presetId: 'studio_sweat',
    clearcoatStrength: 1.04,
    clearcoatRoughness: 0.09,
    specularIntensity: 1.18,
    fresnelReflections: 0.98,
    wetnessMaskMode: 'sweat_streaks',
    wetMaskThreshold: 0.24,
    wetMaskContrast: 0.82,
    dropletMicroRelief: 0.72,
    saturationPreserve: 0.96,
    albedoDarkenLimit: 0.11,
    wetClothingBleed: 0.26,
    rainSlideSpeed: 0.42,
    wetGlowBoost: 1.28,
    wetTintColor: '#ffe8f0',
    wetTintMix: 0.20,
  },
  glass_glow: {
    enabled: true,
    presetId: 'glass_glow',
    clearcoatStrength: 1.35,
    clearcoatRoughness: 0.04,
    specularIntensity: 1.44,
    fresnelReflections: 1.25,
    wetnessMaskMode: 'collar_shoulders',
    wetMaskThreshold: 0.18,
    wetMaskContrast: 0.74,
    dropletMicroRelief: 0.46,
    saturationPreserve: 0.98,
    albedoDarkenLimit: 0.08,
    wetClothingBleed: 0.16,
    rainSlideSpeed: 0.28,
    wetGlowBoost: 1.45,
    wetTintColor: '#c8ecff',
    wetTintMix: 0.30,
  },
};

export const HAIR_SHADER_PRESETS: Record<HairPresetId, AdvancedHairShaderConfig> = {
  silky_idol: {
    enabled: true,
    presetId: 'silky_idol',
    anisotropyStrength: 0.88,
    primaryRoughness: 0.24,
    primarySpecular: 0.92,
    primaryHighlightShift: 0.08,
    secondaryLobeIntensity: 0.64,
    secondaryLobeShift: -0.18,
    secondaryLobeTintMix: 0.78,
    fresnelRimIntensity: 0.0,
    fresnelRimWidth: 3.2,
    translucencyStrength: 0.52,
    normalDetailStrength: 0.42,
    strandFrequency: 28.0,
  },
  dual_halo: {
    enabled: true,
    presetId: 'dual_halo',
    anisotropyStrength: 1.12,
    primaryRoughness: 0.18,
    primarySpecular: 1.15,
    primaryHighlightShift: 0.14,
    secondaryLobeIntensity: 0.88,
    secondaryLobeShift: -0.24,
    secondaryLobeTintMix: 0.92,
    fresnelRimIntensity: 0.0,
    fresnelRimWidth: 2.8,
    translucencyStrength: 0.64,
    normalDetailStrength: 0.55,
    strandFrequency: 34.0,
  },
  velvet_strands: {
    enabled: true,
    presetId: 'velvet_strands',
    anisotropyStrength: 0.72,
    primaryRoughness: 0.34,
    primarySpecular: 0.7,
    primaryHighlightShift: 0.04,
    secondaryLobeIntensity: 0.52,
    secondaryLobeShift: -0.14,
    secondaryLobeTintMix: 0.85,
    fresnelRimIntensity: 0.0,
    fresnelRimWidth: 3.6,
    translucencyStrength: 0.42,
    normalDetailStrength: 0.62,
    strandFrequency: 24.0,
  },
  crisp_anime: {
    enabled: true,
    presetId: 'crisp_anime',
    anisotropyStrength: 1.05,
    primaryRoughness: 0.14,
    primarySpecular: 1.05,
    primaryHighlightShift: 0.12,
    secondaryLobeIntensity: 0.4,
    secondaryLobeShift: -0.16,
    secondaryLobeTintMix: 0.65,
    fresnelRimIntensity: 0.0,
    fresnelRimWidth: 3.8,
    translucencyStrength: 0.32,
    normalDetailStrength: 0.28,
    strandFrequency: 20.0,
  },
};

export const ANIME_TOON_PRESETS: Record<ToonPresetId, AnimeToonConfig> = {
  faithful_mmd: {
    enabled: false,
    presetId: 'faithful_mmd',
    rampMode: 'pmx_sharp_cel',
    celBands: 3,
    shadowTransitionSoftness: 0.09,
    shadowShiftBias: 0.05,
    shadowDarkness: 0.34,
    shadowTint: '#7a74a8',
    toonWarmth: 0.55,
    rimIntensity: 0.0,
    rimWidth: 3.2,
    rimThreshold: 0.45,
    hybridPbrMix: 0.38,
    outlineEnabled: true,
    outlineWidth: 0.85,
    outlineColor: '#24192b',
    outlineDistanceFade: 30.0,
    hdOutlineEnabled: false,
    outlineHdResScale: 1.0,
    outlineMinScreenPx: 0.85,
    outlineMaxScreenPx: 3.2,
    outlineDistanceScale: 0.35,
    outlineOpacity: 0.90,
    outlineSoftness: 0.35,
    outlineFaceWeight: 0.52,
    outlineHairWeight: 1.05,
    outlineDepthBias: 0.75,
  },
  modern_hybrid: {
    enabled: true,
    presetId: 'modern_hybrid',
    rampMode: 'procedural_smooth',
    celBands: 4,
    shadowTransitionSoftness: 0.16,
    shadowShiftBias: 0.08,
    shadowDarkness: 0.28,
    shadowTint: '#8b7da8',
    toonWarmth: 0.72,
    rimIntensity: 0.0,
    rimWidth: 3.0,
    rimThreshold: 0.42,
    hybridPbrMix: 0.64,
    outlineEnabled: true,
    outlineWidth: 0.9,
    outlineColor: '#251a2e',
    outlineDistanceFade: 30.0,
    hdOutlineEnabled: false,
    outlineHdResScale: 1.0,
    outlineMinScreenPx: 1.1,
    outlineMaxScreenPx: 3.8,
    outlineDistanceScale: 0.35,
    outlineOpacity: 0.92,
    outlineSoftness: 0.3,
    outlineFaceWeight: 0.5,
    outlineHairWeight: 1.1,
    outlineDepthBias: 0.85,
  },
  pastel_cel: {
    enabled: true,
    presetId: 'pastel_cel',
    rampMode: 'soft_watercolor',
    celBands: 4,
    shadowTransitionSoftness: 0.22,
    shadowShiftBias: 0.12,
    shadowDarkness: 0.22,
    shadowTint: '#a58cb8',
    toonWarmth: 0.92,
    rimIntensity: 0.0,
    rimWidth: 2.6,
    rimThreshold: 0.38,
    hybridPbrMix: 0.48,
    outlineEnabled: true,
    outlineWidth: 0.78,
    outlineColor: '#3a2844',
    outlineDistanceFade: 28.0,
    hdOutlineEnabled: false,
    outlineHdResScale: 1.0,
    outlineMinScreenPx: 0.95,
    outlineMaxScreenPx: 3.4,
    outlineDistanceScale: 0.3,
    outlineOpacity: 0.86,
    outlineSoftness: 0.4,
    outlineFaceWeight: 0.45,
    outlineHairWeight: 1.05,
    outlineDepthBias: 0.9,
  },
  ink_graphic: {
    enabled: true,
    presetId: 'ink_graphic',
    rampMode: 'pmx_sharp_cel',
    celBands: 2,
    shadowTransitionSoftness: 0.03,
    shadowShiftBias: 0.02,
    shadowDarkness: 0.45,
    shadowTint: '#59557a',
    toonWarmth: 0.4,
    rimIntensity: 0.0,
    rimWidth: 3.8,
    rimThreshold: 0.52,
    hybridPbrMix: 0.18,
    outlineEnabled: true,
    outlineWidth: 1.35,
    outlineColor: '#120d16',
    outlineDistanceFade: 36.0,
    hdOutlineEnabled: false,
    outlineHdResScale: 1.0,
    outlineMinScreenPx: 1.4,
    outlineMaxScreenPx: 5.2,
    outlineDistanceScale: 0.28,
    outlineOpacity: 1.0,
    outlineSoftness: 0.12,
    outlineFaceWeight: 0.7,
    outlineHairWeight: 1.25,
    outlineDepthBias: 0.85,
  },
};

export const LIGHTING_RIG_PRESETS: Record<LightingRigPresetId, AdvancedLightingConfig> = {
  studio_three_point: {
    presetId: 'studio_three_point',
    keyIntensity: 1.18,
    keyColor: '#ffffff',
    keyAzimuthDeg: 38,
    keyElevationDeg: 52,
    fillEnabled: true,
    fillIntensity: 0.40,
    fillColor: '#e4eeff',
    fillAzimuthDeg: -115,
    fillElevationDeg: 28,
    rimEnabled: false,
    rimIntensity: 0.0,
    rimColor: '#e8f4ff',
    rimWidth: 3.2,
    pointEnabled: false,
    pointIntensity: 0.85,
    pointColor: '#ffd4b8',
    pointRadius: 5.5,
    pointPosX: 1.3,
    pointPosY: 1.8,
    pointPosZ: 1.6,
    spotEnabled: false,
    spotIntensity: 1.1,
    spotColor: '#ffffff',
    spotAngleDeg: 34,
    spotPenumbra: 0.55,
    hdrEnvEnabled: false,
    hdrEnvIntensity: 0.65,
    ambientOcclusionStrength: 0.55,
    contactShadowStrength: 0.5,
    shadowQuality: isMobileDevice ? '512' : '1024',
    shadowBias: -0.0005,
    shadowSoftness: 1.0,
  },
  idol_warm_stage: {
    presetId: 'idol_warm_stage',
    keyIntensity: 1.38,
    keyColor: '#ffe7d6',
    keyAzimuthDeg: 28,
    keyElevationDeg: 48,
    fillEnabled: true,
    fillIntensity: 0.6,
    fillColor: '#ffd1ec',
    fillAzimuthDeg: -105,
    fillElevationDeg: 24,
    rimEnabled: false,
    rimIntensity: 0.0,
    rimColor: '#a6e9ff',
    rimWidth: 2.9,
    pointEnabled: true,
    pointIntensity: 0.72,
    pointColor: '#ff9fe0',
    pointRadius: 5.0,
    pointPosX: -1.4,
    pointPosY: 1.5,
    pointPosZ: 1.4,
    spotEnabled: true,
    spotIntensity: 1.05,
    spotColor: '#fff2e6',
    spotAngleDeg: 32,
    spotPenumbra: 0.62,
    hdrEnvEnabled: false,
    hdrEnvIntensity: 0.78,
    ambientOcclusionStrength: 0.62,
    contactShadowStrength: 0.58,
    shadowQuality: isMobileDevice ? '512' : '1024',
    shadowBias: -0.0005,
    shadowSoftness: 1.15,
  },
  cyber_cool_rim: {
    presetId: 'cyber_cool_rim',
    keyIntensity: 1.22,
    keyColor: '#e6f6ff',
    keyAzimuthDeg: 48,
    keyElevationDeg: 44,
    fillEnabled: true,
    fillIntensity: 0.45,
    fillColor: '#699cff',
    fillAzimuthDeg: -130,
    fillElevationDeg: 22,
    rimEnabled: false,
    rimIntensity: 0.0,
    rimColor: '#4ff2ff',
    rimWidth: 2.7,
    pointEnabled: true,
    pointIntensity: 0.95,
    pointColor: '#ff47c2',
    pointRadius: 4.8,
    pointPosX: 1.6,
    pointPosY: 1.35,
    pointPosZ: -0.8,
    spotEnabled: false,
    spotIntensity: 1.15,
    spotColor: '#9cf5ff',
    spotAngleDeg: 30,
    spotPenumbra: 0.45,
    hdrEnvEnabled: false,
    hdrEnvIntensity: 0.7,
    ambientOcclusionStrength: 0.68,
    contactShadowStrength: 0.62,
    shadowQuality: isMobileDevice ? '512' : '1024',
    shadowBias: -0.0005,
    shadowSoftness: 0.9,
  },
  soft_dramatic: {
    presetId: 'soft_dramatic',
    keyIntensity: 1.32,
    keyColor: '#fff4e8',
    keyAzimuthDeg: 58,
    keyElevationDeg: 56,
    fillEnabled: true,
    fillIntensity: 0.34,
    fillColor: '#9fb4dc',
    fillAzimuthDeg: -95,
    fillElevationDeg: 18,
    rimEnabled: false,
    rimIntensity: 0.0,
    rimColor: '#ffe0b8',
    rimWidth: 3.1,
    pointEnabled: false,
    pointIntensity: 0.65,
    pointColor: '#ffd4a3',
    pointRadius: 4.5,
    pointPosX: 0.9,
    pointPosY: 1.7,
    pointPosZ: 1.2,
    spotEnabled: true,
    spotIntensity: 1.25,
    spotColor: '#fff7ee',
    spotAngleDeg: 28,
    spotPenumbra: 0.7,
    hdrEnvEnabled: false,
    hdrEnvIntensity: 0.48,
    ambientOcclusionStrength: 0.78,
    contactShadowStrength: 0.72,
    shadowQuality: isMobileDevice ? '512' : '1024',
    shadowBias: -0.0005,
    shadowSoftness: 1.25,
  },
  golden_hour: {
    presetId: 'golden_hour',
    keyIntensity: 1.4,
    keyColor: '#ffd2a1',
    keyAzimuthDeg: 64,
    keyElevationDeg: 26,
    fillEnabled: true,
    fillIntensity: 0.56,
    fillColor: '#b7c8ff',
    fillAzimuthDeg: -120,
    fillElevationDeg: 36,
    rimEnabled: false,
    rimIntensity: 0.0,
    rimColor: '#ffbc7a',
    rimWidth: 2.8,
    pointEnabled: true,
    pointIntensity: 0.6,
    pointColor: '#ffae70',
    pointRadius: 6.0,
    pointPosX: -1.2,
    pointPosY: 1.4,
    pointPosZ: 1.8,
    spotEnabled: false,
    spotIntensity: 0.95,
    spotColor: '#ffe0b3',
    spotAngleDeg: 38,
    spotPenumbra: 0.68,
    hdrEnvEnabled: false,
    hdrEnvIntensity: 0.74,
    ambientOcclusionStrength: 0.58,
    contactShadowStrength: 0.54,
    shadowQuality: isMobileDevice ? '512' : '1024',
    shadowBias: -0.0005,
    shadowSoftness: 1.1,
  },
};

export const COLOR_GRADING_PRESETS: Record<ColorGradingPresetId, ColorGradingPostConfig> = {
  natural: {
    exposure: 0.96,
    colorGradingEnabled: false,
    colorPresetId: 'natural',
    temperature: 0.0,
    tint: 0.0,
    saturation: 1.0,
    vibrance: 0.08,
    contrast: 1.0,
    shadowLift: 0.0,
    highlightGain: 1.0,
    gamma: 1.0,
    vignetteEnabled: false,
    vignetteIntensity: 0.24,
    vignetteSmoothness: 0.55,
    vignetteRoundness: 0.65,
  },
  anime_pop: {
    exposure: 1.08,
    colorGradingEnabled: true,
    colorPresetId: 'anime_pop',
    temperature: 0.06,
    tint: 0.03,
    saturation: 1.14,
    vibrance: 0.24,
    contrast: 1.05,
    shadowLift: 0.02,
    highlightGain: 1.04,
    gamma: 0.98,
    vignetteEnabled: true,
    vignetteIntensity: 0.18,
    vignetteSmoothness: 0.62,
    vignetteRoundness: 0.72,
  },
  warm_film: {
    exposure: 1.05,
    colorGradingEnabled: true,
    colorPresetId: 'warm_film',
    temperature: 0.16,
    tint: 0.04,
    saturation: 1.04,
    vibrance: 0.14,
    contrast: 1.08,
    shadowLift: 0.015,
    highlightGain: 0.98,
    gamma: 1.02,
    vignetteEnabled: true,
    vignetteIntensity: 0.3,
    vignetteSmoothness: 0.52,
    vignetteRoundness: 0.6,
  },
  cool_cinema: {
    exposure: 1.02,
    colorGradingEnabled: true,
    colorPresetId: 'cool_cinema',
    temperature: -0.14,
    tint: -0.02,
    saturation: 0.98,
    vibrance: 0.16,
    contrast: 1.1,
    shadowLift: -0.01,
    highlightGain: 1.06,
    gamma: 1.0,
    vignetteEnabled: true,
    vignetteIntensity: 0.32,
    vignetteSmoothness: 0.56,
    vignetteRoundness: 0.65,
  },
  vivid_stage: {
    exposure: 1.1,
    colorGradingEnabled: true,
    colorPresetId: 'vivid_stage',
    temperature: 0.04,
    tint: 0.06,
    saturation: 1.2,
    vibrance: 0.28,
    contrast: 1.12,
    shadowLift: 0.01,
    highlightGain: 1.08,
    gamma: 0.96,
    vignetteEnabled: true,
    vignetteIntensity: 0.26,
    vignetteSmoothness: 0.58,
    vignetteRoundness: 0.68,
  },
};

export const DEFAULT_DEPTH_POST_FX_CONFIG: DepthPostEffectsConfig = {
  dofEnabled: false,
  dofFocusDistance: 2.35,
  dofFocalRange: 1.15,
  dofBlurStrength: 0.55,
  dofBokehEdge: 0.45,
  ssaoEnabled: false,
  ssaoIntensity: 0.58,
  ssaoRadius: 0.55,
  ssaoBias: 0.035,
  ssrEnabled: false,
  ssrIntensity: 0.42,
  ssrMaxSteps: 4,
  ssrRoughnessCutoff: 0.45,
  ssrEdgeFade: 0.28,
};

export function createDefaultAdvancedRenderConfig(): AdvancedRenderConfig {
  const qualityPreset: RenderQualityPresetId = isMobileDevice ? 'balanced_mobile' : 'high_studio';
  return {
    quality: { ...QUALITY_PROFILE_PRESETS[qualityPreset] },
    skin: { ...SKIN_SHADER_PRESETS.porcelain_anime, enabled: false },
    wetCoat: { ...WET_COAT_PRESETS.dewy_fresh },
    hair: { ...HAIR_SHADER_PRESETS.silky_idol, enabled: false },
    toon: { ...ANIME_TOON_PRESETS.faithful_mmd },
    lighting: { ...LIGHTING_RIG_PRESETS.studio_three_point },
    colorGrading: { ...COLOR_GRADING_PRESETS.natural },
    depthFx: { ...DEFAULT_DEPTH_POST_FX_CONFIG },
  };
}

export const DEFAULT_ADVANCED_RENDER_CONFIG: AdvancedRenderConfig = createDefaultAdvancedRenderConfig();

export function createDefaultMaterialSlotOverride(
  materialIndex: number,
  name: string,
  role: MaterialRole
): MaterialSlotOverride {
  return {
    materialIndex,
    name,
    role,
    overrideEnabled: false,
    roughnessOverride: -1,
    specularOverride: 1.0,
    clearcoatOverride: 1.0,
    sssWeight: 1.0,
    hairAnisoWeight: 1.0,
    wetnessWeight: 1.0,
    toonWeight: 1.0,
    rimWeight: 1.0,
    normalStrength: 1.0,
    outlineWeight: 1.0,
  };
}

export function classifyMaterialRole(
  rawName: string,
  englishName: string,
  meta?: PMXMaterialMeta
): MaterialRole {
  const txt = `${rawName} ${englishName}`.toLowerCase();

  if (
    /eye|iris|pupil|cornea|eyeball|eye_l|eye_r|eyewhite|sclera|highlight|eye_hi|瞳|目|白目|黒目|ハイライト|まつ|睫|eyelash|brow|まゆ/.test(
      txt
    )
  ) {
    return 'eye';
  }
  if (
    /face|cheek|blush|lip|mouth|tongue|teeth|nose|\bear(s)?\b|顔|ほほ|頬|唇|口|歯|舌|耳(?!飾|輪)/.test(
      txt
    )
  ) {
    return 'face';
  }
  const looksLikeWearable =
    /cloth|fabric|dress|skirt|shirt|blouse|jacket|coat|hoodie|sweater|vest|bra|pant|short|stocking|sock|tight|garter|shoe|boot|heel|glove|sleeve|warmer|ribbon|bow|tie|collar|belt|lace|armor|plate|suit|bikini|swimsuit|lingerie|underwear|服|衣|スカート|シャツ|ソックス|タイツ|ストッキング|靴|ブーツ|袖|手袋|襟|リボン|鎧|水着|下着/.test(
      txt
    );
  if (
    !looksLikeWearable &&
    /skin|body|flesh|hada|torso|chest|boob|breast|nipple|areola|arm|hand|finger|leg|thigh|foot|calf|belly|navel|hip|ass|glute|neck|shoulder|back|karada|肌|素体|素肌|皮膚|体|からだ|腕|手|指|脚|足|太もも|太腿|胸|腹|首|肩|背中|尻/.test(
      txt
    )
  ) {
    return 'skin';
  }
  if (
    /hair|bang|ahoge|twintail|ponytail|braid|strand|lock|scalp|tail|fur|fluff|kemono|fox.*tail|cat.*tail|髪|前髪|後髪|横髪|ツインテ|ポニテ|尻尾|しっぽ|尾|毛/.test(
      txt
    )
  ) {
    return 'hair';
  }
  if (
    /metal|gold|silver|chrome|brass|iron|steel|buckle|zipper|chain|ring|armor|plate|blade|sword|button|medal|bell|金属|金|銀|鉄|鎧|金具|鎖|ボタン/.test(
      txt
    )
  ) {
    return 'metal';
  }
  if (
    /ribbon|bow|tie|clip|pin|hat|cap|crown|halo|wing|glass|goggle|choker|collar|necklace|earring|headphone|bag|prop|shoe|boot|heel|sole|accessory|acc|リボン|帽子|眼鏡|靴|ブーツ|アクセ|翼/.test(
      txt
    )
  ) {
    return 'accessory';
  }
  if (
    meta &&
    meta.hasSphereMap &&
    meta.sphereMode === 2 &&
    meta.specularPower >= 35 &&
    !/cloth|dress|skirt|shirt|stocking|sock|pant/.test(txt)
  ) {
    return 'metal';
  }
  return 'cloth';
}

export function materialRoleToIndex(role: MaterialRole): number {
  switch (role) {
    case 'skin':
      return 1;
    case 'face':
      return 2;
    case 'hair':
      return 3;
    case 'eye':
      return 4;
    case 'metal':
      return 5;
    case 'accessory':
      return 6;
    case 'cloth':
    default:
      return 0;
  }
}

function clampN(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function clampHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : fallback;
}

function pickEnum<T extends string>(v: unknown, valid: readonly T[], fallback: T): T {
  return typeof v === 'string' && (valid as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function sanitizeMaterialSlotOverride(
  raw: unknown,
  fallback: MaterialSlotOverride
): MaterialSlotOverride {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const r = raw as Partial<MaterialSlotOverride>;
  return {
    materialIndex: fallback.materialIndex,
    name: typeof r.name === 'string' && r.name ? r.name : fallback.name,
    role: pickEnum(
      r.role,
      ['cloth', 'skin', 'face', 'hair', 'eye', 'metal', 'accessory'],
      fallback.role
    ),
    overrideEnabled:
      typeof r.overrideEnabled === 'boolean' ? r.overrideEnabled : fallback.overrideEnabled,
    roughnessOverride:
      typeof r.roughnessOverride === 'number' && r.roughnessOverride < 0
        ? -1
        : clampN(r.roughnessOverride, 0.04, 1.0, fallback.roughnessOverride),
    specularOverride: clampN(r.specularOverride, 0, 2.5, fallback.specularOverride),
    clearcoatOverride: clampN(r.clearcoatOverride, 0, 2.5, fallback.clearcoatOverride),
    sssWeight: clampN(r.sssWeight, 0, 2.5, fallback.sssWeight),
    hairAnisoWeight: clampN(r.hairAnisoWeight, 0, 2.5, fallback.hairAnisoWeight),
    wetnessWeight: clampN(r.wetnessWeight, 0, 2.5, fallback.wetnessWeight),
    toonWeight: clampN(r.toonWeight, 0, 2.5, fallback.toonWeight),
    rimWeight: clampN(r.rimWeight, 0, 2.5, fallback.rimWeight),
    normalStrength: clampN(r.normalStrength, 0, 2.5, fallback.normalStrength),
    outlineWeight: clampN(r.outlineWeight, 0, 2.5, fallback.outlineWeight),
  };
}

export function sanitizeAdvancedRenderConfig(
  raw: unknown,
  fallback: AdvancedRenderConfig = DEFAULT_ADVANCED_RENDER_CONFIG
): AdvancedRenderConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      quality: { ...fallback.quality },
      skin: { ...fallback.skin },
      wetCoat: { ...fallback.wetCoat },
      hair: { ...fallback.hair },
      toon: { ...fallback.toon },
      lighting: { ...fallback.lighting },
      colorGrading: { ...fallback.colorGrading },
      depthFx: { ...fallback.depthFx },
    };
  }

  const r = raw as Partial<AdvancedRenderConfig>;
  const fq = fallback.quality;
  const iq = r.quality;
  const quality: RenderQualityProfileConfig =
    iq && typeof iq === 'object'
      ? {
          presetId: pickEnum(
            iq.presetId,
            ['low_battery', 'balanced_mobile', 'high_studio', 'ultra_cinema'],
            fq.presetId
          ),
          shaderComplexity: pickEnum(iq.shaderComplexity, ['minimal', 'standard', 'full'], fq.shaderComplexity),
          textureResolutionTier: pickEnum(
            iq.textureResolutionTier,
            ['512', '1024', '2048', 'native'],
            fq.textureResolutionTier
          ),
          dynamicResolutionEnabled:
            typeof iq.dynamicResolutionEnabled === 'boolean'
              ? iq.dynamicResolutionEnabled
              : fq.dynamicResolutionEnabled,
          dynamicResTargetFps: Math.round(clampN(iq.dynamicResTargetFps, 24, 60, fq.dynamicResTargetFps)),
          dynamicResMinScale: clampN(iq.dynamicResMinScale, 0.4, 0.95, fq.dynamicResMinScale),
          maxAnisotropy: Math.round(clampN(iq.maxAnisotropy, 1, 8, fq.maxAnisotropy)),
          shadowQuality: pickEnum(iq.shadowQuality, ['off', '512', '1024', '2048'], fq.shadowQuality),
          outlinePassEnabled:
            typeof iq.outlinePassEnabled === 'boolean' ? iq.outlinePassEnabled : fq.outlinePassEnabled,
          postFxPrecision: pickEnum(
            iq.postFxPrecision,
            ['fast_rgba8', 'balanced', 'cinema_hdr'],
            fq.postFxPrecision
          ),
          specularAntialiasing: clampN(iq.specularAntialiasing, 0, 1.5, fq.specularAntialiasing),
        }
      : { ...fq };

  const fs = fallback.skin;
  const is = r.skin;
  const skin: AdvancedSkinShaderConfig =
    is && typeof is === 'object'
      ? {
          enabled: typeof is.enabled === 'boolean' ? is.enabled : fs.enabled,
          presetId: pickEnum(
            is.presetId,
            ['porcelain_anime', 'soft_peach', 'sunlit_studio', 'velvet_sss'],
            fs.presetId
          ),
          sssStrength: clampN(is.sssStrength, 0, 2.0, fs.sssStrength),
          sssRadius: clampN(is.sssRadius, 0.05, 1.5, fs.sssRadius),
          sssTint: clampHex(is.sssTint, fs.sssTint),
          softLightingWrap: clampN(is.softLightingWrap, 0, 1.5, fs.softLightingWrap),
          skinRoughness: clampN(is.skinRoughness, 0.08, 0.95, fs.skinRoughness),
          specularResponse: clampN(is.specularResponse, 0, 2.0, fs.specularResponse),
          microfacetBrdfBoost: clampN(is.microfacetBrdfBoost, 0, 2.0, fs.microfacetBrdfBoost),
          fresnelIntensity: clampN(is.fresnelIntensity, 0, 2.0, fs.fresnelIntensity),
          fresnelPower: clampN(is.fresnelPower, 1.2, 6.0, fs.fresnelPower),
          softHighlightGain: clampN(is.softHighlightGain, 0, 2.0, fs.softHighlightGain),
          microdetailStrength: clampN(is.microdetailStrength, 0, 1.5, fs.microdetailStrength),
          microdetailScale: clampN(is.microdetailScale, 6, 64, fs.microdetailScale),
          faceSoftnessBias: clampN(is.faceSoftnessBias, 0, 1.5, fs.faceSoftnessBias),
        }
      : { ...fs };

  const fw = fallback.wetCoat;
  const iw = r.wetCoat;
  const wetCoat: WetSkinClearcoatConfig =
    iw && typeof iw === 'object'
      ? {
          enabled: typeof iw.enabled === 'boolean' ? iw.enabled : fw.enabled,
          presetId: pickEnum(
            iw.presetId,
            ['dewy_fresh', 'rain_mist', 'studio_sweat', 'glass_glow'],
            fw.presetId
          ),
          clearcoatStrength: clampN(iw.clearcoatStrength, 0, 2.0, fw.clearcoatStrength),
          clearcoatRoughness: clampN(iw.clearcoatRoughness, 0.02, 0.65, fw.clearcoatRoughness),
          specularIntensity: clampN(iw.specularIntensity, 0, 2.5, fw.specularIntensity),
          fresnelReflections: clampN(iw.fresnelReflections, 0, 2.0, fw.fresnelReflections),
          wetnessMaskMode: pickEnum(
            iw.wetnessMaskMode,
            ['full_body', 'upper_glow', 'sweat_streaks', 'collar_shoulders'],
            fw.wetnessMaskMode
          ),
          wetMaskThreshold: clampN(iw.wetMaskThreshold, 0, 0.9, fw.wetMaskThreshold),
          wetMaskContrast: clampN(iw.wetMaskContrast, 0.1, 1.5, fw.wetMaskContrast),
          dropletMicroRelief: clampN(iw.dropletMicroRelief, 0, 1.5, fw.dropletMicroRelief),
          saturationPreserve: clampN(iw.saturationPreserve, 0.4, 1.2, fw.saturationPreserve),
          albedoDarkenLimit: clampN(iw.albedoDarkenLimit, 0, 0.4, fw.albedoDarkenLimit),
          wetClothingBleed: clampN(iw.wetClothingBleed, 0, 1.0, fw.wetClothingBleed),
          rainSlideSpeed: clampN(iw.rainSlideSpeed, 0, 1.5, fw.rainSlideSpeed),
          wetGlowBoost: clampN(iw.wetGlowBoost, 0.2, 2.5, fw.wetGlowBoost),
          wetTintColor: clampHex(iw.wetTintColor, fw.wetTintColor),
          wetTintMix: clampN(iw.wetTintMix, 0, 1.0, fw.wetTintMix),
        }
      : { ...fw };

  const fh = fallback.hair;
  const ih = r.hair;
  const hair: AdvancedHairShaderConfig =
    ih && typeof ih === 'object'
      ? {
          enabled: typeof ih.enabled === 'boolean' ? ih.enabled : fh.enabled,
          presetId: pickEnum(
            ih.presetId,
            ['silky_idol', 'dual_halo', 'velvet_strands', 'crisp_anime'],
            fh.presetId
          ),
          anisotropyStrength: clampN(ih.anisotropyStrength, 0, 2.0, fh.anisotropyStrength),
          primaryRoughness: clampN(ih.primaryRoughness, 0.05, 0.85, fh.primaryRoughness),
          primarySpecular: clampN(ih.primarySpecular, 0, 2.5, fh.primarySpecular),
          primaryHighlightShift: clampN(ih.primaryHighlightShift, -0.45, 0.45, fh.primaryHighlightShift),
          secondaryLobeIntensity: clampN(ih.secondaryLobeIntensity, 0, 2.0, fh.secondaryLobeIntensity),
          secondaryLobeShift: clampN(ih.secondaryLobeShift, -0.55, 0.45, fh.secondaryLobeShift),
          secondaryLobeTintMix: clampN(ih.secondaryLobeTintMix, 0, 1.2, fh.secondaryLobeTintMix),
          fresnelRimIntensity: clampN(ih.fresnelRimIntensity, 0, 2.0, fh.fresnelRimIntensity),
          fresnelRimWidth: clampN(ih.fresnelRimWidth, 1.2, 6.0, fh.fresnelRimWidth),
          translucencyStrength: clampN(ih.translucencyStrength, 0, 1.8, fh.translucencyStrength),
          normalDetailStrength: clampN(ih.normalDetailStrength, 0, 1.5, fh.normalDetailStrength),
          strandFrequency: clampN(ih.strandFrequency, 8, 64, fh.strandFrequency),
        }
      : { ...fh };

  const ft = fallback.toon;
  const it = r.toon;
  const toon: AnimeToonConfig =
    it && typeof it === 'object'
      ? {
          enabled: typeof it.enabled === 'boolean' ? it.enabled : ft.enabled,
          presetId: pickEnum(
            it.presetId,
            ['faithful_mmd', 'modern_hybrid', 'pastel_cel', 'ink_graphic'],
            ft.presetId
          ),
          rampMode: pickEnum(
            it.rampMode,
            ['procedural_smooth', 'pmx_sharp_cel', 'soft_watercolor'],
            ft.rampMode
          ),
          celBands: Math.round(clampN(it.celBands, 2, 6, ft.celBands)),
          shadowTransitionSoftness: clampN(it.shadowTransitionSoftness, 0.01, 0.45, ft.shadowTransitionSoftness),
          shadowShiftBias: clampN(it.shadowShiftBias, -0.25, 0.35, ft.shadowShiftBias),
          shadowDarkness: clampN(it.shadowDarkness, 0.02, 0.85, ft.shadowDarkness),
          shadowTint: clampHex(it.shadowTint, ft.shadowTint),
          toonWarmth: clampN(it.toonWarmth, 0, 1.5, ft.toonWarmth),
          rimIntensity: clampN(it.rimIntensity, 0, 2.5, ft.rimIntensity),
          rimWidth: clampN(it.rimWidth, 1.2, 6.0, ft.rimWidth),
          rimThreshold: clampN(it.rimThreshold, 0.05, 0.85, ft.rimThreshold),
          hybridPbrMix: clampN(it.hybridPbrMix, 0, 1.0, ft.hybridPbrMix),
          outlineEnabled: typeof it.outlineEnabled === 'boolean' ? it.outlineEnabled : ft.outlineEnabled,
          outlineWidth: clampN(it.outlineWidth, 0.1, 3.0, ft.outlineWidth),
          outlineColor: clampHex(it.outlineColor, ft.outlineColor),
          outlineDistanceFade: clampN(it.outlineDistanceFade, 4, 60, ft.outlineDistanceFade),
          hdOutlineEnabled:
            !isMobileDevice && typeof it.hdOutlineEnabled === 'boolean'
              ? it.hdOutlineEnabled
              : false,
          outlineHdResScale: clampN(it.outlineHdResScale, 0.5, 2.0, ft.outlineHdResScale),
          outlineMinScreenPx: clampN(it.outlineMinScreenPx, 0.3, 3.5, ft.outlineMinScreenPx),
          outlineMaxScreenPx: clampN(it.outlineMaxScreenPx, 1.5, 10.0, ft.outlineMaxScreenPx),
          outlineDistanceScale: clampN(it.outlineDistanceScale, 0.0, 1.0, ft.outlineDistanceScale),
          outlineOpacity: clampN(it.outlineOpacity, 0.15, 1.0, ft.outlineOpacity),
          outlineSoftness: clampN(it.outlineSoftness, 0.0, 1.0, ft.outlineSoftness),
          outlineFaceWeight: clampN(it.outlineFaceWeight, 0.0, 1.5, ft.outlineFaceWeight),
          outlineHairWeight: clampN(it.outlineHairWeight, 0.2, 2.0, ft.outlineHairWeight),
          outlineDepthBias: clampN(it.outlineDepthBias, 0.0, 3.0, ft.outlineDepthBias),
        }
      : { ...ft };

  const fl = fallback.lighting;
  const il = r.lighting;
  const lighting: AdvancedLightingConfig =
    il && typeof il === 'object'
      ? {
          presetId: pickEnum(
            il.presetId,
            ['studio_three_point', 'idol_warm_stage', 'cyber_cool_rim', 'soft_dramatic', 'golden_hour'],
            fl.presetId
          ),
          keyIntensity: clampN(il.keyIntensity, 0, 3.0, fl.keyIntensity),
          keyColor: clampHex(il.keyColor, fl.keyColor),
          keyAzimuthDeg: clampN(il.keyAzimuthDeg, -180, 180, fl.keyAzimuthDeg),
          keyElevationDeg: clampN(il.keyElevationDeg, 5, 85, fl.keyElevationDeg),
          fillEnabled: typeof il.fillEnabled === 'boolean' ? il.fillEnabled : fl.fillEnabled,
          fillIntensity: clampN(il.fillIntensity, 0, 2.0, fl.fillIntensity),
          fillColor: clampHex(il.fillColor, fl.fillColor),
          fillAzimuthDeg: clampN(il.fillAzimuthDeg, -180, 180, fl.fillAzimuthDeg),
          fillElevationDeg: clampN(il.fillElevationDeg, -20, 80, fl.fillElevationDeg),
          rimEnabled: typeof il.rimEnabled === 'boolean' ? il.rimEnabled : fl.rimEnabled,
          rimIntensity: clampN(il.rimIntensity, 0, 2.5, fl.rimIntensity),
          rimColor: clampHex(il.rimColor, fl.rimColor),
          rimWidth: clampN(il.rimWidth, 1.2, 6.0, fl.rimWidth),
          pointEnabled: typeof il.pointEnabled === 'boolean' ? il.pointEnabled : fl.pointEnabled,
          pointIntensity: clampN(il.pointIntensity, 0, 3.5, fl.pointIntensity),
          pointColor: clampHex(il.pointColor, fl.pointColor),
          pointRadius: clampN(il.pointRadius, 1.0, 16.0, fl.pointRadius),
          pointPosX: clampN(il.pointPosX, -5.0, 5.0, fl.pointPosX),
          pointPosY: clampN(il.pointPosY, 0.2, 5.0, fl.pointPosY),
          pointPosZ: clampN(il.pointPosZ, -5.0, 5.0, fl.pointPosZ),
          spotEnabled: typeof il.spotEnabled === 'boolean' ? il.spotEnabled : fl.spotEnabled,
          spotIntensity: clampN(il.spotIntensity, 0, 3.5, fl.spotIntensity),
          spotColor: clampHex(il.spotColor, fl.spotColor),
          spotAngleDeg: clampN(il.spotAngleDeg, 10, 75, fl.spotAngleDeg),
          spotPenumbra: clampN(il.spotPenumbra, 0, 1.0, fl.spotPenumbra),
          hdrEnvEnabled: typeof il.hdrEnvEnabled === 'boolean' ? il.hdrEnvEnabled : fl.hdrEnvEnabled,
          hdrEnvIntensity: clampN(il.hdrEnvIntensity, 0, 2.5, fl.hdrEnvIntensity),
          ambientOcclusionStrength: clampN(il.ambientOcclusionStrength, 0, 1.8, fl.ambientOcclusionStrength),
          contactShadowStrength: clampN(il.contactShadowStrength, 0, 1.5, fl.contactShadowStrength),
          shadowQuality: pickEnum(il.shadowQuality, ['off', '512', '1024', '2048'], fl.shadowQuality),
          shadowBias: clampN(il.shadowBias, -0.004, 0.002, fl.shadowBias),
          shadowSoftness: clampN(il.shadowSoftness, 0.25, 2.5, fl.shadowSoftness),
        }
      : { ...fl };

  const fc = fallback.colorGrading;
  const ic = r.colorGrading;
  const colorGrading: ColorGradingPostConfig =
    ic && typeof ic === 'object'
      ? {
          exposure: clampN(ic.exposure, 0.5, 2.2, fc.exposure),
          colorGradingEnabled:
            typeof ic.colorGradingEnabled === 'boolean' ? ic.colorGradingEnabled : fc.colorGradingEnabled,
          colorPresetId: pickEnum(
            ic.colorPresetId,
            ['natural', 'anime_pop', 'warm_film', 'cool_cinema', 'vivid_stage'],
            fc.colorPresetId
          ),
          temperature: clampN(ic.temperature, -0.6, 0.6, fc.temperature),
          tint: clampN(ic.tint, -0.6, 0.6, fc.tint),
          saturation: clampN(ic.saturation, 0.3, 1.8, fc.saturation),
          vibrance: clampN(ic.vibrance, -0.5, 0.8, fc.vibrance),
          contrast: clampN(ic.contrast, 0.65, 1.5, fc.contrast),
          shadowLift: clampN(ic.shadowLift, -0.15, 0.15, fc.shadowLift),
          highlightGain: clampN(ic.highlightGain, 0.65, 1.5, fc.highlightGain),
          gamma: clampN(ic.gamma, 0.75, 1.35, fc.gamma),
          vignetteEnabled: typeof ic.vignetteEnabled === 'boolean' ? ic.vignetteEnabled : fc.vignetteEnabled,
          vignetteIntensity: clampN(ic.vignetteIntensity, 0, 1.0, fc.vignetteIntensity),
          vignetteSmoothness: clampN(ic.vignetteSmoothness, 0.15, 1.0, fc.vignetteSmoothness),
          vignetteRoundness: clampN(ic.vignetteRoundness, 0.25, 1.2, fc.vignetteRoundness),
        }
      : { ...fc };

  const fd = fallback.depthFx;
  const id = r.depthFx;
  const depthFx: DepthPostEffectsConfig =
    id && typeof id === 'object'
      ? {
          dofEnabled: typeof id.dofEnabled === 'boolean' ? id.dofEnabled : fd.dofEnabled,
          dofFocusDistance: clampN(id.dofFocusDistance, 0.5, 12.0, fd.dofFocusDistance),
          dofFocalRange: clampN(id.dofFocalRange, 0.2, 5.0, fd.dofFocalRange),
          dofBlurStrength: clampN(id.dofBlurStrength, 0, 1.5, fd.dofBlurStrength),
          dofBokehEdge: clampN(id.dofBokehEdge, 0, 1.0, fd.dofBokehEdge),
          ssaoEnabled: typeof id.ssaoEnabled === 'boolean' ? id.ssaoEnabled : fd.ssaoEnabled,
          ssaoIntensity: clampN(id.ssaoIntensity, 0, 1.8, fd.ssaoIntensity),
          ssaoRadius: clampN(id.ssaoRadius, 0.1, 1.8, fd.ssaoRadius),
          ssaoBias: clampN(id.ssaoBias, 0.005, 0.15, fd.ssaoBias),
          ssrEnabled: typeof id.ssrEnabled === 'boolean' ? id.ssrEnabled : fd.ssrEnabled,
          ssrIntensity: clampN(id.ssrIntensity, 0, 1.5, fd.ssrIntensity),
          ssrMaxSteps: Math.round(clampN(id.ssrMaxSteps, 2, 8, fd.ssrMaxSteps)),
          ssrRoughnessCutoff: clampN(id.ssrRoughnessCutoff, 0.1, 0.9, fd.ssrRoughnessCutoff),
          ssrEdgeFade: clampN(id.ssrEdgeFade, 0.05, 0.65, fd.ssrEdgeFade),
        }
      : { ...fd };

  return {
    quality,
    skin,
    wetCoat,
    hair,
    toon,
    lighting,
    colorGrading,
    depthFx,
  };
}
