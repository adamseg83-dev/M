import {
  CrowdSilhouetteConfig,
  DEFAULT_STAGE_PROPERTIES,
  ExperimentalSettings,
  FloorGroundingConfig,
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
  StageAdvancedConfig,
  StageAutoLuminousConfig,
  StageBackdrop,
  StageFloorPattern,
  StageFloorReflectionConfig,
  StageFloorShape,
  StageFloorType,
  StageParticleType,
  StagePropTransformConfig,
  StageThemeConfig,
} from '../types';
import { detectIsMobileRuntime } from './mmdCommon';

const PARTICLE_TYPES: StageParticleType[] = [
  'love',
  'sakura',
  'ice',
  'fire',
  'star',
  'ember',
  'bubble',
];

const STAGE_ADJECTIVES = [
  'Cyber',
  'Sakura',
  'Crystal',
  'Inferno',
  'Starlight',
  'Velvet',
  'Aurora',
  'Midnight',
  'Prism',
  'Sapphire',
  'Ruby',
  'Emerald',
  'Solar',
  'Arctic',
  'Amethyst',
  'Platinum',
  'Crimson',
  'Cobalt',
  'Neon',
  'Lunar',
];

const STAGE_PLACES = [
  'Dome',
  'Runway',
  'Pavilion',
  'Sanctuary',
  'Arena',
  'Lounge',
  'Atrium',
  'Gallery',
  'Horizon',
  'Club',
];

