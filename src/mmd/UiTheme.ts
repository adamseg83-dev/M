import {
  FreeViewPlayerConfig,
  HudIconAnimStyle,
  NeonAnimStyle,
  UiHudSettings,
  UiThemePresetId,
  WindowSnapMode,
} from '../types';
import { clampNum } from './mmdCommon';

/**
 * Default UI HUD and Neon Line settings with vibrant cyan/pink cyber styling
 * optimized for 60fps mobile hardware rendering.
 */
export const DEFAULT_UI_HUD_SETTINGS: UiHudSettings = {
  presetId: 'cyber_neon',
  textColor: '#ffffff',
  accentColor: '#00f0ff',        // Primary Cyber Cyan neon border
  secondaryColor: '#ff007f',     // Secondary Hot Pink accent & laser gradient
  neonGlowColor: '#00e5ff',      // Outer cyan halo bloom
  textGlow: 1.2,                 // Crisp typography glow
  textShadowDepth: 1.0,          // Legibility shadow
  neonStrength: 1.8,             // Strong neon glow effect (as requested)
  neonLineSpread: 14,            // 14px outer bloom spread
  neonBorderWidth: 1.5,          // 1.5px sharp border line
  borderOpacity: 0.95,           // 95% opacity for bold outlines
  neonPulseEnabled: false,       // Static zero-drain neon lines by default on mobile
  neonAnimStyle: 'solid_radiant', // Crisp static neon framing without compositor drain
  neonPulseSpeed: 1.0,           // 1.0x animation speed
  neonPulseDepth: 0.65,          // Breathing amplitude
  neonDualColorMix: true,        // Dual-tone color flow
  neonChromaSpeed: 1.0,          // Spectrum rotation speed
  neonCornerGlow: 12,            // 12px cyber corner notches
  neonLineCornerAccent: true,    // Show cyber corners
  neonLaserBarHeight: 2.5,       // 2.5px divider laser line
  neonOrbitIntensity: 1.35,      // Bright orbiting photon beam
  panelBgOpacity: 0.78,          // Sleek glass backing plate
  panelBgColor: '#07080b',       // Deep obsidian tint
  panelBlur: 0,                  // 0px blur for zero phone lag
  panelRadius: 12,               // 12px card curvature
  hudScale: 1.0,                 // Standard HUD scale
  floatingPauseOpacity: 0.95,    // Touch-friendly visibility
  neonPerformanceMode: 'turbo_gpu', // Pure 60fps compositor on mobile
  showTopStats: true,
  windowDraggable: true,
  windowPosX: -1,
  windowPosY: -1,
  windowScale: 0.75,
  windowWidthPx: 328,
  windowMaxHeightPct: 78,
  windowSnapMode: 'top_right',
  windowEdgeSnap: true,
  windowEdgeSnapMargin: 14,
  windowDragOpacity: 0.72,
  windowDragHeaderOnly: true,
  windowCompactMode: false,
  quickHudVisible: true,
  quickFullscreenBtn: true,
  quickCameraModeBtn: true,
  quickResetCamBtn: true,
  quickFullscreenHideUi: false,
  quickFullscreenAutoZen: true,
  quickHudSide: 'left',
  quickHudIconScale: 1.0,
  quickHudButtonGap: 10,
  quickHudBottomOffset: 0,
  quickHudOpacity: 0.96,
  hudIconUniformColor: true,
  hudIconColor: '#00f0ff',
  hudIconCoreColor: '#ffffff',
  hudIconBadgeColor: '#00f0ff',
  hudIconStrokeWidth: 1.35,
  hudIconGlowIntensity: 1.15,
  hudIconAnimEnabled: true,
  hudIconAnimStyle: 'breathe',
  hudIconAnimSpeed: 1.0,
  hudIconBgPlateOpacity: 0.0,
};

export const DEFAULT_FREE_VIEW_PLAYER_CONFIG: FreeViewPlayerConfig = {
  enabled: true,
  onlyWhenDockCollapsed: false,
  onlyInFree360Cam: false,
  draggable: true,
  interactiveSeek: true,
  showPlayPauseBtn: false,
  posX: 54,
  posY: 91,
  widthPct: 72,
  scale: 1.0,
  lineHeightPx: 3.0,
  dotSizePx: 10,
  dotBloomSizePx: 34,
  lineGlowStrength: 1.65,
  dotBloomIntensity: 1.8,
  lineColor: '#00f0ff',
  trackBgColor: '#163242',
  dotColor: '#ff2e93',
  numberColor: '#00f0ff',
  numberSizePx: 12,
  opacity: 0.96,
  neonAnimEnabled: true,
  neonAnimSpeed: 1.0,
};

export function sanitizeFreeViewPlayerConfig(
  rawInput: unknown,
  fallback: FreeViewPlayerConfig = DEFAULT_FREE_VIEW_PLAYER_CONFIG
): FreeViewPlayerConfig {
  const raw = (rawInput && typeof rawInput === 'object' ? rawInput : {}) as Partial<FreeViewPlayerConfig>;
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    onlyWhenDockCollapsed:
      typeof raw.onlyWhenDockCollapsed === 'boolean' ? raw.onlyWhenDockCollapsed : fallback.onlyWhenDockCollapsed,
    onlyInFree360Cam:
      typeof raw.onlyInFree360Cam === 'boolean' ? raw.onlyInFree360Cam : fallback.onlyInFree360Cam,
    draggable: typeof raw.draggable === 'boolean' ? raw.draggable : fallback.draggable,
    interactiveSeek:
      typeof raw.interactiveSeek === 'boolean' ? raw.interactiveSeek : fallback.interactiveSeek,
    showPlayPauseBtn:
      typeof raw.showPlayPauseBtn === 'boolean' ? raw.showPlayPauseBtn : fallback.showPlayPauseBtn,
    posX: clampNum(raw.posX, 8, 92, fallback.posX),
    posY: clampNum(raw.posY, 6, 94, fallback.posY),
    widthPct: Math.round(clampNum(raw.widthPct, 34, 96, fallback.widthPct)),
    scale: clampNum(raw.scale, 0.7, 1.5, fallback.scale),
    lineHeightPx: clampNum(raw.lineHeightPx, 1.5, 8.0, fallback.lineHeightPx),
    dotSizePx: Math.round(clampNum(raw.dotSizePx, 6, 24, fallback.dotSizePx)),
    dotBloomSizePx: Math.round(clampNum(raw.dotBloomSizePx, 12, 68, fallback.dotBloomSizePx)),
    lineGlowStrength: clampNum(raw.lineGlowStrength, 0, 3.0, fallback.lineGlowStrength),
    dotBloomIntensity: clampNum(raw.dotBloomIntensity, 0, 2.5, fallback.dotBloomIntensity),
    lineColor: sanitizeHex(raw.lineColor, fallback.lineColor),
    trackBgColor: sanitizeHex(raw.trackBgColor, fallback.trackBgColor),
    dotColor: sanitizeHex(raw.dotColor, fallback.dotColor),
    numberColor: sanitizeHex(raw.numberColor, fallback.numberColor),
    numberSizePx: Math.round(clampNum(raw.numberSizePx, 9, 20, fallback.numberSizePx)),
    opacity: clampNum(raw.opacity, 0.25, 1.0, fallback.opacity),
    neonAnimEnabled:
      typeof raw.neonAnimEnabled === 'boolean'
        ? raw.neonAnimEnabled
        : (fallback.neonAnimEnabled ?? true),
    neonAnimSpeed: clampNum(raw.neonAnimSpeed, 0.25, 3.5, fallback.neonAnimSpeed ?? 1.0),
  };
}

export interface UiThemePresetOption {
  id: UiThemePresetId;
  label: string;
  swatch: string;
  patch: Partial<UiHudSettings>;
}

/**
 * 12 Curated Neon & Metallic UI Presets covering cyber, synthwave, anime, and stealth styles.
 */