function hslToHex(hDeg: number, sPct: number, lPct: number): string {
  const h = ((hDeg % 360) + 360) % 360 / 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (x: number) =>
    Math.round(Math.max(0, Math.min(1, x)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// Golden-angle hue distribution so every one of the 100 stage themes has a distinct color pair,
// floor undertone, groove-fog tint, particle type, size, speed, and neon glow intensity.
export function generate100StageThemes(): StageThemeConfig[] {
  const themes: StageThemeConfig[] = [];
  const splitOffsets = [137.5, 48, 175, 88, 212];

  for (let i = 0; i < 100; i++) {
    const id = i + 1;
    const baseHue = (i * 137.508 + (i % 5) * 19.3) % 360;
    const secHue = (baseHue + splitOffsets[i % splitOffsets.length]) % 360;
    const fogHue = (baseHue + 28) % 360;

    const satPrimary = 78 + ((i * 7) % 20);
    const lumPrimary = 54 + ((i * 5) % 14);
    const satSec = 74 + ((i * 11) % 22);
    const lumSec = 56 + ((i * 3) % 14);

    const primaryColor = hslToHex(baseHue, satPrimary, lumPrimary);
    const secondaryColor = hslToHex(secHue, satSec, lumSec);
    const floorColor = hslToHex((baseHue + 8) % 360, 32 + (i % 24), 10 + (i % 9));
    const fogColor = hslToHex(fogHue, 68 + (i % 22), 38 + (i % 16));

    // Mix particle shapes cleanly while aligning fire/ice/sakura/love aesthetically when hue matches
    let particleType = PARTICLE_TYPES[(i + Math.floor(i / 7)) % PARTICLE_TYPES.length];
    if (i % 7 === 1 && baseHue > 305 && baseHue < 355) particleType = 'sakura';
    else if (i % 7 === 2 && baseHue >= 185 && baseHue <= 225) particleType = 'ice';
    else if (i % 7 === 3 && baseHue >= 10 && baseHue <= 42) particleType = 'fire';

    const adj = STAGE_ADJECTIVES[i % STAGE_ADJECTIVES.length];
    const place = STAGE_PLACES[Math.floor(i / 10) % STAGE_PLACES.length];
    const seriesNum = Math.floor(i / 20) + 1;
    const name = `${String(id).padStart(2, '0')} · ${adj} ${place}${seriesNum > 1 ? ` ${seriesNum}` : ''}`;

    const particleSize = Number((0.75 + ((i * 17) % 11) * 0.08).toFixed(2));
    const particleSpeed = Number((0.65 + ((i * 13) % 10) * 0.11).toFixed(2));
    const particleGlow = Number((0.95 + ((i * 19) % 11) * 0.11).toFixed(2));

    themes.push({
      themeId: id,
      name,
      primaryColor,
      secondaryColor,
      floorColor,
      fogColor,
      particleType,
      particleSize,
      particleSpeed,
      particleGlow,
    });
  }
  return themes;
}

export const ALL_STAGE_THEMES: StageThemeConfig[] = generate100StageThemes();

export interface ModularStageVariantInfo {
  id: ModularStageVariant;
  label: string;
  tag: string;
  summary: string;
}

export const MODULAR_STAGE_VARIANTS: readonly ModularStageVariantInfo[] = [
  {
    id: 'classic_room',
    label: 'Atelier Salon',
    tag: 'BASE',
    summary: 'Clean chamfered plinth, fluted pilasters & soft glass',
  },
  {
    id: 'neon_catwalk',
    label: 'Runway Pavilion',
    tag: 'ALT 1',
    summary: 'Stepped runway deck & sculpted overhead arches',
  },
  {
    id: 'halo_arena',
    label: 'Celestial Halo',
    tag: 'ALT 2',
    summary: 'Floating twin brass halos & slender perimeter spires',
  },
  {
    id: 'prism_shrine',
    label: 'Archway Sanctuary',
    tag: 'ALT 3',
    summary: 'Double crescent portal arch & delicate suspended prisms',
  },
  {
    id: 'skydeck_monolith',
    label: 'Glass Colonnade',
    tag: 'ALT 4',
    summary: 'Slender colonnade columns, ceiling ribs & oculus ring',
  },
];

export interface KawaiiMoodPreset {
  id: string;
  label: string;
  subtitle: string;
  backdrop: StageBackdrop;
  primary: string;
  secondary: string;
  floor: string;
  skyTop: string;
  skyHorizon: string;
  floorFinish: KawaiiFloorFinish;
  floorPattern: StageFloorPattern;
  ringStyle: KawaiiRingStyle;
  trimStyle: KawaiiTrimStyle;
  keyLightWarmth: number;
  floorAmbient: number;
  spotlightIntensity: number;
  neonGlow: number;
  fogDensity: number;
  particleDensity: number;
}

export const KAWAII_ELEGANT_MOODS: readonly KawaiiMoodPreset[] = [
  {
    id: 'rose_quartz',
    label: 'Rose Quartz',
    subtitle: 'Pearl rose & lilac mist',
    backdrop: 'vanilla_normal',
    primary: '#f472b6',
    secondary: '#d8b4fe',
    floor: '#f5dbe8',
    skyTop: '#120a1c',
    skyHorizon: '#42203b',
    floorFinish: 'pearl',
    floorPattern: 'clean',
    ringStyle: 'double_halo',
    trimStyle: 'silk_minimal',
    keyLightWarmth: 0.62,
    floorAmbient: 0.24,
    spotlightIntensity: 0.9,
    neonGlow: 0.85,
    fogDensity: 0.42,
    particleDensity: 0.72,
  },
  {
    id: 'moonlight_pearl',
    label: 'Moonlight Pearl',
    subtitle: 'Silver ivory & cool mist',
    backdrop: 'crystal_prism',
    primary: '#bae6fd',
    secondary: '#f1f5f9',
    floor: '#e6eef5',
    skyTop: '#0b1220',
    skyHorizon: '#23344d',
    floorFinish: 'marble',
    floorPattern: 'clean',
    ringStyle: 'minimal_hairline',
    trimStyle: 'silk_minimal',
    keyLightWarmth: 0.25,
    floorAmbient: 0.28,
    spotlightIntensity: 0.85,
    neonGlow: 0.7,
    fogDensity: 0.35,
    particleDensity: 0.6,
  },
  {
    id: 'sakura_silk',
    label: 'Sakura Silk',
    subtitle: 'Blush petals & soft twilight',
    backdrop: 'sakura_dream',
    primary: '#f9a8d4',
    secondary: '#fed7aa',
    floor: '#fce7f0',
    skyTop: '#160b16',
    skyHorizon: '#52223d',
    floorFinish: 'satin',
    floorPattern: 'petals',
    ringStyle: 'stepped_dais',
    trimStyle: 'silk_minimal',
    keyLightWarmth: 0.72,
    floorAmbient: 0.26,
    spotlightIntensity: 0.92,
    neonGlow: 0.78,
    fogDensity: 0.46,
    particleDensity: 0.82,
  },
  {
    id: 'champagne_dusk',
    label: 'Champagne Dusk',
    subtitle: 'Gold sunset & velvet plum',
    backdrop: 'sunset_idol',
    primary: '#f6c177',
    secondary: '#eb99a7',
    floor: '#f3e1d4',
    skyTop: '#1a0e1a',
    skyHorizon: '#5c2c35',
    floorFinish: 'marble',
    floorPattern: 'rays',
    ringStyle: 'stepped_dais',
    trimStyle: 'celestial_aura',
    keyLightWarmth: 0.92,
    floorAmbient: 0.25,
    spotlightIntensity: 1.0,
    neonGlow: 0.82,
    fogDensity: 0.48,
    particleDensity: 0.65,
  },
  {
    id: 'lavender_mist',
    label: 'Lavender Mist',
    subtitle: 'Soft orchid & fairy wings',
    backdrop: 'butterfly_fairy',
    primary: '#c4b5fd',
    secondary: '#f9a8d4',
    floor: '#e7e0f5',
    skyTop: '#0f0a1d',
    skyHorizon: '#312154',
    floorFinish: 'pearl',
    floorPattern: 'stars',
    ringStyle: 'double_halo',
    trimStyle: 'celestial_aura',
    keyLightWarmth: 0.42,
    floorAmbient: 0.25,
    spotlightIntensity: 0.88,
    neonGlow: 0.85,
    fogDensity: 0.44,
    particleDensity: 0.75,
  },
  {
    id: 'aurora_glass',
    label: 'Aurora Glass',
    subtitle: 'Glacial mint & soft cyan',
    backdrop: 'aurora_borealis',
    primary: '#6ee7b7',
    secondary: '#7dd3fc',
    floor: '#d8f1eb',
    skyTop: '#07131a',
    skyHorizon: '#144045',
    floorFinish: 'frosted_grid',
    floorPattern: 'clean',
    ringStyle: 'minimal_hairline',
    trimStyle: 'silk_minimal',
    keyLightWarmth: 0.3,
    floorAmbient: 0.26,
    spotlightIntensity: 0.88,
    neonGlow: 0.8,
    fogDensity: 0.4,
    particleDensity: 0.68,
  },
  {
    id: 'obsidian_gold',
    label: 'Obsidian Gold',
    subtitle: 'Warm brass on dark slate',
    backdrop: 'midnight_galaxy',
    primary: '#e8c27a',
    secondary: '#fff0d4',
    floor: '#26232c',
    skyTop: '#08070c',
    skyHorizon: '#292233',
    floorFinish: 'velvet_dark',
    floorPattern: 'rays',
    ringStyle: 'stepped_dais',
    trimStyle: 'silk_minimal',
    keyLightWarmth: 0.88,
    floorAmbient: 0.2,
    spotlightIntensity: 1.08,
    neonGlow: 0.88,
    fogDensity: 0.36,
    particleDensity: 0.55,
  },
  {
    id: 'ruby_opera',
    label: 'Ruby Opera',
    subtitle: 'Velvet crimson concert',
    backdrop: 'idol_concert',
    primary: '#fb7185',
    secondary: '#f9a8d4',
    floor: '#3b1824',
    skyTop: '#12050b',
    skyHorizon: '#4f1229',
    floorFinish: 'velvet_dark',
    floorPattern: 'clean',
    ringStyle: 'double_halo',
    trimStyle: 'ember_groove',
    keyLightWarmth: 0.72,
    floorAmbient: 0.18,
    spotlightIntensity: 1.12,
    neonGlow: 0.96,
    fogDensity: 0.52,
    particleDensity: 0.7,
  },
];

export interface ModularElegantPreset {
  id: string;
  label: string;
  subtitle: string;
  variant: ModularStageVariant;
  floorType: StageFloorType;
  floorShape: StageFloorShape;
  wallStyle: ModularWallStyle;
  ceilingStyle: ModularCeilingStyle;
  trimStyle: ModularTrimStyle;
  accentMetal: ModularAccentMetal;
  envMood: ModularEnvMood;
  primaryColor: string;
  secondaryColor: string;
  floorColor: string;
  wallColor: string;
  fogColor: string;
  wallEnabled: boolean;
  ceilingEnabled: boolean;
  plinthEnabled: boolean;
  particleTypeOverride: 'auto' | StageParticleType;
  particleMotion: ModularParticleMotion;
  reflectiveReflection: number;
}

export const MODULAR_ELEGANT_PRESETS: readonly ModularElegantPreset[] = [
  {
    id: 'atelier_ivory',
    label: 'Atelier Ivory',
    subtitle: 'Bright marble gallery & gold trim',
    variant: 'classic_room',
    floorType: 'marble',
    floorShape: 'circle',
    wallStyle: 'fluted_panels',
    ceilingStyle: 'canopy_oculus',
    trimStyle: 'champagne_metal',
    accentMetal: 'champagne_gold',
    envMood: 'pearl_studio',
    primaryColor: '#e6c28b',
    secondaryColor: '#f5ebe0',
    floorColor: '#f2eee9',
    wallColor: '#e7e1d8',
    fogColor: '#e8dfd5',
    wallEnabled: true,
    ceilingEnabled: false,
    plinthEnabled: true,
    particleTypeOverride: 'star',
    particleMotion: 'float',
    reflectiveReflection: 0.25,
  },
  {
    id: 'obsidian_gold_hall',
    label: 'Obsidian Gold',
    subtitle: 'Slate runway & warm brass arches',
    variant: 'neon_catwalk',
    floorType: 'slate',
    floorShape: 'octagon',
    wallStyle: 'open_pillars',
    ceilingStyle: 'ring_truss',
    trimStyle: 'champagne_metal',
    accentMetal: 'champagne_gold',
    envMood: 'warm_champagne',
    primaryColor: '#e8be76',
    secondaryColor: '#fff1d6',
    floorColor: '#1f1d24',
    wallColor: '#19171e',
    fogColor: '#362a26',
    wallEnabled: true,
    ceilingEnabled: true,
    plinthEnabled: true,
    particleTypeOverride: 'ember',
    particleMotion: 'rise',
    reflectiveReflection: 0.32,
  },
  {
    id: 'rose_runway',
    label: 'Rose Runway',
    subtitle: 'Pearl rose pavilion & soft halos',
    variant: 'neon_catwalk',
    floorType: 'pearl',
    floorShape: 'square',
    wallStyle: 'frosted_glass',
    ceilingStyle: 'canopy_oculus',
    trimStyle: 'minimal_hairline',
    accentMetal: 'rose_gold',
    envMood: 'twilight_rose',
    primaryColor: '#f4a2b8',
    secondaryColor: '#e9d5ff',
    floorColor: '#f4eaee',
    wallColor: '#362133',
    fogColor: '#6d3f59',
    wallEnabled: true,
    ceilingEnabled: false,
    plinthEnabled: true,
    particleTypeOverride: 'sakura',
    particleMotion: 'fall',
    reflectiveReflection: 0.28,
  },
  {
    id: 'celestial_pearl',
    label: 'Celestial Halo',
    subtitle: 'Floating silver halos & mist',
    variant: 'halo_arena',
    floorType: 'marble',
    floorShape: 'circle',
    wallStyle: 'open_pillars',
    ceilingStyle: 'ring_truss',
    trimStyle: 'luminous_glow',
    accentMetal: 'silver',
    envMood: 'velvet_indigo',
    primaryColor: '#a5d8ff',
    secondaryColor: '#d0bfff',
    floorColor: '#d7e2f0',
    wallColor: '#181c30',
    fogColor: '#2d375c',
    wallEnabled: true,
    ceilingEnabled: false,
    plinthEnabled: true,
    particleTypeOverride: 'star',
    particleMotion: 'float',
    reflectiveReflection: 0.3,
  },
  {
    id: 'kyoto_sanctuary',
    label: 'Kyoto Sanctuary',
    subtitle: 'Crescent portal & falling sakura',
    variant: 'prism_shrine',
    floorType: 'pearl',
    floorShape: 'hexagon',
    wallStyle: 'frosted_glass',
    ceilingStyle: 'ribbed_dome',
    trimStyle: 'minimal_hairline',
    accentMetal: 'rose_gold',
    envMood: 'twilight_rose',
    primaryColor: '#f9a8d4',
    secondaryColor: '#fde68a',
    floorColor: '#281f29',
    wallColor: '#241a28',
    fogColor: '#4c2c44',
    wallEnabled: true,
    ceilingEnabled: false,
    plinthEnabled: true,
    particleTypeOverride: 'sakura',
    particleMotion: 'fall',
    reflectiveReflection: 0.22,
  },
  {
    id: 'glass_colonnade',
    label: 'Emerald Atrium',
    subtitle: 'Tall colonnade & frosted cyan glass',
    variant: 'skydeck_monolith',
    floorType: 'mirror',
    floorShape: 'octagon',
    wallStyle: 'frosted_glass',
    ceilingStyle: 'canopy_oculus',
    trimStyle: 'minimal_hairline',
    accentMetal: 'silver',
    envMood: 'emerald_glass',
    primaryColor: '#6ee7b7',
    secondaryColor: '#7dd3fc',
    floorColor: '#1a272a',
    wallColor: '#152528',
    fogColor: '#1f4246',
    wallEnabled: true,
    ceilingEnabled: true,
    plinthEnabled: true,
    particleTypeOverride: 'bubble',
    particleMotion: 'rise',
    reflectiveReflection: 0.42,
  },
];

export const DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG: StageAutoLuminousConfig = {
  enabled: true,
  intensity: 1.85,
  powerThreshold: 100,
  powerCurve: 1.0,
  saturation: 1.32,
  ambientBoost: 0.95,
  diffuseTintMix: 1.0,
  sphereMapStrength: 1.0,
  toonShadowLift: 0.12,
  stageExposure: 1.02,
  stageMorphSpeed: 1.0,
  vmdLightStrength: 1.0,
  stageShadowReceive: true,
  fallbackNeonDetect: false,
  stageScale: 1.0,
  stageOffsetY: 0.0,
  preserveOriginalColors: true,
  neutralLightBalance: 1.0,
  xEmissiveFidelity: 1.0,
  doubleSidedStage: false,
  stageColorSaturation: 1.12,
  stageContrast: 1.08,
  neonAmplifier: 1.45,
  antiWhitePreserve: 0.9,
  stageBloomBoost: 1.35,
  stageBloomSpread: 0.82,
  allowSkyOverlay: false,
  allowParticleOverlay: false,
  allowFloorFogOverlay: false,
  autoGroundStairs: true,
  stairMaxClimb: 1.65,
  stairStepSmoothness: 14.0,
  objectLuminousEnabled: false,
  objectLuminousIntensity: 0.95,
  objectLuminousThreshold: 0.08,
  objectLuminousSaturation: 1.28,
  objectLuminousTarget: 'stage',
};

const isMobileStageViewport = detectIsMobileRuntime();

export const DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG: StageFloorReflectionConfig = {
  enabled: true,
  opacity: 0.58,
  fresnelPower: 1.25,
  heightFade: 2.6,
  blurRadius: 0.28,
  tintColor: '#ffffff',
  brightness: 1.22,
  saturation: 1.15,
  floorOffsetY: 0.010,
  autoMatchStageFloor: true,
  reflectionRadius: 18.0,
  edgeFeather: 0.12,
  resolutionScale: isMobileStageViewport ? 0.65 : 0.75,
  halfRateMobile: true,
  hideMirrorProxyQuads: true,
};

export const DEFAULT_STAGE_PROP_CONFIG: StagePropTransformConfig = {
  elevationY: 0.0,
  scale: 1.0,
  scaleX: 1.0,
  scaleY: 1.0,
  scaleZ: 1.0,
  offsetX: 0.0,
  offsetZ: 0.0,
  rotationY: 0.0,
  rotationX: 0.0,
  rotationZ: 0.0,
  billboardMode: 'fixed',
  emissiveBoost: 1.0,
  doubleSided: true,
  opacity: 1.0,
};

export const DEFAULT_STAGE_ADVANCED_CONFIG: StageAdvancedConfig = {
  stageMode: 'kawaii360',
  modularVariant: 'classic_room',
  kawaiiBackdrop: 'vanilla_normal',
  kawaiiFloorFog: true,
  kawaiiProperties: { ...DEFAULT_STAGE_PROPERTIES },
  stageAutoLuminous: { ...DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG },
  floorReflection: { ...DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG },
  stagePropTransform: { ...DEFAULT_STAGE_PROP_CONFIG },
  tvScreenMode: 'live',
  tvScreenFit: 'cover',
  floorEnabled: true,
  ceilingEnabled: false,
  wallEnabled: false,
  floorShape: 'circle',
  floorType: 'marble',
  floorSize: 10.5,
  wallHeight: 5.0,
  ceilingHeight: 5.4,
  wallOpacity: 0.62,
  ceilingOpacity: 0.68,
  reflectiveReflection: 0.2,
  neonOutlines: true,
  outlineIntensity: 0.82,
  grooveFog: true,
  fogDensity: 0.42,
  themeIndex: 0,
  customColorsEnabled: false,
  primaryColor: '#e6c28b',
  secondaryColor: '#f5ebe0',
  floorColor: '#f2eee9',
  fogColor: '#d9d2e9',
  particleTypeOverride: 'star',
  particleSize: 0.82,
  particleSpeed: 0.65,
  particleGlow: 0.95,
  particleCount: 64,
  wallStyle: 'fluted_panels',
  ceilingStyle: 'canopy_oculus',
  trimStyle: 'minimal_hairline',
  accentMetal: 'champagne_gold',
  envMood: 'midnight',
  plinthEnabled: true,
  plinthRadius: 2.0,
  plinthHeight: 0.08,
  particleMotion: 'float',
  wallColor: '#1b1d28',
};

export const DEFAULT_CROWD_CONFIG: CrowdSilhouetteConfig = {
  enabled: false,
  outlineNeonOnly: false,
  backgroundOpacity: 0.85,
  count: 24,
  cheerSpeed: 1.0,
};

export const DEFAULT_EXPERIMENTAL_SETTINGS: ExperimentalSettings = {
  bloomEnabled: false,
  bloomIntensity: 0.68,
  bloomRadius: 0.52,
  bloomThreshold: 0.56,
  bloomSoftKnee: 0.52,
  bloomClamp: 2.20,
  bloomSaturation: 1.25,
  bloomScatterMix: 0.38,
  bloomFloorReaction: 1.20,
  bloomModelPreserve: 0.48,
  bloomTintMix: 0.22,
  bloomTint: '#66f7ff',
  bloomTarget: 'scene',
  bloomBodyPart: 'all',
  motionBlurEnabled: false,
  motionBlurStrength: 0.90,
  motionBlurTarget: 'model',
  motionBlurBodyPart: 'all',
  motionBlurModelReact: 1.55,
  motionBlurCameraReact: 0.65,
  motionBlurShutterAngle: 0.78,
  motionBlurTrailBleed: 0.50,
  motionBlurMaxRadius: 0.036,
  motionBlurThreshold: 0.0012,
  motionBlurLimbFalloff: 0.26,
  motionBlurTrailFade: 0.55,
  motionBlurEdgeProtect: 0.55,
  motionBlurSamples: 6,
};

export const DEFAULT_FLOOR_GROUNDING_CONFIG: FloorGroundingConfig = {
  enabled: true,
  autoFloorY: true,
  manualFloorY: 0.0,
  footMargin: 0.006,
  pelvisSitMargin: 0.055,
  kneeMargin: 0.045,
  handMargin: 0.025,
  preventHandsClip: true,
  preventHeadClip: true,
  sinkTolerance: 0.008,
  riseSmoothness: 14,
  maxAutoLift: 0.85,
};

function clampFg(v: unknown, min: number, max: number, fb: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
}

export function sanitizeFloorGroundingConfig(
  raw?: Partial<FloorGroundingConfig> | null,
  fallback: FloorGroundingConfig = DEFAULT_FLOOR_GROUNDING_CONFIG
): FloorGroundingConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    autoFloorY: typeof raw.autoFloorY === 'boolean' ? raw.autoFloorY : fallback.autoFloorY,
    manualFloorY: clampFg(raw.manualFloorY, -1.0, 1.5, fallback.manualFloorY),
    footMargin: clampFg(raw.footMargin, -0.05, 0.15, fallback.footMargin),
    pelvisSitMargin: clampFg(raw.pelvisSitMargin, 0.0, 0.25, fallback.pelvisSitMargin),
    kneeMargin: clampFg(raw.kneeMargin, 0.0, 0.18, fallback.kneeMargin),
    handMargin: clampFg(raw.handMargin, 0.0, 0.15, fallback.handMargin),
    preventHandsClip:
      typeof raw.preventHandsClip === 'boolean' ? raw.preventHandsClip : fallback.preventHandsClip,
    preventHeadClip:
      typeof raw.preventHeadClip === 'boolean' ? raw.preventHeadClip : fallback.preventHeadClip,
    sinkTolerance: clampFg(raw.sinkTolerance, 0.0, 0.06, fallback.sinkTolerance),
    riseSmoothness: clampFg(raw.riseSmoothness, 4, 40, fallback.riseSmoothness),
    maxAutoLift: clampFg(raw.maxAutoLift, 0.15, 1.5, fallback.maxAutoLift),
  };
}