export const UI_THEME_PRESETS: readonly UiThemePresetOption[] = [
  {
    id: 'cyber_neon',
    label: 'Cyber Cyan',
    swatch: '#00f0ff',
    patch: {
      presetId: 'cyber_neon',
      textColor: '#ffffff',
      accentColor: '#00f0ff',
      secondaryColor: '#ff007f',
      neonGlowColor: '#00e5ff',
      neonStrength: 1.85,
      neonLineSpread: 15,
      neonBorderWidth: 1.5,
      borderOpacity: 0.95,
      neonAnimStyle: 'laser_orbit',
      neonPulseEnabled: true,
      neonPulseSpeed: 1.0,
      neonPulseDepth: 0.65,
      panelBgOpacity: 0.78,
      panelBgColor: '#060a12',
      panelRadius: 12,
    },
  },
  {
    id: 'synthwave_magenta',
    label: 'Synthwave Neon',
    swatch: '#ff007f',
    patch: {
      presetId: 'synthwave_magenta',
      textColor: '#ffffff',
      accentColor: '#ff007f',
      secondaryColor: '#8b00ff',
      neonGlowColor: '#ff1493',
      neonStrength: 2.1,
      neonLineSpread: 18,
      neonBorderWidth: 1.75,
      borderOpacity: 0.98,
      neonAnimStyle: 'electric_sweep',
      neonPulseEnabled: true,
      neonPulseSpeed: 1.15,
      neonPulseDepth: 0.75,
      panelBgOpacity: 0.82,
      panelBgColor: '#100516',
      panelRadius: 14,
    },
  },
  {
    id: 'acid_matrix',
    label: 'Acid Matrix',
    swatch: '#00ff66',
    patch: {
      presetId: 'acid_matrix',
      textColor: '#ffffff',
      accentColor: '#00ff66',
      secondaryColor: '#00e5ff',
      neonGlowColor: '#39ff14',
      neonStrength: 1.9,
      neonLineSpread: 16,
      neonBorderWidth: 1.5,
      borderOpacity: 0.95,
      neonAnimStyle: 'breathe_pulse',
      neonPulseEnabled: true,
      neonPulseSpeed: 0.9,
      panelBgOpacity: 0.82,
      panelBgColor: '#041008',
      panelRadius: 10,
    },
  },
  {
    id: 'solar_flare',
    label: 'Solar Amber',
    swatch: '#ffaa00',
    patch: {
      presetId: 'solar_flare',
      textColor: '#ffffff',
      accentColor: '#ffaa00',
      secondaryColor: '#ff3300',
      neonGlowColor: '#ffbb00',
      neonStrength: 1.95,
      neonLineSpread: 16,
      neonBorderWidth: 1.75,
      borderOpacity: 0.96,
      neonAnimStyle: 'laser_orbit',
      neonPulseEnabled: true,
      neonPulseSpeed: 1.05,
      panelBgOpacity: 0.80,
      panelBgColor: '#120a04',
      panelRadius: 12,
    },
  },
  {
    id: 'plasma_ultraviolet',
    label: 'Plasma Violet',
    swatch: '#bd00ff',
    patch: {
      presetId: 'plasma_ultraviolet',
      textColor: '#ffffff',
      accentColor: '#bd00ff',
      secondaryColor: '#00f0ff',
      neonGlowColor: '#e000ff',
      neonStrength: 2.0,
      neonLineSpread: 17,
      neonBorderWidth: 1.5,
      borderOpacity: 0.95,
      neonAnimStyle: 'cyber_strobe',
      neonPulseEnabled: true,
      neonPulseSpeed: 1.2,
      panelBgOpacity: 0.80,
      panelBgColor: '#0d0517',
      panelRadius: 12,
    },
  },
  {
    id: 'crimson_sith',
    label: 'Crimson Laser',
    swatch: '#ff003c',
    patch: {
      presetId: 'crimson_sith',
      textColor: '#ffffff',
      accentColor: '#ff003c',
      secondaryColor: '#ff6600',
      neonGlowColor: '#ff1744',
      neonStrength: 2.2,
      neonLineSpread: 18,
      neonBorderWidth: 1.75,
      borderOpacity: 0.98,
      neonAnimStyle: 'laser_orbit',
      neonPulseEnabled: true,
      neonPulseSpeed: 1.1,
      panelBgOpacity: 0.84,
      panelBgColor: '#140507',
      panelRadius: 10,
    },
  },
  {
    id: 'ocean_aqua',
    label: 'Ocean Aqua',
    swatch: '#00e5ff',
    patch: {
      presetId: 'ocean_aqua',
      textColor: '#ffffff',
      accentColor: '#00e5ff',
      secondaryColor: '#0077b6',
      neonGlowColor: '#48cae4',
      neonStrength: 1.8,
      neonLineSpread: 14,
      neonBorderWidth: 1.5,
      borderOpacity: 0.92,
      neonAnimStyle: 'electric_sweep',
      neonPulseEnabled: true,
      neonPulseSpeed: 0.95,
      panelBgOpacity: 0.76,
      panelBgColor: '#040d16',
      panelRadius: 12,
    },
  },
  {
    id: 'sakura_glow',
    label: 'Sakura Petal',
    swatch: '#ff85c0',
    patch: {
      presetId: 'sakura_glow',
      textColor: '#ffffff',
      accentColor: '#ff85c0',
      secondaryColor: '#ffd6e7',
      neonGlowColor: '#ffadd2',
      neonStrength: 1.7,
      neonLineSpread: 15,
      neonBorderWidth: 1.5,
      borderOpacity: 0.92,
      neonAnimStyle: 'breathe_pulse',
      neonPulseEnabled: true,
      neonPulseSpeed: 0.85,
      panelBgOpacity: 0.74,
      panelBgColor: '#140911',
      panelRadius: 16,
    },
  },
  {
    id: 'platinum_ice',
    label: 'Platinum Glow',
    swatch: '#fafafa',
    patch: {
      presetId: 'platinum_ice',
      textColor: '#ffffff',
      accentColor: '#fafafa',
      secondaryColor: '#e4e4e7',
      neonGlowColor: '#ffffff',
      neonStrength: 1.6,
      neonLineSpread: 13,
      neonBorderWidth: 1.5,
      borderOpacity: 0.92,
      neonAnimStyle: 'laser_orbit',
      neonPulseEnabled: true,
      neonPulseSpeed: 0.9,
      panelBgOpacity: 0.68,
      panelBgColor: '#0d1016',
      panelRadius: 14,
    },
  },
  {
    id: 'titanium_chrome',
    label: 'Titanium Glass 0%',
    swatch: '#e4e4e7',
    patch: {
      presetId: 'titanium_chrome',
      textColor: '#ffffff',
      accentColor: '#ffffff',
      secondaryColor: '#a1a1aa',
      neonGlowColor: '#e4e4e7',
      neonStrength: 1.4,
      neonLineSpread: 10,
      neonBorderWidth: 1.25,
      borderOpacity: 0.85,
      neonAnimStyle: 'laser_orbit',
      neonPulseEnabled: true,
      neonPulseSpeed: 0.8,
      panelBgOpacity: 0,
      panelBgColor: '#050608',
      panelRadius: 12,
    },
  },
  {
    id: 'obsidian_metallic',
    label: 'Obsidian Chrome',
    swatch: '#a1a1aa',
    patch: {
      presetId: 'obsidian_metallic',
      textColor: '#f4f4f5',
      accentColor: '#d4d4d8',
      secondaryColor: '#71717a',
      neonGlowColor: '#a1a1aa',
      neonStrength: 1.1,
      neonLineSpread: 9,
      neonBorderWidth: 1.25,
      borderOpacity: 0.75,
      neonAnimStyle: 'breathe_pulse',
      neonPulseEnabled: true,
      neonPulseSpeed: 0.75,
      panelBgOpacity: 0.82,
      panelBgColor: '#07080b',
      panelRadius: 12,
    },
  },
  {
    id: 'carbon_matte',
    label: 'Carbon Stealth',
    swatch: '#52525b',
    patch: {
      presetId: 'carbon_matte',
      textColor: '#e4e4e7',
      accentColor: '#71717a',
      secondaryColor: '#3f3f46',
      neonGlowColor: '#52525b',
      neonStrength: 0.5,
      neonLineSpread: 4,
      neonBorderWidth: 1.0,
      borderOpacity: 0.5,
      neonAnimStyle: 'solid_radiant',
      neonPulseEnabled: false,
      panelBgOpacity: 0.88,
      panelBgColor: '#040507',
      panelRadius: 8,
    },
  },
];

/**
 * 12 Instant One-Tap Primary Neon Line Swatches
 */
export const UI_ACCENT_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Cyan', hex: '#00f0ff' },
  { label: 'Magenta', hex: '#ff007f' },
  { label: 'Acid Lime', hex: '#00ff66' },
  { label: 'Solar Gold', hex: '#ffaa00' },
  { label: 'Violet', hex: '#bd00ff' },
  { label: 'Crimson', hex: '#ff003c' },
  { label: 'Aqua', hex: '#00e5ff' },
  { label: 'Sakura', hex: '#ff85c0' },
  { label: 'Electric Blue', hex: '#2979ff' },
  { label: 'Hot Orange', hex: '#ff5722' },
  { label: 'Ice White', hex: '#ffffff' },
  { label: 'Silver Chrome', hex: '#d4d4d8' },
];

/**
 * 8 Secondary Line & Dual-Tone Accent Swatches
 */
export const UI_SECONDARY_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Hot Pink', hex: '#ff007f' },
  { label: 'Laser Cyan', hex: '#00f0ff' },
  { label: 'Deep Purple', hex: '#8b00ff' },
  { label: 'Electric Yellow', hex: '#ffd700' },
  { label: 'Neon Emerald', hex: '#00e676' },
  { label: 'Laser Ruby', hex: '#f50057' },
  { label: 'Steel Chrome', hex: '#d4d4d8' },
  { label: 'Pure White', hex: '#ffffff' },
];

/**
 * 8 Dedicated Outer Bloom / Halo Color Swatches
 */
export const UI_GLOW_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Cyan Bloom', hex: '#00d4ff' },
  { label: 'Pink Radiance', hex: '#ff1493' },
  { label: 'Lime Aura', hex: '#39ff14' },
  { label: 'Amber Flare', hex: '#ff9100' },
  { label: 'Plasma Ray', hex: '#d500f9' },
  { label: 'Crimson Core', hex: '#ff1744' },
  { label: 'Sky Mist', hex: '#48cae4' },
  { label: 'White Light', hex: '#ffffff' },
];

/**
 * Typography Color Swatches
 */
export const UI_TEXT_COLOR_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Pure', hex: '#ffffff' },
  { label: 'Platinum', hex: '#f4f4f5' },
  { label: 'Silver', hex: '#e4e4e7' },
  { label: 'Chrome', hex: '#d4d4d8' },
  { label: 'Steel', hex: '#a1a1aa' },
  { label: 'Cyan Tint', hex: '#e0f7fa' },
  { label: 'Pink Tint', hex: '#fce4ec' },
  { label: 'Smoke', hex: '#71717a' },
];

/**
 * Backdrop Plate Tint Swatches
 */
export const UI_PANEL_BG_SWATCHES: readonly { label: string; hex: string }[] = [
  { label: 'Obsidian', hex: '#07080b' },
  { label: 'Pitch Black', hex: '#000000' },
  { label: 'Cyber Blue', hex: '#060a12' },
  { label: 'Deep Magenta', hex: '#100516' },
  { label: 'Matrix Dark', hex: '#041008' },
  { label: 'Carbon Gray', hex: '#0d0f14' },
  { label: 'Slate Navy', hex: '#14171f' },
];

function sanitizeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

export function parseHexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return fallback;
  return [r, g, b];
}

const LEGACY_PRESET_MAP: Record<string, UiThemePresetId> = {
  crystal_clear: 'titanium_chrome',
  obsidian_glass: 'stealth_graphite',
  stealth_minimal: 'carbon_matte',
};

const VALID_PRESETS = new Set<UiThemePresetId>([
  'cyber_neon',
  'synthwave_magenta',
  'acid_matrix',
  'solar_flare',
  'plasma_ultraviolet',
  'crimson_sith',
  'ocean_aqua',
  'sakura_glow',
  'platinum_ice',
  'titanium_chrome',
  'obsidian_metallic',
  'carbon_matte',
  'stealth_graphite',
  'crystal_clear',
  'obsidian_glass',
  'stealth_minimal',
]);

const VALID_ANIM_STYLES = new Set<NeonAnimStyle>([
  'laser_orbit',
  'electric_sweep',
  'breathe_pulse',
  'cyber_strobe',
  'chroma_cycle',
  'solid_radiant',
]);

const VALID_WINDOW_SNAPS = new Set<WindowSnapMode>([
  'free',
  'top_right',
  'top_left',
  'bottom_right',
  'bottom_left',
  'bottom_sheet',
]);

const VALID_HUD_ICON_STYLES = new Set<HudIconAnimStyle>([
  'breathe',
  'wave_flow',
  'cyber_pulse',
  'solid',
]);

/**
 * Validates, clamps, and defaults all UI HUD, Neon, Free View Icons, and Moveable Window settings.
 */
export function sanitizeUiHudSettings(
  raw: Partial<UiHudSettings> | undefined,
  fallback: UiHudSettings = DEFAULT_UI_HUD_SETTINGS
): UiHudSettings {
  if (!raw || typeof raw !== 'object') return { ...fallback };

  const rawPreset = typeof raw.presetId === 'string' ? raw.presetId : '';
  const mappedPreset = LEGACY_PRESET_MAP[rawPreset] ?? (rawPreset as UiThemePresetId);
  const presetId = VALID_PRESETS.has(mappedPreset) ? mappedPreset : fallback.presetId;

  const rawStyle = typeof raw.neonAnimStyle === 'string' ? (raw.neonAnimStyle as NeonAnimStyle) : fallback.neonAnimStyle;
  const neonAnimStyle = VALID_ANIM_STYLES.has(rawStyle) ? rawStyle : fallback.neonAnimStyle;

  const rawPerf = raw.neonPerformanceMode === 'ultra_fx' ? 'ultra_fx' : 'turbo_gpu';
  const rawSnap = typeof raw.windowSnapMode === 'string' ? (raw.windowSnapMode as WindowSnapMode) : undefined;
  const windowSnapMode = rawSnap && VALID_WINDOW_SNAPS.has(rawSnap) ? rawSnap : (fallback.windowSnapMode ?? 'top_right');

  const rawIconAnim =
    typeof raw.hudIconAnimStyle === 'string' ? (raw.hudIconAnimStyle as HudIconAnimStyle) : undefined;
  const hudIconAnimStyle =
    rawIconAnim && VALID_HUD_ICON_STYLES.has(rawIconAnim)
      ? rawIconAnim
      : (fallback.hudIconAnimStyle ?? 'breathe');

  return {
    presetId,
    textColor: sanitizeHex(raw.textColor, fallback.textColor),
    accentColor: sanitizeHex(raw.accentColor, fallback.accentColor),
    secondaryColor: sanitizeHex(raw.secondaryColor, fallback.secondaryColor),
    neonGlowColor: sanitizeHex(raw.neonGlowColor, raw.accentColor ? sanitizeHex(raw.accentColor, fallback.neonGlowColor) : fallback.neonGlowColor),
    textGlow: clampNum(raw.textGlow, 0, 3.0, fallback.textGlow),
    textShadowDepth: clampNum(raw.textShadowDepth, 0, 2.0, fallback.textShadowDepth),
    neonStrength: clampNum(raw.neonStrength, 0, 4.0, fallback.neonStrength),
    neonLineSpread: clampNum(raw.neonLineSpread, 2, 36, fallback.neonLineSpread ?? 14),
    neonBorderWidth: clampNum(raw.neonBorderWidth, 0.5, 5.0, fallback.neonBorderWidth ?? 1.5),
    borderOpacity: clampNum(raw.borderOpacity, 0.1, 1.0, fallback.borderOpacity),
    neonPulseEnabled: typeof raw.neonPulseEnabled === 'boolean' ? raw.neonPulseEnabled : fallback.neonPulseEnabled,
    neonAnimStyle,
    neonPulseSpeed: clampNum(raw.neonPulseSpeed, 0.2, 3.5, fallback.neonPulseSpeed),
    neonPulseDepth: clampNum(raw.neonPulseDepth, 0.1, 1.0, fallback.neonPulseDepth ?? 0.65),
    neonDualColorMix: typeof raw.neonDualColorMix === 'boolean' ? raw.neonDualColorMix : (fallback.neonDualColorMix ?? true),
    neonChromaSpeed: clampNum(raw.neonChromaSpeed, 0.2, 3.0, fallback.neonChromaSpeed ?? 1.0),
    neonCornerGlow: clampNum(raw.neonCornerGlow, 0, 24, fallback.neonCornerGlow ?? 12),
    neonLineCornerAccent: typeof raw.neonLineCornerAccent === 'boolean' ? raw.neonLineCornerAccent : (fallback.neonLineCornerAccent ?? true),
    neonLaserBarHeight: clampNum(raw.neonLaserBarHeight, 1.0, 8.0, fallback.neonLaserBarHeight ?? 2.5),
    neonOrbitIntensity: clampNum(raw.neonOrbitIntensity, 0.0, 2.5, fallback.neonOrbitIntensity ?? 1.35),
    panelBgOpacity: clampNum(raw.panelBgOpacity, 0, 0.95, fallback.panelBgOpacity),
    panelBgColor: sanitizeHex(raw.panelBgColor, fallback.panelBgColor),
    panelBlur: 0,
    panelRadius: clampNum(raw.panelRadius, 0, 24, fallback.panelRadius),
    hudScale: clampNum(raw.hudScale, 0.70, 1.30, fallback.hudScale),
    floatingPauseOpacity: clampNum(raw.floatingPauseOpacity, 0.25, 1.0, fallback.floatingPauseOpacity),
    neonPerformanceMode: rawPerf,
    showTopStats: typeof raw.showTopStats === 'boolean' ? raw.showTopStats : fallback.showTopStats,
    windowDraggable: typeof raw.windowDraggable === 'boolean' ? raw.windowDraggable : (fallback.windowDraggable ?? true),
    windowPosX: typeof raw.windowPosX === 'number' && Number.isFinite(raw.windowPosX) ? (raw.windowPosX < 0 ? -1 : clampNum(raw.windowPosX, 0, 4000, -1)) : (fallback.windowPosX ?? -1),
    windowPosY: typeof raw.windowPosY === 'number' && Number.isFinite(raw.windowPosY) ? (raw.windowPosY < 0 ? -1 : clampNum(raw.windowPosY, 0, 4000, -1)) : (fallback.windowPosY ?? -1),
    windowScale: clampNum(raw.windowScale, 0.50, 1.10, fallback.windowScale ?? 0.75),
    windowWidthPx: Math.round(clampNum(raw.windowWidthPx, 250, 400, fallback.windowWidthPx ?? 328)),
    windowMaxHeightPct: Math.round(clampNum(raw.windowMaxHeightPct, 28, 90, fallback.windowMaxHeightPct ?? 78)),
    windowSnapMode,
    windowEdgeSnap: typeof raw.windowEdgeSnap === 'boolean' ? raw.windowEdgeSnap : (fallback.windowEdgeSnap ?? true),
    windowEdgeSnapMargin: Math.round(clampNum(raw.windowEdgeSnapMargin, 4, 32, fallback.windowEdgeSnapMargin ?? 14)),
    windowDragOpacity: clampNum(raw.windowDragOpacity, 0.35, 1.0, fallback.windowDragOpacity ?? 0.72),
    windowDragHeaderOnly: typeof raw.windowDragHeaderOnly === 'boolean' ? raw.windowDragHeaderOnly : (fallback.windowDragHeaderOnly ?? true),
    windowCompactMode: typeof raw.windowCompactMode === 'boolean' ? raw.windowCompactMode : (fallback.windowCompactMode ?? false),
    quickHudVisible: typeof raw.quickHudVisible === 'boolean' ? raw.quickHudVisible : (fallback.quickHudVisible ?? true),
    quickFullscreenBtn: typeof raw.quickFullscreenBtn === 'boolean' ? raw.quickFullscreenBtn : (fallback.quickFullscreenBtn ?? true),
    quickCameraModeBtn: typeof raw.quickCameraModeBtn === 'boolean' ? raw.quickCameraModeBtn : (fallback.quickCameraModeBtn ?? true),
    quickResetCamBtn: typeof raw.quickResetCamBtn === 'boolean' ? raw.quickResetCamBtn : (fallback.quickResetCamBtn ?? true),
    quickFullscreenHideUi: typeof raw.quickFullscreenHideUi === 'boolean' ? raw.quickFullscreenHideUi : (fallback.quickFullscreenHideUi ?? false),
    quickFullscreenAutoZen: typeof raw.quickFullscreenAutoZen === 'boolean' ? raw.quickFullscreenAutoZen : (fallback.quickFullscreenAutoZen ?? true),
    quickHudSide: raw.quickHudSide === 'right' ? 'right' : (fallback.quickHudSide === 'right' ? 'right' : 'left'),
    quickHudIconScale: clampNum(raw.quickHudIconScale, 0.75, 1.45, fallback.quickHudIconScale ?? 1.0),
    quickHudButtonGap: Math.round(clampNum(raw.quickHudButtonGap, 4, 20, fallback.quickHudButtonGap ?? 10)),
    quickHudBottomOffset: Math.round(clampNum(raw.quickHudBottomOffset, 0, 120, fallback.quickHudBottomOffset ?? 0)),
    quickHudOpacity: clampNum(raw.quickHudOpacity, 0.35, 1.0, fallback.quickHudOpacity ?? 0.96),
    hudIconUniformColor:
      typeof raw.hudIconUniformColor === 'boolean'
        ? raw.hudIconUniformColor
        : (fallback.hudIconUniformColor ?? true),
    hudIconColor: sanitizeHex(raw.hudIconColor, fallback.hudIconColor ?? '#00f0ff'),
    hudIconCoreColor: sanitizeHex(raw.hudIconCoreColor, fallback.hudIconCoreColor ?? '#ffffff'),
    hudIconBadgeColor: sanitizeHex(raw.hudIconBadgeColor, fallback.hudIconBadgeColor ?? '#00f0ff'),
    hudIconStrokeWidth: clampNum(raw.hudIconStrokeWidth, 0.8, 2.4, fallback.hudIconStrokeWidth ?? 1.35),
    hudIconGlowIntensity: clampNum(raw.hudIconGlowIntensity, 0.2, 2.2, fallback.hudIconGlowIntensity ?? 1.15),
    hudIconAnimEnabled:
      typeof raw.hudIconAnimEnabled === 'boolean'
        ? raw.hudIconAnimEnabled
        : (fallback.hudIconAnimEnabled ?? true),
    hudIconAnimStyle,
    hudIconAnimSpeed: clampNum(raw.hudIconAnimSpeed, 0.3, 3.0, fallback.hudIconAnimSpeed ?? 1.0),
    hudIconBgPlateOpacity: clampNum(raw.hudIconBgPlateOpacity, 0.0, 0.85, fallback.hudIconBgPlateOpacity ?? 0.0),
  };
}

const appliedRootVars = new Map<string, string>();
let lastPulseAttr = '';
let lastStyleAttr = '';
let lastPerfAttr = '';
let lastDualAttr = '';
let lastCornerAttr = '';
let lastHudIconAnimAttr = '';
let lastHudIconStyleAttr = '';
let lastHudIconUniformAttr = '';

function setRootVar(root: HTMLElement, name: string, value: string): void {
  if (appliedRootVars.get(name) === value) return;
  appliedRootVars.set(name, value);
  root.style.setProperty(name, value);
}

export function setUiSliderDragging(_dragging: boolean): void {
  // Static GPU-only CSS theme variables require no JS frame loop pause.
}

/**
 * Injects dynamic CSS Custom Properties on :root and updates hardware-accelerated attributes.
 * Runs instantly with 0ms delay for real-time mobile preview.
 */
export function applyUiHudCssVars(s: UiHudSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  const [ar, ag, ab] = parseHexToRgb(s.accentColor, [0, 240, 255]);
  const [sr, sg, sb] = parseHexToRgb(s.secondaryColor, [255, 0, 127]);
  const [gr, gg, gb] = parseHexToRgb(s.neonGlowColor, [ar, ag, ab]);
  const [pr, pg, pb] = parseHexToRgb(s.panelBgColor, [7, 8, 11]);

  const iconHex = s.hudIconColor || s.accentColor || '#00f0ff';
  const [ir, ig, ib] = parseHexToRgb(iconHex, [ar, ag, ab]);
  const iconUniform = s.hudIconUniformColor !== false;
  const iconCoreHex = s.hudIconCoreColor || '#ffffff';
  const iconBadgeHex = iconUniform ? iconHex : (s.hudIconBadgeColor || iconHex);
  const iconAnimDur = (2.4 / Math.max(0.3, s.hudIconAnimSpeed ?? 1.0)).toFixed(2);
  const iconPlateOp = Math.max(0, Math.min(0.85, s.hudIconBgPlateOpacity ?? 0));

  const hudAlpha = Math.max(s.panelBgOpacity, 0.72);
  const pulseDuration = (3.2 / Math.max(0.2, s.neonPulseSpeed)).toFixed(2);
  const chromaDuration = (6.0 / Math.max(0.2, s.neonChromaSpeed || 1.0)).toFixed(2);

  setRootVar(root, '--ui-text-color', s.textColor);
  setRootVar(root, '--ui-accent-color', s.accentColor);
  setRootVar(root, '--ui-accent-rgb', `${ar}, ${ag}, ${ab}`);
  setRootVar(root, '--ui-secondary-color', s.secondaryColor);
  setRootVar(root, '--ui-secondary-rgb', `${sr}, ${sg}, ${sb}`);
  setRootVar(root, '--ui-glow-color', s.neonGlowColor);
  setRootVar(root, '--ui-glow-rgb', `${gr}, ${gg}, ${gb}`);

  setRootVar(root, '--ui-text-glow', String(s.textGlow));
  setRootVar(root, '--ui-text-shadow', String(s.textShadowDepth));
  setRootVar(root, '--ui-neon-strong', String(s.neonStrength));
  setRootVar(root, '--ui-neon-spread', `${s.neonLineSpread ?? 14}px`);
  setRootVar(root, '--ui-neon-border-width', `${s.neonBorderWidth ?? 1.5}px`);
  setRootVar(root, '--ui-border-opacity', String(s.borderOpacity));

  setRootVar(root, '--ui-pulse-duration', `${pulseDuration}s`);
  setRootVar(root, '--ui-pulse-depth', String(s.neonPulseDepth ?? 0.65));
  setRootVar(root, '--ui-chroma-duration', `${chromaDuration}s`);
  setRootVar(root, '--ui-laser-height', `${s.neonLaserBarHeight ?? 2.5}px`);
  setRootVar(root, '--ui-corner-size', `${s.neonCornerGlow ?? 12}px`);
  setRootVar(root, '--ui-orbit-intensity', String(s.neonOrbitIntensity ?? 1.35));

  setRootVar(root, '--ui-panel-bg', `rgba(${pr}, ${pg}, ${pb}, ${s.panelBgOpacity})`);
  setRootVar(root, '--ui-hud-bg', `rgba(${pr}, ${pg}, ${pb}, ${hudAlpha})`);
  setRootVar(root, '--ui-panel-radius', `${s.panelRadius}px`);
  setRootVar(root, '--ui-hud-scale', String(s.hudScale));

  setRootVar(root, '--hud-icon-base-hex', iconHex);
  setRootVar(root, '--hud-icon-base-rgb', `${ir}, ${ig}, ${ib}`);
  setRootVar(root, '--hud-icon-core', iconCoreHex);
  setRootVar(root, '--hud-icon-badge', iconBadgeHex);
  setRootVar(root, '--hud-icon-glow', String(s.hudIconGlowIntensity ?? 1.15));
  setRootVar(root, '--hud-icon-anim-duration', `${iconAnimDur}s`);
  setRootVar(
    root,
    '--hud-icon-plate-bg',
    iconPlateOp > 0.01 ? `rgba(${pr}, ${pg}, ${pb}, ${iconPlateOp.toFixed(2)})` : 'transparent'
  );

  // Synchronization of data attributes for CSS animation selectors
  const nextPulse = s.neonPulseEnabled ? 'on' : 'off';
  if (lastPulseAttr !== nextPulse) {
    lastPulseAttr = nextPulse;
    root.setAttribute('data-neon-pulse', nextPulse);
  }

  const nextStyle = s.neonAnimStyle || 'laser_orbit';
  if (lastStyleAttr !== nextStyle) {
    lastStyleAttr = nextStyle;
    root.setAttribute('data-neon-anim-style', nextStyle);
  }

  const nextPerf = s.neonPerformanceMode || 'turbo_gpu';
  if (lastPerfAttr !== nextPerf) {
    lastPerfAttr = nextPerf;
    root.setAttribute('data-neon-perf-mode', nextPerf);
  }

  const nextDual = s.neonDualColorMix ? 'on' : 'off';
  if (lastDualAttr !== nextDual) {
    lastDualAttr = nextDual;
    root.setAttribute('data-neon-dual-color', nextDual);
  }

  const nextCorner = s.neonLineCornerAccent ? 'on' : 'off';
  if (lastCornerAttr !== nextCorner) {
    lastCornerAttr = nextCorner;
    root.setAttribute('data-neon-corner', nextCorner);
  }

  const nextIconAnim = s.hudIconAnimEnabled !== false ? 'on' : 'off';
  if (lastHudIconAnimAttr !== nextIconAnim) {
    lastHudIconAnimAttr = nextIconAnim;
    root.setAttribute('data-hud-icon-anim', nextIconAnim);
  }

  const nextIconStyle = s.hudIconAnimStyle || 'breathe';
  if (lastHudIconStyleAttr !== nextIconStyle) {
    lastHudIconStyleAttr = nextIconStyle;
    root.setAttribute('data-hud-icon-style', nextIconStyle);
  }

  const nextIconUniform = iconUniform ? 'on' : 'off';
  if (lastHudIconUniformAttr !== nextIconUniform) {
    lastHudIconUniformAttr = nextIconUniform;
    root.setAttribute('data-hud-icon-uniform', nextIconUniform);
  }
}

export function syncUiThemeEffects(s: UiHudSettings): void {
  applyUiHudCssVars(s);
}
