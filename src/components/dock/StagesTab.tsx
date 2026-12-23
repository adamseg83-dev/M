import React, { useCallback, useMemo, useState } from 'react';
import {
  Flame,
  Layers,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  CachedAssetEntry,
  DEFAULT_STAGE_PROPERTIES,
  KawaiiFloorFinish,
  KawaiiRingStyle,
  KawaiiTrimStyle,
  ModularAccentMetal,
  ModularCeilingStyle,
  ModularEnvMood,
  ModularParticleMotion,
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
  StagePropBillboardMode,
  StageProperties,
  StagePropTransformConfig,
} from '../../types';
import { translateMMDName } from '../../mmd/AutoTranslator';
import type { StagePropInfo } from '../../mmd/StageBuilder';
import {
  ALL_STAGE_THEMES,
  DEFAULT_STAGE_ADVANCED_CONFIG,
  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG,
  DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG,
  DEFAULT_STAGE_PROP_CONFIG,
  KAWAII_ELEGANT_MOODS,
  MODULAR_ELEGANT_PRESETS,
  MODULAR_STAGE_VARIANTS,
} from '../../mmd/StageThemes';
import { SliderRow } from './SliderRow';

export interface ImportedStageMorphItem {
  name: string;
  typeLabel: string;
  weight: number;
}

export interface ImportedStageStatsInfo {
  total: number;
  autoLuminousCount: number;
  morphCount: number;
  source: string;
}

export interface StagesTabProps {
  sectionMode?: 'all' | 'builtin' | 'custom';
  config: StageAdvancedConfig;
  onChange: (next: StageAdvancedConfig) => void;
  locked: boolean;
  onToggleLock: () => void;
  importedStageName: string | null;
  importedStageVMDName: string | null;
  importedStageMorphs: ImportedStageMorphItem[];
  importedStageStats: ImportedStageStatsInfo | null;
  importedStageProps?: StagePropInfo[];
  activeStagePropId?: string | null;
  onSelectStageProp?: (id: string | null) => void;
  stageImportMode?: 'replace' | 'add';
  onStageImportModeChange?: (mode: 'replace' | 'add') => void;
  loadedStageEntries?: { cacheId: string; name: string; kind: 'glb' | 'obj' | 'pmx' | 'x' }[];
  cachedAssets?: CachedAssetEntry[];
  onLoadCachedAsset?: (entry: CachedAssetEntry) => void;
  onDeleteCachedAsset?: (id: string) => void;
  onUploadStageFiles: (files: FileList | File[]) => void;
  onClearStageProp: () => void;
  onUploadStageVMD: (files: FileList | File[]) => void;
  onClearStageVMD: () => void;
  onStageMorphChange: (name: string, weight: number) => void;
  onResetStageMorphs: () => void;
}

const KAWAII_STAGE_PRESETS: {
  id: StageBackdrop;
  label: string;
  desc: string;
  accent: string;
}[] = [
  { id: 'midnight_galaxy', label: 'Nebula Rift 360°', desc: 'Cosmic rift, dust & starfield', accent: '#7c5cff' },
  { id: 'nothing_at_all', label: 'Empty Stage', desc: 'Isolated clean space', accent: '#94a3b8' },
];

const KAWAII_FLOOR_PATTERNS: { id: StageFloorPattern; label: string }[] = [
  { id: 'clean', label: 'Clean' },
  { id: 'grid', label: 'Grid' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'stars', label: 'Stars' },
  { id: 'petals', label: 'Petals' },
  { id: 'rays', label: 'Rays' },
];

const KAWAII_FLOOR_FINISHES: { id: KawaiiFloorFinish; label: string }[] = [
  { id: 'pearl', label: 'Pearl' },
  { id: 'marble', label: 'Marble' },
  { id: 'satin', label: 'Satin' },
  { id: 'velvet_dark', label: 'Velvet' },
  { id: 'frosted_grid', label: 'Frosted' },
];

const KAWAII_RING_STYLES: { id: KawaiiRingStyle; label: string }[] = [
  { id: 'double_halo', label: 'Double Halo' },
  { id: 'minimal_hairline', label: 'Hairline' },
  { id: 'stepped_dais', label: 'Stepped Dais' },
  { id: 'none', label: 'None' },
];

const KAWAII_TRIM_STYLES: { id: KawaiiTrimStyle; label: string }[] = [
  { id: 'silk_minimal', label: 'Silk Minimal' },
  { id: 'celestial_aura', label: 'Celestial Aura' },
  { id: 'ember_groove', label: 'Ember Groove' },
  { id: 'off', label: 'Off' },
];

const MODULAR_WALL_STYLES: { id: ModularWallStyle; label: string }[] = [
  { id: 'fluted_panels', label: 'Fluted Panels' },
  { id: 'frosted_glass', label: 'Frosted Glass' },
  { id: 'open_pillars', label: 'Open Pillars' },
  { id: 'solid_matte', label: 'Solid Matte' },
];

const MODULAR_CEILING_STYLES: { id: ModularCeilingStyle; label: string }[] = [
  { id: 'canopy_oculus', label: 'Canopy Oculus' },
  { id: 'ring_truss', label: 'Ring Halo' },
  { id: 'ribbed_dome', label: 'Ribbed Dome' },
  { id: 'solid_soft', label: 'Solid Soft' },
];

const MODULAR_TRIM_STYLES: { id: ModularTrimStyle; label: string }[] = [
  { id: 'minimal_hairline', label: 'Hairline' },
  { id: 'champagne_metal', label: 'Metal Trim' },
  { id: 'luminous_glow', label: 'Luminous' },
  { id: 'off', label: 'Off' },
];

const MODULAR_ACCENT_METALS: { id: ModularAccentMetal; label: string; swatch: string }[] = [
  { id: 'champagne_gold', label: 'Champagne', swatch: '#dfc18b' },
  { id: 'rose_gold', label: 'Rose Gold', swatch: '#e5a9a9' },
  { id: 'silver', label: 'Silver', swatch: '#dce1e8' },
  { id: 'obsidian', label: 'Obsidian', swatch: '#2a2d36' },
];

const MODULAR_ENV_MOODS: { id: ModularEnvMood; label: string; swatch: string }[] = [
  { id: 'midnight', label: 'Midnight', swatch: '#0c101a' },
  { id: 'pearl_studio', label: 'Pearl Light', swatch: '#e6e4e1' },
  { id: 'warm_champagne', label: 'Warm Dusk', swatch: '#3c2b23' },
  { id: 'twilight_rose', label: 'Twilight Rose', swatch: '#4a263e' },
  { id: 'velvet_indigo', label: 'Velvet Indigo', swatch: '#1d274d' },
  { id: 'emerald_glass', label: 'Emerald Glass', swatch: '#14383d' },
];

const MODULAR_PARTICLE_MOTIONS: { id: ModularParticleMotion; label: string }[] = [
  { id: 'rise', label: 'Rise' },
  { id: 'float', label: 'Float' },
  { id: 'fall', label: 'Fall' },
];

const FLOOR_SHAPES: { id: StageFloorShape; label: string }[] = [
  { id: 'square', label: 'Square (Petak)' },
  { id: 'triangle', label: 'Triangle (Segi Tiga)' },
  { id: 'circle', label: 'Circle (Bulat)' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
];

const FLOOR_TYPES: { id: StageFloorType; label: string }[] = [
  { id: 'marble', label: 'Carrara Marble' },
  { id: 'pearl', label: 'Satin Pearl' },
  { id: 'slate', label: 'Obsidian Slate' },
  { id: 'mirror', label: 'Mirror PBR' },
  { id: 'office', label: 'Warm Oak / Office' },
  { id: 'mosaic', label: 'Mosaic Tile' },
  { id: 'white', label: 'Gallery White' },
  { id: 'grid', label: 'Studio Grid' },
];

const PARTICLE_CHOICES: { id: 'auto' | StageParticleType; label: string }[] = [
  { id: 'auto', label: 'Theme Auto' },
  { id: 'love', label: 'Love ♥' },
  { id: 'sakura', label: 'Sakura' },
  { id: 'ice', label: 'Ice' },
  { id: 'fire', label: 'Fire' },
  { id: 'star', label: 'Star' },
  { id: 'ember', label: 'Ember' },
  { id: 'bubble', label: 'Bubble' },
];

export const StagesTab: React.FC<StagesTabProps> = React.memo(
  ({
    sectionMode = 'all',
    config,
    onChange,
    locked,
    onToggleLock,
    importedStageName,
    importedStageVMDName,
    importedStageMorphs,
    importedStageStats,
    importedStageProps = [],
    activeStagePropId = null,
    onSelectStageProp,
    stageImportMode = 'replace',
    onStageImportModeChange,
    loadedStageEntries = [],
    cachedAssets = [],
    onLoadCachedAsset,
    onDeleteCachedAsset,
    onUploadStageFiles,
    onClearStageProp,
    onUploadStageVMD,
    onClearStageVMD,
    onStageMorphChange,
    onResetStageMorphs,
  }) => {
    const [themeSearch, setThemeSearch] = useState('');
    const [morphSearch, setMorphSearch] = useState('');
    const stageMode = config.stageMode ?? 'kawaii360';
    const modularVariant = config.modularVariant ?? 'classic_room';
    const kawaiiBackdrop = config.kawaiiBackdrop ?? 'vanilla_normal';
    const kawaiiFloorFog = config.kawaiiFloorFog ?? true;
    const stageProperties: StageProperties = config.kawaiiProperties ?? DEFAULT_STAGE_PROPERTIES;
    const stageAutoLuminous: StageAutoLuminousConfig =
      config.stageAutoLuminous ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG;
    const floorReflection: StageFloorReflectionConfig =
      config.floorReflection ?? DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG;
    const stagePropTransform: StagePropTransformConfig =
      config.stagePropTransform ?? DEFAULT_STAGE_PROP_CONFIG;

    const currentTheme = ALL_STAGE_THEMES[config.themeIndex] || ALL_STAGE_THEMES[0];

    const filteredThemes = useMemo(() => {
      const q = themeSearch.trim().toLowerCase();
      return ALL_STAGE_THEMES.map((th, idx) => ({ th, idx })).filter(({ th }) => {
        if (!q) return true;
        return (
          th.name.toLowerCase().includes(q) ||
          th.particleType.toLowerCase().includes(q) ||
          String(th.themeId).includes(q)
        );
      });
    }, [themeSearch]);

    const filteredStageMorphs = useMemo(() => {
      const q = morphSearch.trim().toLowerCase();
      if (!q) return importedStageMorphs;
      return importedStageMorphs.filter(
        (m) => m.name.toLowerCase().includes(q) || m.typeLabel.toLowerCase().includes(q)
      );
    }, [importedStageMorphs, morphSearch]);

    const activePrimary = config.customColorsEnabled ? config.primaryColor : currentTheme.primaryColor;
    const activeSecondary = config.customColorsEnabled ? config.secondaryColor : currentTheme.secondaryColor;
    const showBuiltin = sectionMode !== 'custom';
    const showCustom = sectionMode !== 'builtin';

    const stageHistory = useMemo(
      () => cachedAssets.filter((item) => item.kind === 'stage'),
      [cachedAssets]
    );
    const stageVmdHistory = useMemo(
      () => cachedAssets.filter((item) => item.kind === 'stage_vmd'),
      [cachedAssets]
    );

    const updateKawaiiProp = useCallback(
      <K extends keyof StageProperties>(key: K, value: StageProperties[K]) => {
        onChange({
          ...config,
          stageMode: 'kawaii360',
          kawaiiProperties: {
            ...stageProperties,
            [key]: value,
          },
        });
      },
      [config, onChange, stageProperties]
    );

    const updateAutoLuminous = useCallback(
      <K extends keyof StageAutoLuminousConfig>(key: K, value: StageAutoLuminousConfig[K]) => {
        onChange({
          ...config,
          stageAutoLuminous: {
            ...stageAutoLuminous,
            [key]: value,
          },
        });
      },
      [config, onChange, stageAutoLuminous]
    );

    const handleResetAutoLuminous = useCallback(() => {
      onChange({
        ...config,
        stageAutoLuminous: { ...DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG },
      });
    }, [config, onChange]);

    const updateFloorReflection = useCallback(
      <K extends keyof StageFloorReflectionConfig>(key: K, value: StageFloorReflectionConfig[K]) => {
        onChange({
          ...config,
          floorReflection: {
            ...floorReflection,
            [key]: value,
          },
        });
      },
      [config, onChange, floorReflection]
    );

    const handleResetFloorReflection = useCallback(() => {
      onChange({
        ...config,
        floorReflection: { ...DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG },
      });
    }, [config, onChange]);

    const activePropInfo = useMemo(() => {
      if (importedStageProps.length === 0) return null;
      return importedStageProps.find((p) => p.id === activeStagePropId) ?? importedStageProps[0];
    }, [activeStagePropId, importedStageProps]);

    const updatePropTransform = useCallback(
      <K extends keyof StagePropTransformConfig>(key: K, value: StagePropTransformConfig[K]) => {
        onChange({
          ...config,
          stagePropTransform: {
            ...stagePropTransform,
            [key]: value,
          },
        });
      },
      [config, onChange, stagePropTransform]
    );

    const handleResetPropTransform = useCallback(() => {
      onChange({
        ...config,
        stagePropTransform: { ...DEFAULT_STAGE_PROP_CONFIG },
      });
    }, [config, onChange]);

    const handleResetStage = useCallback(() => {
      if (stageMode === 'kawaii360') {
        onChange({
          ...config,
          stageMode: 'kawaii360',
          kawaiiBackdrop: 'vanilla_normal',
          kawaiiFloorFog: true,
          kawaiiProperties: { ...DEFAULT_STAGE_PROPERTIES },
        });
      } else {
        onChange({
          ...DEFAULT_STAGE_ADVANCED_CONFIG,
          stageMode: 'modular',
          modularVariant: 'classic_room',
          kawaiiBackdrop,
          kawaiiFloorFog,
          kawaiiProperties: stageProperties,
        });
      }
    }, [config, kawaiiBackdrop, kawaiiFloorFog, onChange, stageMode, stageProperties]);

    const handleResetCustomAll = useCallback(() => {
      onChange({
        ...config,
        stageAutoLuminous: { ...DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG },
        floorReflection: { ...DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG },
        stagePropTransform: { ...DEFAULT_STAGE_PROP_CONFIG },
      });
    }, [config, onChange]);

    return (
      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/20">
          <div className="min-w-0">
            <h3 className="metallic-title-plate font-bold uppercase text-[10.5px]">
              {sectionMode === 'builtin'
                ? 'Built-in Stages'
                : sectionMode === 'custom'
                  ? 'Custom Stages'
                  : '360° Kawaii & Modular Stages'}
            </h3>
            <p className="text-[9.5px] neon-ui/75 mt-1">
              {sectionMode === 'custom'
                ? 'Import PC MMD stages (.pmx/.x/.glb/.zip), Stage VMD/Light, AutoLuminous & Mirror Floor'
                : stageMode === 'kawaii360'
                  ? 'Realistic PBR pearl & marble 360° stages, blown opal lamps, soft sky domes & curated moods'
                  : 'Architectural gallery presets, fluted walls, turned columns, brass trim & PBR floors'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={sectionMode === 'custom' ? handleResetCustomAll : handleResetStage}
              className="min-h-[22px] px-1.5 rounded bg-[#0d1016] border border-white/40 neon-ui text-[9.5px] font-semibold flex items-center gap-0.5"
              title="Reset stage settings to default"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset
            </button>
            <button
              onClick={onToggleLock}
              className={`min-h-[22px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 ${
                locked ? 'border-white/35 bg-[#0d1016] neon-ui' : 'border-white bg-zinc-800/85 neon-cyan'
              }`}
            >
              {locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
              <span>{locked ? 'Locked' : 'Unlocked'}</span>
            </button>
          </div>
        </div>

        {/* Mode Switcher: 360° Kawaii Stages vs Modular Studio (100 Themes) */}
        {showBuiltin && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => onChange({ ...config, stageMode: 'kawaii360' })}
                className={`min-h-[28px] px-2 rounded-lg text-[10.5px] font-bold border transition-colors ${
                  stageMode === 'kawaii360'
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0a0c10] neon-ui opacity-70'
                }`}
              >
                360° Kawaii Stages
              </button>
              <button
                onClick={() => onChange({ ...config, stageMode: 'modular' })}
                className={`min-h-[28px] px-2 rounded-lg text-[10.5px] font-bold border transition-colors ${
                  stageMode === 'modular'
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0a0c10] neon-ui opacity-70'
                }`}
              >
                Modular Studio (100)
              </button>
            </div>

            {stageMode === 'kawaii360' ? (
              <div className="space-y-2">
                {/* Curated Elegant Moods */}
                <div className="space-y-1.5 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="flex items-center justify-between">
                    <span className="metallic-title-plate text-[10px] font-bold">
                      <Sparkles className="w-3 h-3" /> Curated Moods
                    </span>
                    <span className="text-[9px] neon-ui/65">One-tap PBR look</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {KAWAII_ELEGANT_MOODS.map((mood) => {
                      const selected = stageProperties.moodPresetId === mood.id;
                      return (
                        <button
                          key={mood.id}
                          onClick={() =>
                            onChange({
                              ...config,
                              stageMode: 'kawaii360',
                              kawaiiBackdrop: mood.backdrop,
                              kawaiiFloorFog: true,
                              kawaiiProperties: {
                                ...stageProperties,
                                moodPresetId: mood.id,
                                floorFinish: mood.floorFinish,
                                floorPattern: mood.floorPattern,
                                ringStyle: mood.ringStyle,
                                trimStyle: mood.trimStyle,
                                keyLightWarmth: mood.keyLightWarmth,
                                floorAmbient: mood.floorAmbient,
                                spotlightIntensity: mood.spotlightIntensity,
                                neonGlow: mood.neonGlow,
                                fogDensity: mood.fogDensity,
                                particleDensity: mood.particleDensity,
                                customTintEnabled: true,
                                customNeonColor: mood.primary,
                                secondaryTintEnabled: true,
                                secondaryNeonColor: mood.secondary,
                                floorTintEnabled: true,
                                floorCustomColor: mood.floor,
                                skyTintEnabled: true,
                                skyCustomTopColor: mood.skyTop,
                                skyCustomHorizonColor: mood.skyHorizon,
                                outlineGrooveEnabled: mood.trimStyle === 'ember_groove' || mood.trimStyle === 'celestial_aura',
                              },
                            })
                          }
                          className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                            selected
                              ? 'border-white bg-zinc-800/90'
                              : 'border-white/20 bg-[#0d1016] opacity-85 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                              style={{
                                background: `linear-gradient(135deg, ${mood.primary} 0%, ${mood.secondary} 100%)`,
                              }}
                            />
                            <span className={`text-[10.5px] font-bold truncate ${selected ? 'neon-cyan' : 'neon-ui'}`}>
                              {mood.label}
                            </span>
                          </div>
                          <div className="text-[9px] neon-ui/65 truncate pl-[18px]">{mood.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Nebula Rift 360° Sky Dome */}
                <div className="space-y-1.5 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="flex items-center justify-between">
                    <span className="metallic-title-plate text-[10px] font-bold">360° Sky Dome</span>
                    <span className="text-[9px] neon-ui/65">Nebula Rift 360°</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {KAWAII_STAGE_PRESETS.map((preset) => {
                      const selected = kawaiiBackdrop === preset.id;
                      return (
                        <button
                          key={preset.id}
                          onClick={() =>
                            onChange({
                              ...config,
                              stageMode: 'kawaii360',
                              kawaiiBackdrop: preset.id,
                            })
                          }
                          className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                            selected
                              ? 'border-white bg-zinc-800/85'
                              : 'border-white/20 bg-[#0d1016] opacity-85 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/35"
                              style={{ backgroundColor: preset.accent }}
                            />
                            <span className={`text-[10.5px] font-bold truncate ${selected ? 'neon-cyan' : 'neon-ui'}`}>
                              {preset.label}
                            </span>
                          </div>
                          <div className="text-[9px] neon-ui/65 truncate pl-4">{preset.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {kawaiiBackdrop !== 'nothing_at_all' && (
                  <>
                    {/* Surface Finish, Pattern, Ring & Trim Style */}
                    <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                      <div className="metallic-title-plate text-[10px] font-bold">Surface &amp; Architecture</div>

                      <div>
                        <div className="text-[9.5px] neon-ui/80 mb-1">Floor Material Finish</div>
                        <div className="grid grid-cols-5 gap-1">
                          {KAWAII_FLOOR_FINISHES.map((ff) => (
                            <button
                              key={ff.id}
                              onClick={() => updateKawaiiProp('floorFinish', ff.id)}
                              className={`min-h-[22px] rounded text-[9px] font-semibold border ${
                                (stageProperties.floorFinish ?? 'pearl') === ff.id
                                  ? 'border-white bg-zinc-800/85 neon-cyan'
                                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                              }`}
                            >
                              {ff.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-[9.5px] neon-ui/80 mb-1">Floor Inlay Pattern</div>
                        <div className="grid grid-cols-3 gap-1">
                          {KAWAII_FLOOR_PATTERNS.map((fp) => (
                            <button
                              key={fp.id}
                              onClick={() => updateKawaiiProp('floorPattern', fp.id)}
                              className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                                stageProperties.floorPattern === fp.id
                                  ? 'border-white bg-zinc-800/85 neon-cyan'
                                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                              }`}
                            >
                              {fp.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-[9.5px] neon-ui/80 mb-1">Ring Architecture</div>
                        <div className="grid grid-cols-4 gap-1">
                          {KAWAII_RING_STYLES.map((rs) => (
                            <button
                              key={rs.id}
                              onClick={() => updateKawaiiProp('ringStyle', rs.id)}
                              className={`min-h-[22px] px-1 rounded text-[9px] font-semibold border truncate ${
                                (stageProperties.ringStyle ?? 'double_halo') === rs.id
                                  ? 'border-white bg-zinc-800/85 neon-cyan'
                                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                              }`}
                            >
                              {rs.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-[9.5px] neon-ui/80 mb-1">Edge Trim &amp; Aura</div>
                        <div className="grid grid-cols-4 gap-1">
                          {KAWAII_TRIM_STYLES.map((ts) => (
                            <button
                              key={ts.id}
                              onClick={() =>
                                onChange({
                                  ...config,
                                  stageMode: 'kawaii360',
                                  kawaiiProperties: {
                                    ...stageProperties,
                                    trimStyle: ts.id,
                                    outlineGrooveEnabled: ts.id === 'ember_groove' || ts.id === 'celestial_aura',
                                  },
                                })
                              }
                              className={`min-h-[22px] px-1 rounded text-[9px] font-semibold border truncate ${
                                (stageProperties.trimStyle ?? 'silk_minimal') === ts.id
                                  ? 'border-white bg-zinc-800/85 neon-cyan'
                                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                              }`}
                            >
                              {ts.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Independent Fixture Toggles */}
                      <div className="pt-1 border-t border-white/15">
                        <div className="text-[9.5px] neon-ui/80 mb-1">Stage Elements</div>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            onClick={() =>
                              updateKawaiiProp('lampsVisible', !(stageProperties.lampsVisible ?? true))
                            }
                            className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                              (stageProperties.lampsVisible ?? true)
                                ? 'border-white bg-zinc-800/85 neon-cyan'
                                : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                            }`}
                          >
                            Lamps {(stageProperties.lampsVisible ?? true) ? 'ON' : 'OFF'}
                          </button>
                          <button
                            onClick={() =>
                              updateKawaiiProp('benchesVisible', !(stageProperties.benchesVisible ?? true))
                            }
                            className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                              (stageProperties.benchesVisible ?? true)
                                ? 'border-white bg-zinc-800/85 neon-cyan'
                                : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                            }`}
                          >
                            Benches {(stageProperties.benchesVisible ?? true) ? 'ON' : 'OFF'}
                          </button>
                          <button
                            onClick={() =>
                              updateKawaiiProp('daisVisible', !(stageProperties.daisVisible ?? true))
                            }
                            className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                              (stageProperties.daisVisible ?? true)
                                ? 'border-white bg-zinc-800/85 neon-cyan'
                                : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                            }`}
                          >
                            Dais {(stageProperties.daisVisible ?? true) ? 'ON' : 'OFF'}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1 mt-1">
                          <button
                            onClick={() =>
                              updateKawaiiProp('showCelestialMoon', !(stageProperties.showCelestialMoon ?? true))
                            }
                            className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                              (stageProperties.showCelestialMoon ?? true)
                                ? 'border-white bg-zinc-800/85 neon-cyan'
                                : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                            }`}
                          >
                            Moon &amp; Halo: {(stageProperties.showCelestialMoon ?? true) ? 'ON' : 'OFF'}
                          </button>
                          <button
                            onClick={() =>
                              onChange({
                                ...config,
                                stageMode: 'kawaii360',
                                kawaiiFloorFog: !kawaiiFloorFog,
                              })
                            }
                            className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                              kawaiiFloorFog
                                ? 'border-white bg-zinc-800/85 neon-cyan'
                                : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                            }`}
                          >
                            Floor Fog: {kawaiiFloorFog ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Color Palette Overrides */}
                    <div className="space-y-1.5 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                      <div className="metallic-title-plate text-[10px] font-bold">
                        <Palette className="w-3 h-3" /> Color Palette
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-white/25 bg-[#0d1016]">
                          <button
                            onClick={() => updateKawaiiProp('customTintEnabled', !stageProperties.customTintEnabled)}
                            className={`text-[9.5px] font-semibold text-left truncate ${
                              stageProperties.customTintEnabled ? 'neon-cyan' : 'neon-ui opacity-65'
                            }`}
                          >
                            Primary {stageProperties.customTintEnabled ? '●' : '○'}
                          </button>
                          <input
                            type="color"
                            value={stageProperties.customNeonColor}
                            onChange={(e) =>
                              onChange({
                                ...config,
                                stageMode: 'kawaii360',
                                kawaiiProperties: {
                                  ...stageProperties,
                                  customTintEnabled: true,
                                  customNeonColor: e.target.value,
                                },
                              })
                            }
                            className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-white/25 bg-[#0d1016]">
                          <button
                            onClick={() =>
                              updateKawaiiProp('secondaryTintEnabled', !stageProperties.secondaryTintEnabled)
                            }
                            className={`text-[9.5px] font-semibold text-left truncate ${
                              stageProperties.secondaryTintEnabled ? 'neon-cyan' : 'neon-ui opacity-65'
                            }`}
                          >
                            Secondary {stageProperties.secondaryTintEnabled ? '●' : '○'}
                          </button>
                          <input
                            type="color"
                            value={stageProperties.secondaryNeonColor ?? '#d8b4fe'}
                            onChange={(e) =>
                              onChange({
                                ...config,
                                stageMode: 'kawaii360',
                                kawaiiProperties: {
                                  ...stageProperties,
                                  secondaryTintEnabled: true,
                                  secondaryNeonColor: e.target.value,
                                },
                              })
                            }
                            className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-white/25 bg-[#0d1016]">
                          <button
                            onClick={() => updateKawaiiProp('floorTintEnabled', !stageProperties.floorTintEnabled)}
                            className={`text-[9.5px] font-semibold text-left truncate ${
                              stageProperties.floorTintEnabled ? 'neon-cyan' : 'neon-ui opacity-65'
                            }`}
                          >
                            Floor Tint {stageProperties.floorTintEnabled ? '●' : '○'}
                          </button>
                          <input
                            type="color"
                            value={stageProperties.floorCustomColor ?? '#f5dbe8'}
                            onChange={(e) =>
                              onChange({
                                ...config,
                                stageMode: 'kawaii360',
                                kawaiiProperties: {
                                  ...stageProperties,
                                  floorTintEnabled: true,
                                  floorCustomColor: e.target.value,
                                },
                              })
                            }
                            className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-white/25 bg-[#0d1016]">
                          <button
                            onClick={() => updateKawaiiProp('skyTintEnabled', !stageProperties.skyTintEnabled)}
                            className={`text-[9.5px] font-semibold text-left truncate ${
                              stageProperties.skyTintEnabled ? 'neon-cyan' : 'neon-ui opacity-65'
                            }`}
                          >
                            Sky Tint {stageProperties.skyTintEnabled ? '●' : '○'}
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <input
                              type="color"
                              title="Sky zenith color"
                              value={stageProperties.skyCustomTopColor ?? '#120a1c'}
                              onChange={(e) =>
                                onChange({
                                  ...config,
                                  stageMode: 'kawaii360',
                                  kawaiiProperties: {
                                    ...stageProperties,
                                    skyTintEnabled: true,
                                    skyCustomTopColor: e.target.value,
                                  },
                                })
                              }
                              className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                            />
                            <input
                              type="color"
                              title="Sky horizon color"
                              value={stageProperties.skyCustomHorizonColor ?? '#42203b'}
                              onChange={(e) =>
                                onChange({
                                  ...config,
                                  stageMode: 'kawaii360',
                                  kawaiiProperties: {
                                    ...stageProperties,
                                    skyTintEnabled: true,
                                    skyCustomHorizonColor: e.target.value,
                                  },
                                })
                              }
                              className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Atmosphere & Lighting Sliders */}
                    <div className="space-y-1.5 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                      <div className="metallic-title-plate text-[10px] font-bold">Atmosphere &amp; Sky Dome</div>
                      <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                        <SliderRow
                          label="Key Light Warmth"
                          description="Shifts lamp & stage key light between cool pearl and warm champagne."
                          value={stageProperties.keyLightWarmth ?? 0.5}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.keyLightWarmth ?? 0.5}
                          min={0}
                          max={1}
                          step={0.05}
                          rose
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('keyLightWarmth', v)}
                        />
                        <SliderRow
                          label="Floating Bokeh / Petals"
                          description="Density of smooth optical bokeh & silk petals around the stage."
                          value={stageProperties.particleDensity}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.particleDensity}
                          min={0}
                          max={1}
                          step={0.05}
                          unit="x"
                          rose
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('particleDensity', v)}
                        />
                        <SliderRow
                          label="Particle Float Speed"
                          description="Gentle drift velocity of ambient sky & stage particles."
                          value={stageProperties.particleSpeed}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.particleSpeed}
                          min={0.1}
                          max={2.5}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('particleSpeed', v)}
                        />
                        <SliderRow
                          label="Particle Size"
                          description="Scale of drifting petals, glints & optical bokeh discs."
                          value={stageProperties.particleSize}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.particleSize}
                          min={0.4}
                          max={2.4}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('particleSize', v)}
                        />
                        <SliderRow
                          label="Accent Glow Intensity"
                          description="Brightness of ring halos, opal globes & floor bounce."
                          value={stageProperties.neonGlow}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.neonGlow}
                          min={0}
                          max={2.0}
                          step={0.05}
                          unit="x"
                          rose
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('neonGlow', v)}
                        />
                        <SliderRow
                          label="Spotlight Beams"
                          description="Intensity of soft volumetric lamp cones & floor pools."
                          value={stageProperties.spotlightIntensity}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.spotlightIntensity}
                          min={0}
                          max={2.0}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('spotlightIntensity', v)}
                        />
                        <SliderRow
                          label="Outer Floor Brightness"
                          description="Ambient fill across the marble or pearl floor surface."
                          value={stageProperties.floorAmbient}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.floorAmbient}
                          min={0.02}
                          max={0.60}
                          step={0.02}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('floorAmbient', v)}
                        />
                        <SliderRow
                          label="Floor Fog Density"
                          description="Low-lying ground mist drifting smoothly over the floor."
                          value={stageProperties.fogDensity}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.fogDensity}
                          min={0}
                          max={1.5}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('fogDensity', v)}
                        />
                        <SliderRow
                          label="Floor Fog Speed"
                          description="Drift velocity of ground mist across the floor plane."
                          value={stageProperties.fogSpeed}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.fogSpeed}
                          min={0}
                          max={2.5}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('fogSpeed', v)}
                        />
                        <SliderRow
                          label="360° Sky Brightness"
                          description="Luminance of panoramic Rayleigh sky, aurora or clouds."
                          value={stageProperties.skyBrightness}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.skyBrightness}
                          min={0}
                          max={2.0}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('skyBrightness', v)}
                        />
                        <SliderRow
                          label="360° Sky Drift Speed"
                          description="Slow panoramic cloud & sky horizon drift velocity."
                          value={stageProperties.skyRotationSpeed}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.skyRotationSpeed}
                          min={0}
                          max={2.0}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('skyRotationSpeed', v)}
                        />
                        <SliderRow
                          label="Stage Platform Size"
                          description="Scales floor, center dais, lamps & velvet benches."
                          value={stageProperties.stageScale}
                          defaultValue={DEFAULT_STAGE_PROPERTIES.stageScale}
                          min={0.75}
                          max={1.35}
                          step={0.05}
                          unit="x"
                          locked={locked}
                          onChange={(v) => updateKawaiiProp('stageScale', v)}
                        />
                      </div>
                    </div>

                    {/* Outline Groove & Fire Bloom (only prominent when Celestial Aura or Ember Groove is selected) */}
                    {((stageProperties.trimStyle ?? 'silk_minimal') === 'ember_groove' ||
                      (stageProperties.trimStyle ?? 'silk_minimal') === 'celestial_aura') && (
                      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                        <div className="flex items-center justify-between gap-2">
                          <span className="metallic-title-plate text-[10px] font-bold">
                            <Flame className="w-3 h-3" /> Outline Groove &amp; Aura Bloom
                          </span>
                          <button
                            onClick={() => updateKawaiiProp('outlineGrooveEnabled', !stageProperties.outlineGrooveEnabled)}
                            className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border ${
                              stageProperties.outlineGrooveEnabled
                                ? 'border-white bg-zinc-800/85 neon-cyan'
                                : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                            }`}
                          >
                            {stageProperties.outlineGrooveEnabled ? 'ON' : 'OFF'}
                          </button>
                        </div>

                        <div
                          className={`flex flex-col gap-1.5 ${
                            locked || !stageProperties.outlineGrooveEnabled ? 'pointer-events-none opacity-65' : ''
                          }`}
                        >
                          <SliderRow
                            label="Groove Travel Speed"
                            description="Velocity of luminous accents tracing stage outlines."
                            value={stageProperties.outlineGrooveSpeed}
                            defaultValue={DEFAULT_STAGE_PROPERTIES.outlineGrooveSpeed}
                            min={0}
                            max={3.0}
                            step={0.05}
                            unit="x"
                            rose
                            locked={locked || !stageProperties.outlineGrooveEnabled}
                            onChange={(v) => updateKawaiiProp('outlineGrooveSpeed', v)}
                          />
                          <SliderRow
                            label="Aura Bloom"
                            description="Soft glow hugging stage rings, lamps & benches."
                            value={stageProperties.outlineGrooveBloom}
                            defaultValue={DEFAULT_STAGE_PROPERTIES.outlineGrooveBloom}
                            min={0}
                            max={2.5}
                            step={0.05}
                            unit="x"
                            rose
                            locked={locked || !stageProperties.outlineGrooveEnabled}
                            onChange={(v) => updateKawaiiProp('outlineGrooveBloom', v)}
                          />
                          <SliderRow
                            label="Orb Density"
                            description="Active luminous comet accents along each outline."
                            value={stageProperties.outlineGrooveDensity}
                            defaultValue={DEFAULT_STAGE_PROPERTIES.outlineGrooveDensity}
                            min={0.1}
                            max={1.5}
                            step={0.05}
                            unit="x"
                            locked={locked || !stageProperties.outlineGrooveEnabled}
                            onChange={(v) => updateKawaiiProp('outlineGrooveDensity', v)}
                          />
                          <SliderRow
                            label="Aura &amp; Orb Size"
                            description="Scale of accent orbs & outline ribbon width."
                            value={stageProperties.outlineGrooveSize}
                            defaultValue={DEFAULT_STAGE_PROPERTIES.outlineGrooveSize}
                            min={0.4}
                            max={2.2}
                            step={0.05}
                            unit="x"
                            locked={locked || !stageProperties.outlineGrooveEnabled}
                            onChange={(v) => updateKawaiiProp('outlineGrooveSize', v)}
                          />
                          <SliderRow
                            label="Warm Ember vs Theme Hue"
                            description="Blend between warm plasma ember and stage accent color."
                            value={stageProperties.outlineGrooveFireMix}
                            defaultValue={DEFAULT_STAGE_PROPERTIES.outlineGrooveFireMix}
                            min={0}
                            max={1.0}
                            step={0.05}
                            unit="x"
                            rose
                            locked={locked || !stageProperties.outlineGrooveEnabled}
                            onChange={(v) => updateKawaiiProp('outlineGrooveFireMix', v)}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {/* Curated Gallery Presets */}
                <div className="space-y-1.5 bg-[#090b0f]/80 p-2 rounded-lg border border-white/30">
                  <div className="flex items-center justify-between gap-1">
                    <span className="metallic-title-plate text-[10px] font-bold">
                      <Sparkles className="w-3 h-3" /> Curated Gallery Presets
                    </span>
                    <span className="text-[9px] neon-ui/65">One-tap studio look</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MODULAR_ELEGANT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() =>
                          onChange({
                            ...config,
                            stageMode: 'modular',
                            modularVariant: preset.variant,
                            floorType: preset.floorType,
                            floorShape: preset.floorShape,
                            wallStyle: preset.wallStyle,
                            ceilingStyle: preset.ceilingStyle,
                            trimStyle: preset.trimStyle,
                            accentMetal: preset.accentMetal,
                            envMood: preset.envMood,
                            customColorsEnabled: true,
                            primaryColor: preset.primaryColor,
                            secondaryColor: preset.secondaryColor,
                            floorColor: preset.floorColor,
                            wallColor: preset.wallColor,
                            fogColor: preset.fogColor,
                            wallEnabled: preset.wallEnabled,
                            ceilingEnabled: preset.ceilingEnabled,
                            plinthEnabled: preset.plinthEnabled,
                            particleTypeOverride: preset.particleTypeOverride,
                            particleMotion: preset.particleMotion,
                            reflectiveReflection: preset.reflectiveReflection,
                          })
                        }
                        className="p-1.5 rounded-lg border border-white/20 bg-[#0d1016] hover:border-white/60 text-left transition-colors"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                            style={{
                              background: `linear-gradient(135deg, ${preset.primaryColor} 0%, ${preset.floorColor} 100%)`,
                            }}
                          />
                          <span className="text-[10px] font-bold neon-ui truncate">{preset.label}</span>
                        </div>
                        <div className="text-[8.5px] neon-ui/65 truncate mt-0.5 pl-[18px]">{preset.subtitle}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5-Option Modular 3D Stage Architecture Selector */}
                <div className="space-y-1.5 bg-[#090b0f]/80 p-2 rounded-lg border border-white/30">
                  <div className="flex items-center justify-between gap-1">
                    <span className="metallic-title-plate text-[10px] font-bold">
                      Architectural Variants
                    </span>
                    <span className="text-[9px] neon-ui/65">Smooth PBR geometry</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MODULAR_STAGE_VARIANTS.map((v) => {
                      const selected = modularVariant === v.id;
                      return (
                        <button
                          key={v.id}
                          onClick={() => onChange({ ...config, stageMode: 'modular', modularVariant: v.id })}
                          className={`p-1.5 rounded-lg border text-left transition-colors ${
                            selected
                              ? 'border-white bg-zinc-800/90 neon-cyan'
                              : 'border-white/20 bg-[#0d1016] neon-ui opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold truncate">{v.label}</span>
                            <span
                              className={`text-[8.5px] px-1 rounded border font-mono-tabular ${
                                selected ? 'border-white/75 neon-cyan' : 'border-white/20 opacity-65'
                              }`}
                            >
                              {v.tag}
                            </span>
                          </div>
                          <div className="text-[8.5px] neon-ui/65 truncate mt-0.5">{v.summary}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Architectural Styles, Accent Metal & Environment Mood */}
                <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="metallic-title-plate text-[10px] font-bold">Materials, Trim &amp; Mood</div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[9.5px] neon-ui/80 block mb-1">Wall Style</label>
                      <select
                        value={config.wallStyle ?? 'fluted_panels'}
                        onChange={(e) =>
                          onChange({ ...config, wallStyle: e.target.value as ModularWallStyle })
                        }
                        className="w-full bg-[#090b0f] border border-white/35 rounded px-2 py-1 text-[10px] neon-cyan"
                      >
                        {MODULAR_WALL_STYLES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9.5px] neon-ui/80 block mb-1">Ceiling Style</label>
                      <select
                        value={config.ceilingStyle ?? 'canopy_oculus'}
                        onChange={(e) =>
                          onChange({ ...config, ceilingStyle: e.target.value as ModularCeilingStyle })
                        }
                        className="w-full bg-[#090b0f] border border-white/35 rounded px-2 py-1 text-[10px] neon-cyan"
                      >
                        {MODULAR_CEILING_STYLES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="text-[9.5px] neon-ui/80 mb-1">Trim Style</div>
                    <div className="grid grid-cols-4 gap-1">
                      {MODULAR_TRIM_STYLES.map((ts) => (
                        <button
                          key={ts.id}
                          onClick={() => onChange({ ...config, trimStyle: ts.id })}
                          className={`min-h-[22px] rounded text-[9px] font-semibold border ${
                            (config.trimStyle ?? 'minimal_hairline') === ts.id
                              ? 'border-white bg-zinc-800/85 neon-cyan'
                              : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                          }`}
                        >
                          {ts.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[9.5px] neon-ui/80 mb-1">Accent Metal</div>
                    <div className="grid grid-cols-4 gap-1">
                      {MODULAR_ACCENT_METALS.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => onChange({ ...config, accentMetal: m.id })}
                          className={`min-h-[22px] px-1 rounded text-[9px] font-semibold border flex items-center justify-center gap-1 ${
                            (config.accentMetal ?? 'champagne_gold') === m.id
                              ? 'border-white bg-zinc-800/85 neon-cyan'
                              : 'border-white/20 bg-[#0d1016] neon-ui opacity-75'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-white/40"
                            style={{ backgroundColor: m.swatch }}
                          />
                          <span className="truncate">{m.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[9.5px] neon-ui/80 mb-1">Environment Mood</div>
                    <div className="grid grid-cols-3 gap-1">
                      {MODULAR_ENV_MOODS.map((em) => (
                        <button
                          key={em.id}
                          onClick={() => onChange({ ...config, envMood: em.id })}
                          className={`min-h-[22px] px-1.5 rounded text-[9px] font-semibold border flex items-center gap-1 ${
                            (config.envMood ?? 'midnight') === em.id
                              ? 'border-white bg-zinc-800/85 neon-cyan'
                              : 'border-white/20 bg-[#0d1016] neon-ui opacity-75'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-white/40"
                            style={{ backgroundColor: em.swatch }}
                          />
                          <span className="truncate">{em.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Room Structure Toggles, Plinth & Sizes */}
                <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="metallic-title-plate text-[10px] font-bold">Room Structure &amp; Center Plinth</div>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      onClick={() => onChange({ ...config, floorEnabled: !config.floorEnabled })}
                      className={`min-h-[24px] px-1 rounded text-[9.5px] font-semibold border ${
                        config.floorEnabled ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                      }`}
                    >
                      Floor {config.floorEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => onChange({ ...config, wallEnabled: !config.wallEnabled })}
                      className={`min-h-[24px] px-1 rounded text-[9.5px] font-semibold border ${
                        config.wallEnabled ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                      }`}
                    >
                      Walls {config.wallEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => onChange({ ...config, ceilingEnabled: !config.ceilingEnabled })}
                      className={`min-h-[24px] px-1 rounded text-[9.5px] font-semibold border ${
                        config.ceilingEnabled ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                      }`}
                    >
                      Roof {config.ceilingEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => onChange({ ...config, plinthEnabled: !(config.plinthEnabled ?? true) })}
                      className={`min-h-[24px] px-1 rounded text-[9.5px] font-semibold border ${
                        (config.plinthEnabled ?? true)
                          ? 'border-white bg-zinc-800/85 neon-cyan'
                          : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                      }`}
                    >
                      Plinth {(config.plinthEnabled ?? true) ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[9.5px] neon-ui/80 block mb-1">Floor Shape</label>
                      <select
                        value={config.floorShape}
                        onChange={(e) => onChange({ ...config, floorShape: e.target.value as StageFloorShape })}
                        className="w-full bg-[#090b0f] border border-white/35 rounded px-2 py-1 text-[10.5px] neon-cyan"
                      >
                        {FLOOR_SHAPES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9.5px] neon-ui/80 block mb-1">Floor Material</label>
                      <select
                        value={config.floorType}
                        onChange={(e) => onChange({ ...config, floorType: e.target.value as StageFloorType })}
                        className="w-full bg-[#090b0f] border border-white/35 rounded px-2 py-1 text-[10.5px] neon-cyan"
                      >
                        {FLOOR_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                    <SliderRow
                      label="Stage Radius Size"
                      description="Expands or tightens the architectural floor & colonnade."
                      value={config.floorSize}
                      defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.floorSize}
                      min={4}
                      max={18}
                      step={0.5}
                      unit="m"
                      locked={locked}
                      onChange={(v) => onChange({ ...config, floorSize: v })}
                    />
                    {(config.plinthEnabled ?? true) && (
                      <>
                        <SliderRow
                          label="Plinth Radius"
                          description="Width of the beveled center dais under the character."
                          value={config.plinthRadius ?? 2.0}
                          defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.plinthRadius ?? 2.0}
                          min={1.0}
                          max={4.5}
                          step={0.1}
                          unit="m"
                          locked={locked}
                          onChange={(v) => onChange({ ...config, plinthRadius: v })}
                        />
                        <SliderRow
                          label="Plinth Height"
                          description="Subtle elevation of the beveled marble or pearl dais."
                          value={config.plinthHeight ?? 0.08}
                          defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.plinthHeight ?? 0.08}
                          min={0.02}
                          max={0.28}
                          step={0.02}
                          unit="m"
                          locked={locked}
                          onChange={(v) => onChange({ ...config, plinthHeight: v })}
                        />
                      </>
                    )}
                    {config.wallEnabled && (
                      <>
                        <SliderRow
                          label="Wall Height"
                          description="Raises the studio walls & fluted panels toward the ceiling."
                          value={config.wallHeight}
                          defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.wallHeight}
                          min={2}
                          max={10}
                          step={0.5}
                          unit="m"
                          locked={locked}
                          onChange={(v) => onChange({ ...config, wallHeight: v })}
                        />
                        <SliderRow
                          label="Wall Opacity"
                          description="Blends between sheer frosted glass and solid panels."
                          value={config.wallOpacity}
                          defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.wallOpacity}
                          min={0.1}
                          max={1.0}
                          step={0.05}
                          locked={locked}
                          onChange={(v) => onChange({ ...config, wallOpacity: v })}
                        />
                      </>
                    )}
                    {config.ceilingEnabled && (
                      <>
                        <SliderRow
                          label="Ceiling Height"
                          description="Raises or lowers the overhead canopy or ribbed dome."
                          value={config.ceilingHeight}
                          defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.ceilingHeight}
                          min={2.5}
                          max={11}
                          step={0.5}
                          unit="m"
                          rose
                          locked={locked}
                          onChange={(v) => onChange({ ...config, ceilingHeight: v })}
                        />
                        <SliderRow
                          label="Ceiling Opacity"
                          description="Sets how sheer or solid the overhead architecture looks."
                          value={config.ceilingOpacity}
                          defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.ceilingOpacity}
                          min={0.1}
                          max={1.0}
                          step={0.05}
                          rose
                          locked={locked}
                          onChange={(v) => onChange({ ...config, ceilingOpacity: v })}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Reflection, Outlines & Floor Fog */}
                <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="metallic-title-plate text-[10px] font-bold">Mirror, Trim Glow &amp; Floor Fog</div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => onChange({ ...config, neonOutlines: !config.neonOutlines })}
                      className={`min-h-[24px] px-2 rounded text-[10px] font-semibold border ${
                        config.neonOutlines ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                      }`}
                    >
                      Accent Trim {config.neonOutlines ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => onChange({ ...config, grooveFog: !config.grooveFog })}
                      className={`min-h-[24px] px-2 rounded text-[10px] font-semibold border ${
                        config.grooveFog ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                      }`}
                    >
                      Floor Mist {config.grooveFog ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                    <SliderRow
                      label="Mirror Reflection Strength"
                      description="Polishes marble, pearl or slate for a crisp floor reflection."
                      value={config.reflectiveReflection}
                      defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.reflectiveReflection}
                      min={0}
                      max={1}
                      step={0.05}
                      rose
                      locked={locked}
                      onChange={(v) => onChange({ ...config, reflectiveReflection: v })}
                    />
                    {config.neonOutlines && (
                      <SliderRow
                        label="Trim Glow Intensity"
                        description="Controls the soft emissive luminance of architectural trims."
                        value={config.outlineIntensity}
                        defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.outlineIntensity}
                        min={0.2}
                        max={2.5}
                        step={0.05}
                        unit="x"
                        rose
                        locked={locked}
                        onChange={(v) => onChange({ ...config, outlineIntensity: v })}
                      />
                    )}
                    {config.grooveFog && (
                      <SliderRow
                        label="Floor Mist Density"
                        description="Soft low-lying mist drifting across the gallery floor."
                        value={config.fogDensity}
                        defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.fogDensity}
                        min={0.1}
                        max={2.2}
                        step={0.05}
                        locked={locked}
                        onChange={(v) => onChange({ ...config, fogDensity: v })}
                      />
                    )}
                  </div>
                </div>

                {/* 100 Stage Themes + Color Customization */}
                <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="flex items-center justify-between gap-1">
                    <span className="metallic-title-plate font-bold text-[10px]">Stage Themes (1 - 100)</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          onChange({
                            ...config,
                            themeIndex: (config.themeIndex + 99) % ALL_STAGE_THEMES.length,
                          })
                        }
                        className="min-h-[20px] px-1.5 rounded border border-white/30 bg-[#0d1016] neon-cyan text-[9.5px]"
                      >
                        Prev
                      </button>
                      <button
                        onClick={() =>
                          onChange({
                            ...config,
                            themeIndex: (config.themeIndex + 1) % ALL_STAGE_THEMES.length,
                          })
                        }
                        className="min-h-[20px] px-1.5 rounded border border-white/30 bg-[#0d1016] neon-cyan text-[9.5px]"
                      >
                        Next
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="w-3 h-3 neon-ui absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-75" />
                    <input
                      type="text"
                      value={themeSearch}
                      onChange={(e) => setThemeSearch(e.target.value)}
                      placeholder="Filter 100 themes (sakura, fire, ice, star, 42)..."
                      className="w-full pl-6 pr-2 py-1 rounded bg-[#090b0f] border border-white/30 text-[10px] neon-ui placeholder-zinc-400/70 focus:outline-none focus:border-white"
                    />
                  </div>

                  <select
                    value={config.themeIndex}
                    onChange={(e) => onChange({ ...config, themeIndex: parseInt(e.target.value, 10) })}
                    className="w-full bg-[#090b0f] border border-white/35 rounded px-2 py-1.5 text-[10.5px] neon-cyan"
                  >
                    {filteredThemes.map(({ th, idx }) => (
                      <option key={th.themeId} value={idx}>
                        #{th.name} · [{th.particleType.toUpperCase()}]
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center justify-between text-[9.5px] pt-0.5">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full inline-block border border-white/30" style={{ backgroundColor: activePrimary }} />
                      <span className="w-2.5 h-2.5 rounded-full inline-block border border-white/30" style={{ backgroundColor: activeSecondary }} />
                      <span className="neon-ui">Particle: {currentTheme.particleType.toUpperCase()}</span>
                    </span>
                    <button
                      onClick={() => onChange({ ...config, customColorsEnabled: !config.customColorsEnabled })}
                      className={`min-h-[20px] px-2 rounded border text-[9.5px] font-semibold flex items-center gap-1 ${
                        config.customColorsEnabled ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui'
                      }`}
                    >
                      <Palette className="w-2.5 h-2.5" />
                      <span>Custom {config.customColorsEnabled ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>

                  {config.customColorsEnabled && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/15">
                      {(
                        [
                          ['primaryColor', 'Primary Glow'],
                          ['secondaryColor', 'Secondary Glow'],
                          ['floorColor', 'Floor Tint'],
                          ['fogColor', 'Fog & Mist'],
                        ] as const
                      ).map(([field, label]) => (
                        <label
                          key={field}
                          className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-white/25 bg-[#0d1016] cursor-pointer"
                        >
                          <span className="text-[9.5px] neon-ui">{label}</span>
                          <input
                            type="color"
                            value={config[field]}
                            onChange={(e) => onChange({ ...config, [field]: e.target.value })}
                            className="w-5 h-4 p-0 rounded border-0 bg-transparent cursor-pointer"
                          />
                        </label>
                      ))}
                      <label className="col-span-2 flex items-center justify-between gap-1 px-1.5 py-1 rounded border border-white/25 bg-[#0d1016] cursor-pointer">
                        <span className="text-[9.5px] neon-ui">Wall &amp; Architecture Color</span>
                        <input
                          type="color"
                          value={config.wallColor ?? '#1b1d28'}
                          onChange={(e) => onChange({ ...config, wallColor: e.target.value })}
                          className="w-5 h-4 p-0 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Atmospheric Optical Particles */}
                <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
                  <div className="metallic-title-plate text-[10px] font-bold">
                    <Sparkles className="w-3 h-3" /> Atmospheric Particles
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                    {PARTICLE_CHOICES.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onChange({ ...config, particleTypeOverride: p.id })}
                        className={`shrink-0 min-h-[22px] px-2 rounded text-[9.5px] font-semibold border ${
                          config.particleTypeOverride === p.id
                            ? 'border-white bg-zinc-800/85 neon-cyan'
                            : 'border-white/20 bg-[#0d1016] neon-ui'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="text-[9.5px] neon-ui/80 mb-1">Particle Motion</div>
                    <div className="grid grid-cols-3 gap-1">
                      {MODULAR_PARTICLE_MOTIONS.map((pm) => (
                        <button
                          key={pm.id}
                          onClick={() => onChange({ ...config, particleMotion: pm.id })}
                          className={`min-h-[22px] rounded text-[9.5px] font-semibold border ${
                            (config.particleMotion ?? 'float') === pm.id
                              ? 'border-white bg-zinc-800/85 neon-cyan'
                              : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                          }`}
                        >
                          {pm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                    <SliderRow
                      label="Particle Size"
                      description="Fine optical sparkles vs soft floating silk petals."
                      value={config.particleSize}
                      defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.particleSize}
                      min={0.4}
                      max={2.4}
                      step={0.05}
                      unit="x"
                      locked={locked}
                      onChange={(v) => onChange({ ...config, particleSize: v })}
                    />
                    <SliderRow
                      label="Drift Speed"
                      description="Gentle floating, rising or falling velocity."
                      value={config.particleSpeed}
                      defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.particleSpeed}
                      min={0.2}
                      max={2.5}
                      step={0.05}
                      unit="x"
                      locked={locked}
                      onChange={(v) => onChange({ ...config, particleSpeed: v })}
                    />
                    <SliderRow
                      label="Soft Glow Boost"
                      description="Subtle shimmer brightness of floating bokeh & petals."
                      value={config.particleGlow}
                      defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.particleGlow}
                      min={0.3}
                      max={2.5}
                      step={0.05}
                      unit="x"
                      rose
                      locked={locked}
                      onChange={(v) => onChange({ ...config, particleGlow: v })}
                    />
                    <SliderRow
                      label="Particle Count"
                      description="Instanced ambient particle count (optimized for mobile)."
                      value={config.particleCount}
                      defaultValue={DEFAULT_STAGE_ADVANCED_CONFIG.particleCount}
                      min={0}
                      max={240}
                      step={8}
                      locked={locked}
                      onChange={(v) => onChange({ ...config, particleCount: v })}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* CUSTOM STAGES: 3D Stage Prop Import (.pmx / .pmd / .x / .glb / .obj / .zip) + PC MMD AutoLuminous */}
        {showCustom && (
          <>
        <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/30">
          <div className="flex items-center justify-between gap-1.5">
            <span className="metallic-title-plate text-[10px] font-semibold">
              <Layers className="w-3 h-3" /> Import Stage
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {onStageImportModeChange && (
                <>
                  <button
                    onClick={() => onStageImportModeChange('replace')}
                    className={`min-h-[20px] px-1.5 rounded text-[9px] font-semibold border transition-colors ${
                      stageImportMode === 'replace'
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
                    }`}
                  >
                    Replace
                  </button>
                  <button
                    onClick={() => onStageImportModeChange('add')}
                    className={`min-h-[20px] px-1.5 rounded text-[9px] font-semibold border flex items-center gap-0.5 transition-colors ${
                      stageImportMode === 'add'
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
                    }`}
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>Add</span>
                  </button>
                </>
              )}
              {importedStageName && (
                <button
                  onClick={onClearStageProp}
                  className="min-h-[20px] px-1.5 rounded border border-white/40 bg-[#0d1016] neon-ui text-[9px] flex items-center gap-0.5"
                >
                  <Trash2 className="w-2.5 h-2.5" /> Clear
                </button>
              )}
            </div>
          </div>

          <label className="w-full min-h-[28px] px-2.5 rounded bg-[#0d1016] border border-white/45 hover:border-white flex items-center justify-between gap-2 cursor-pointer text-[10px] font-semibold neon-cyan transition-colors">
            <span className="truncate">
              {importedStageName
                ? `Loaded: ${importedStageName}`
                : stageImportMode === 'add'
                  ? 'Add Stage (.pmx / .pmd / .x / .glb / .zip)'
                  : 'Import Stage (.pmx / .pmd / .x / .glb / .zip)'}
            </span>
            <span className="shrink-0">Browse</span>
            <input
              type="file"
              multiple
              accept=".glb,.gltf,.obj,.pmx,.pmd,.x,.zip,.vmd,.png,.jpg,.jpeg,.webp,.bmp,.tga,.spa,.sph"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onUploadStageFiles(e.target.files);
                }
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>

          {importedStageName && importedStageStats && (
            <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-1 rounded bg-[#0d1016] border border-white/20 text-[9.5px]">
              <span className="neon-cyan font-semibold">
                {importedStageStats.source} · {importedStageStats.total} Mats
              </span>
              <span className="neon-pink font-semibold">
                AutoLuminous: {importedStageStats.autoLuminousCount} · Morphs: {importedStageStats.morphCount}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() =>
                onChange({
                  ...config,
                  tvScreenMode: (config.tvScreenMode ?? 'live') === 'live' ? 'original' : 'live',
                })
              }
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border transition-colors ${
                (config.tvScreenMode ?? 'live') === 'live'
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
              }`}
              title="Switch screen.bmp materials between live recursive camera feed and original image file"
            >
              TV Screen: {(config.tvScreenMode ?? 'live') === 'live' ? 'Live' : 'Original'}
            </button>
            <button
              onClick={() =>
                onChange({
                  ...config,
                  tvScreenFit: (config.tvScreenFit ?? 'cover') === 'cover' ? 'stretch' : 'cover',
                })
              }
              disabled={(config.tvScreenMode ?? 'live') !== 'live'}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border transition-colors disabled:opacity-45 ${
                (config.tvScreenFit ?? 'cover') === 'cover'
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-75'
              }`}
              title="Cover crops viewport to match the TV quad aspect ratio without stretching; Stretch maps full UV 0..1"
            >
              TV Aspect: {(config.tvScreenFit ?? 'cover') === 'cover' ? 'Cover' : 'Stretch'}
            </button>
          </div>

          {/* Loaded ZIP / Multi-Stage Entries */}
          {loadedStageEntries.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-white/15">
              <div className="text-[9px] font-semibold neon-cyan opacity-85">
                Loaded Stage Files ({loadedStageEntries.length})
              </div>
              <div className="flex flex-col gap-0.5">
                {loadedStageEntries.map((entry) => {
                  const stem = translateMMDName(entry.name.replace(/\.(pmx|pmd|glb|gltf|obj|x)$/i, ''), 'stage');
                  const matchedCached = stageHistory.find((c) => c.id === entry.cacheId);
                  return (
                    <button
                      key={`stage-pack-${entry.cacheId}`}
                      onClick={() => {
                        if (matchedCached && onLoadCachedAsset) {
                          onLoadCachedAsset(matchedCached);
                        } else if (onLoadCachedAsset) {
                          onLoadCachedAsset({
                            id: entry.cacheId,
                            name: entry.name,
                            kind: 'stage',
                            sizeBytes: 0,
                            createdAt: Date.now(),
                          });
                        }
                      }}
                      className="w-full px-2 py-1 rounded bg-[#0d1016] border border-white/20 hover:border-white/55 text-left flex items-center justify-between gap-1.5"
                    >
                      <span className="text-[9.5px] font-medium neon-ui truncate">{stem}</span>
                      <span className="text-[8.5px] font-mono-tabular neon-cyan shrink-0 uppercase">
                        {stageImportMode === 'add' ? '+ Add' : entry.kind}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Separated Stage History (All items visible, compact text) */}
          {stageHistory.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-white/15">
              <div className="text-[9px] font-semibold neon-ui/80">
                Stage History ({stageHistory.length})
              </div>
              <div className="flex flex-col gap-0.5">
                {stageHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-[#0d1016]/90 border border-white/15"
                  >
                    <button
                      onClick={() => onLoadCachedAsset?.(item)}
                      className="flex-1 min-w-0 text-left bg-transparent py-0.5 flex items-center justify-between gap-1.5"
                    >
                      <span className="text-[9.5px] font-medium neon-ui truncate">
                        {translateMMDName(item.name.replace(/\.(pmx|pmd|glb|gltf|obj|x)$/i, ''), 'stage')}
                      </span>
                      <span className="text-[8.5px] neon-cyan font-mono-tabular opacity-75 shrink-0">
                        {(item.sizeBytes / (1024 * 1024)).toFixed(1)}M
                      </span>
                    </button>
                    {onDeleteCachedAsset && (
                      <button
                        onClick={() => onDeleteCachedAsset(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="p-0.5 neon-ui opacity-70 hover:opacity-100 shrink-0 bg-transparent"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stage VMD Motion / Light Track */}
          <div className="flex items-center gap-1">
            <label className="flex-1 min-w-0 min-h-[26px] px-2 rounded bg-[#0d1016] border border-white/35 hover:border-white flex items-center justify-between gap-2 cursor-pointer text-[10px] font-semibold neon-cyan">
              <span className="truncate">
                {importedStageVMDName ? `Stage VMD: ${importedStageVMDName}` : 'Load Stage VMD / Light (.vmd / .zip)'}
              </span>
              <span className="shrink-0">Browse</span>
              <input
                type="file"
                multiple
                accept=".vmd,.zip"
                onChange={(e) => {
                  if (e.target.files?.length) onUploadStageVMD(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
            {importedStageVMDName && (
              <button
                onClick={onClearStageVMD}
                className="min-h-[26px] px-2 rounded border border-white/40 bg-[#0d1016] neon-pink text-[9.5px] font-semibold shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          {stageVmdHistory.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-white/15">
              <div className="text-[9px] font-semibold neon-ui/80">
                Stage VMD History ({stageVmdHistory.length})
              </div>
              <div className="flex flex-col gap-0.5">
                {stageVmdHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-[#0d1016]/90 border border-white/15"
                  >
                    <button
                      onClick={() => onLoadCachedAsset?.(item)}
                      className="flex-1 min-w-0 text-left bg-transparent py-0.5 flex items-center justify-between gap-1.5"
                    >
                      <span className="text-[9.5px] font-medium neon-ui truncate">
                        {translateMMDName(item.name, 'stage_vmd')}
                      </span>
                      <span className="text-[8.5px] neon-cyan font-mono-tabular opacity-75 shrink-0">
                        {(item.sizeBytes / 1024).toFixed(0)}K
                      </span>
                    </button>
                    {onDeleteCachedAsset && (
                      <button
                        onClick={() => onDeleteCachedAsset(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="p-0.5 neon-ui opacity-70 hover:opacity-100 shrink-0 bg-transparent"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* PC MMD AutoLuminous, Lighting, Grounding & Morphs (32 Properties) */}
        <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
          <div className="flex items-center justify-between gap-1">
            <span className="metallic-title-plate text-[10px] font-bold">
              <Sparkles className="w-3 h-3" /> PC MMD AutoLuminous &amp; Stage Fidelity (32)
            </span>
            <button
              onClick={handleResetAutoLuminous}
              className="min-h-[20px] px-1.5 rounded border border-white/35 bg-[#0d1016] neon-ui text-[9px] flex items-center gap-0.5 shrink-0"
              title="Reset all 32 AutoLuminous, neon bloom, overlay & stair properties"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset AL
            </button>
          </div>

          {/* 5 Toggle Switches (Props #1, #13, #14, #17, #20) */}
          <div className="grid grid-cols-3 gap-1">
            <button
              onClick={() => updateAutoLuminous('enabled', !stageAutoLuminous.enabled)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.enabled
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              AutoLuminous: {stageAutoLuminous.enabled ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateAutoLuminous('stageShadowReceive', !stageAutoLuminous.stageShadowReceive)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.stageShadowReceive
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Shadows: {stageAutoLuminous.stageShadowReceive ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateAutoLuminous('fallbackNeonDetect', !stageAutoLuminous.fallbackNeonDetect)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.fallbackNeonDetect
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Name Neon: {stageAutoLuminous.fallbackNeonDetect ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() =>
                updateAutoLuminous(
                  'preserveOriginalColors',
                  stageAutoLuminous.preserveOriginalColors === false
                )
              }
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.preserveOriginalColors !== false
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Keep Stage Colors: {stageAutoLuminous.preserveOriginalColors !== false ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() =>
                updateAutoLuminous('doubleSidedStage', !stageAutoLuminous.doubleSidedStage)
              }
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.doubleSidedStage
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              2-Sided Walls: {stageAutoLuminous.doubleSidedStage ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => updateAutoLuminous('allowSkyOverlay', !stageAutoLuminous.allowSkyOverlay)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.allowSkyOverlay
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Sky Dome Overlay: {stageAutoLuminous.allowSkyOverlay ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateAutoLuminous('allowParticleOverlay', !stageAutoLuminous.allowParticleOverlay)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.allowParticleOverlay
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Particles Overlay: {stageAutoLuminous.allowParticleOverlay ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateAutoLuminous('allowFloorFogOverlay', !stageAutoLuminous.allowFloorFogOverlay)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.allowFloorFogOverlay
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Floor Fog Overlay: {stageAutoLuminous.allowFloorFogOverlay ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateAutoLuminous('autoGroundStairs', stageAutoLuminous.autoGroundStairs === false)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                stageAutoLuminous.autoGroundStairs !== false
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Auto Stair Ground: {stageAutoLuminous.autoGroundStairs !== false ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Precision Sliders */}
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Neutral Light Balance"
              description="Prevents warm/colored character shader tints from overwriting custom imported stage colors (1.00 = true white)."
              value={stageAutoLuminous.neutralLightBalance ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.neutralLightBalance}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.neutralLightBalance}
              min={0}
              max={1.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('neutralLightBalance', v)}
            />
            <SliderRow
              label="DirectX (.x) Emissive Fidelity"
              description="Balances baked .x emissive glow against AutoLuminous bloom so glowing walls stay vibrant without blowing out."
              value={stageAutoLuminous.xEmissiveFidelity ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.xEmissiveFidelity}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.xEmissiveFidelity}
              min={0}
              max={1.5}
              step={0.05}
              unit="x"
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('xEmissiveFidelity', v)}
            />
            <SliderRow
              label="AutoLuminous Glow Intensity"
              description="HDR radiance strength for PC MMD glowing lamps, LEDs & neon signs (SpecPower > threshold)."
              value={stageAutoLuminous.intensity}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.intensity}
              min={0}
              max={5.0}
              step={0.05}
              unit="x"
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('intensity', v)}
            />
            <SliderRow
              label="Specular Power Threshold"
              description="PC MMD AutoLuminous trigger cutoff (PC MMD default = 100; lower lets softer neons glow)."
              value={stageAutoLuminous.powerThreshold}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.powerThreshold}
              min={10}
              max={150}
              step={1}
              locked={locked}
              onChange={(v) => updateAutoLuminous('powerThreshold', v)}
            />
            <SliderRow
              label="Glow Power Curve"
              description="Shapes how fast brightness climbs above threshold (smooth gradient vs crisp neon punch)."
              value={stageAutoLuminous.powerCurve}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.powerCurve}
              min={0.4}
              max={2.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('powerCurve', v)}
            />
            <SliderRow
              label="Neon Saturation"
              description="Boosts color richness of emitting neon signs & stage light bars."
              value={stageAutoLuminous.saturation}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.saturation}
              min={0.5}
              max={2.0}
              step={0.05}
              unit="x"
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('saturation', v)}
            />
            <SliderRow
              label="PMX Ambient RGB Boost"
              description="Multiplies authored PMX ambient material color so stage walls aren't pitch black."
              value={stageAutoLuminous.ambientBoost}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.ambientBoost}
              min={0}
              max={2.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('ambientBoost', v)}
            />
            <SliderRow
              label="Diffuse Tint Mix"
              description="Blends PMX/DirectX material diffuse tint onto stage textures."
              value={stageAutoLuminous.diffuseTintMix}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.diffuseTintMix}
              min={0}
              max={1.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('diffuseTintMix', v)}
            />
            <SliderRow
              label="Sphere Map (.spa/.sph)"
              description="Controls metallic/glossy additive (.spa) and multiply (.sph) stage reflections."
              value={stageAutoLuminous.sphereMapStrength}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.sphereMapStrength}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('sphereMapStrength', v)}
            />
            <SliderRow
              label="Stage Shadow / Toon Lift"
              description="Raises brightness inside shadowed stage corners so textures remain clearly visible."
              value={stageAutoLuminous.toonShadowLift}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.toonShadowLift}
              min={0}
              max={1.0}
              step={0.05}
              locked={locked}
              onChange={(v) => updateAutoLuminous('toonShadowLift', v)}
            />
            <SliderRow
              label="Stage Exposure"
              description="Overall luminance multiplier across the entire imported 3D stage."
              value={stageAutoLuminous.stageExposure}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageExposure}
              min={0.3}
              max={2.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageExposure', v)}
            />
            <SliderRow
              label="VMD Light Track Mix"
              description="Blends dynamic spotlight color & angle keyframes from VMD Light tracks onto dancer & stage."
              value={stageAutoLuminous.vmdLightStrength}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.vmdLightStrength}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('vmdLightStrength', v)}
            />
            <SliderRow
              label="Stage Morph Speed"
              description="Playback multiplier for Stage VMD Bone, Material & AutoLuminous slider morphs."
              value={stageAutoLuminous.stageMorphSpeed}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageMorphSpeed}
              min={0.25}
              max={3.0}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageMorphSpeed', v)}
            />
            <SliderRow
              label="Imported Stage Scale"
              description="Resizes the imported stage world uniformly around stage center (1.0x = exact MMD scale)."
              value={stageAutoLuminous.stageScale}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageScale}
              min={0.25}
              max={2.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageScale', v)}
            />
            <SliderRow
              label="Stage Floor Height Offset"
              description="Raises or lowers the imported stage relative to the dancer's feet (meters)."
              value={stageAutoLuminous.stageOffsetY}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageOffsetY}
              min={-3.0}
              max={3.0}
              step={0.05}
              unit="m"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageOffsetY', v)}
            />
            <SliderRow
              label="Stage Color Saturation"
              description="Lifts dull or washed-out stage textures with richer color saturation."
              value={stageAutoLuminous.stageColorSaturation ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageColorSaturation}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageColorSaturation}
              min={0.5}
              max={2.2}
              step={0.04}
              unit="x"
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageColorSaturation', v)}
            />
            <SliderRow
              label="Stage Contrast"
              description="Deepens shadows and brightens stage architectural detail against flat gray lighting."
              value={stageAutoLuminous.stageContrast ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageContrast}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageContrast}
              min={0.75}
              max={1.65}
              step={0.02}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageContrast', v)}
            />
            <SliderRow
              label="Neon Light Amplifier"
              description="Boosts vivid glowing color radiance of stage lights and emissive strips without white washout."
              value={stageAutoLuminous.neonAmplifier ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.neonAmplifier}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.neonAmplifier}
              min={0.5}
              max={4.0}
              step={0.05}
              unit="x"
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('neonAmplifier', v)}
            />
            <SliderRow
              label="Anti-White Hue Preserve"
              description="Locks bright AutoLuminous & ACES bloom hues so high neon intensity stays colorful instead of turning pure white."
              value={stageAutoLuminous.antiWhitePreserve ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.antiWhitePreserve}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.antiWhitePreserve}
              min={0}
              max={1.0}
              step={0.02}
              rose
              locked={locked}
              onChange={(v) => updateAutoLuminous('antiWhitePreserve', v)}
            />
            <SliderRow
              label="Stage Bloom Boost"
              description="Amplifies glowing AutoLuminous halo strength around stage lamps and neon strips."
              value={stageAutoLuminous.stageBloomBoost ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageBloomBoost}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageBloomBoost}
              min={0.2}
              max={3.5}
              step={0.05}
              unit="x"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageBloomBoost', v)}
            />
            <SliderRow
              label="Stage Bloom Spread"
              description="Controls halo radius width around glowing neon signs and stage tubes."
              value={stageAutoLuminous.stageBloomSpread ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageBloomSpread}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stageBloomSpread}
              min={0.1}
              max={1.5}
              step={0.03}
              locked={locked}
              onChange={(v) => updateAutoLuminous('stageBloomSpread', v)}
            />
            <SliderRow
              label="Stair Max Climb Height"
              description="Maximum step/platform height above floor that characters automatically climb onto instead of spawning inside stairs."
              value={stageAutoLuminous.stairMaxClimb ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stairMaxClimb}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stairMaxClimb}
              min={0.3}
              max={4.0}
              step={0.05}
              unit="m"
              locked={locked}
              onChange={(v) => updateAutoLuminous('stairMaxClimb', v)}
            />
            <SliderRow
              label="Stair Step Smoothness"
              description="Controls how smoothly dancers glide up and down multi-step staircases."
              value={stageAutoLuminous.stairStepSmoothness ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stairStepSmoothness}
              defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.stairStepSmoothness}
              min={2}
              max={35}
              step={1}
              locked={locked}
              onChange={(v) => updateAutoLuminous('stairStepSmoothness', v)}
            />
          </div>

          <div className="pt-1.5 mt-1 border-t border-white/15 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-bold neon-cyan tracking-wide">
                PC MMD ObjectLuminous
              </span>
              <div className="flex items-center gap-1">
                {importedStageProps.length > 0 && (
                  <button
                    onClick={() =>
                      updateAutoLuminous(
                        'objectLuminousTarget',
                        stageAutoLuminous.objectLuminousTarget === 'selected_prop'
                          ? 'stage'
                          : 'selected_prop'
                      )
                    }
                    disabled={locked || !stageAutoLuminous.objectLuminousEnabled}
                    className={`min-h-[20px] px-1.5 rounded text-[9px] font-semibold border disabled:opacity-40 ${
                      stageAutoLuminous.objectLuminousTarget === 'selected_prop'
                        ? 'border-cyan-300/70 bg-cyan-950/50 text-cyan-200'
                        : 'border-white/25 bg-[#0d1016] neon-ui'
                    }`}
                    title="Apply ObjectLuminous to whole stage or only the selected prop in Stage Props below"
                  >
                    {stageAutoLuminous.objectLuminousTarget === 'selected_prop'
                      ? 'Selected Prop'
                      : 'Whole Stage'}
                  </button>
                )}
                <button
                  onClick={() =>
                    updateAutoLuminous(
                      'objectLuminousEnabled',
                      !stageAutoLuminous.objectLuminousEnabled
                    )
                  }
                  disabled={locked}
                  className={`min-h-[20px] px-1.5 rounded text-[9px] font-semibold border disabled:opacity-40 ${
                    stageAutoLuminous.objectLuminousEnabled
                      ? 'border-white bg-zinc-800/85 neon-cyan'
                      : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                  }`}
                >
                  {stageAutoLuminous.objectLuminousEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            <p className="text-[9px] text-white/55 leading-snug">
              Makes stage objects glow using their own colors even when SpecPower ≤ 100 (like Soboro&apos;s ObjectLuminous.fx).
            </p>
            <div className="space-y-1.5">
              <SliderRow
                label="ObjectLuminous Intensity"
                description="Self-lit glow strength on ObjectLuminous surfaces without washing out colors."
                value={
                  stageAutoLuminous.objectLuminousIntensity ??
                  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.objectLuminousIntensity ??
                  0.95
                }
                defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.objectLuminousIntensity ?? 0.95}
                min={0.0}
                max={3.0}
                step={0.05}
                unit="x"
                locked={locked || !stageAutoLuminous.objectLuminousEnabled}
                onChange={(v) => updateAutoLuminous('objectLuminousIntensity', v)}
              />
              <SliderRow
                label="ObjectLuminous Luma Cutoff"
                description="Keeps dark walls/frames unlit while bright lamps, tiles, and panels glow."
                value={
                  stageAutoLuminous.objectLuminousThreshold ??
                  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.objectLuminousThreshold ??
                  0.08
                }
                defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.objectLuminousThreshold ?? 0.08}
                min={0.0}
                max={0.9}
                step={0.02}
                locked={locked || !stageAutoLuminous.objectLuminousEnabled}
                onChange={(v) => updateAutoLuminous('objectLuminousThreshold', v)}
              />
              <SliderRow
                label="ObjectLuminous Saturation"
                description="Preserves rich neon hue on glowing ObjectLuminous surfaces."
                value={
                  stageAutoLuminous.objectLuminousSaturation ??
                  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.objectLuminousSaturation ??
                  1.28
                }
                defaultValue={DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG.objectLuminousSaturation ?? 1.28}
                min={0.5}
                max={2.5}
                step={0.04}
                rose
                locked={locked || !stageAutoLuminous.objectLuminousEnabled}
                onChange={(v) => updateAutoLuminous('objectLuminousSaturation', v)}
              />
            </div>
          </div>
        </div>

        {/* PC MMD WorkingFloor Planar Reflection & Proxy Suppression (15 Properties) */}
        <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
          <div className="flex items-center justify-between gap-1">
            <span className="metallic-title-plate text-[10px] font-bold">
              <Sparkles className="w-3 h-3" /> PC MMD Stage Floor Reflection (15)
            </span>
            <button
              onClick={handleResetFloorReflection}
              className="min-h-[20px] px-1.5 rounded border border-white/35 bg-[#0d1016] neon-ui text-[9px] flex items-center gap-0.5 shrink-0"
              title="Reset all 15 stage floor reflection properties"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset Mirror
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => updateFloorReflection('enabled', !floorReflection.enabled)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                floorReflection.enabled
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Floor Reflection: {floorReflection.enabled ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateFloorReflection('autoMatchStageFloor', !floorReflection.autoMatchStageFloor)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                floorReflection.autoMatchStageFloor
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Auto Fit Floor: {floorReflection.autoMatchStageFloor ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateFloorReflection('halfRateMobile', !floorReflection.halfRateMobile)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                floorReflection.halfRateMobile
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Mobile 1/2 Rate: {floorReflection.halfRateMobile ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => updateFloorReflection('hideMirrorProxyQuads', !floorReflection.hideMirrorProxyQuads)}
              className={`min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold border ${
                floorReflection.hideMirrorProxyQuads
                  ? 'border-white bg-zinc-800/85 neon-cyan'
                  : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
              }`}
            >
              Hide Proxy Quads: {floorReflection.hideMirrorProxyQuads ? 'ON' : 'OFF'}
            </button>
          </div>

          <label className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-white/25 bg-[#0d1016] cursor-pointer">
            <span className="text-[10px] neon-ui font-semibold">Reflection Tint Color</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9.5px] neon-cyan font-mono">{floorReflection.tintColor}</span>
              <input
                type="color"
                value={floorReflection.tintColor}
                onChange={(e) => updateFloorReflection('tintColor', e.target.value)}
                className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer"
              />
            </div>
          </label>

          <div
            className={`flex flex-col gap-1.5 ${
              locked || !floorReflection.enabled ? 'pointer-events-none opacity-65' : ''
            }`}
          >
            <SliderRow
              label="Mirror Opacity"
              description="Transparency blend of real-time WorkingFloor reflection over stage floor textures."
              value={floorReflection.opacity}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.opacity}
              min={0.05}
              max={0.95}
              step={0.02}
              rose
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('opacity', v)}
            />
            <SliderRow
              label="Fresnel Angle Falloff"
              description="Boosts reflection strength at low grazing camera angles like polished stage marble."
              value={floorReflection.fresnelPower}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.fresnelPower}
              min={0}
              max={4.0}
              step={0.05}
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('fresnelPower', v)}
            />
            <SliderRow
              label="Distance / Height Fade"
              description="Keeps shoes crisp near the dancer while softly fading distant stage reflections."
              value={floorReflection.heightFade}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.heightFade}
              min={0.3}
              max={6.0}
              step={0.05}
              unit="x"
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('heightFade', v)}
            />
            <SliderRow
              label="WorkingFloor Soft Blur"
              description="4-tap satin floor blur softening sharp mirror pixels on glossy stages."
              value={floorReflection.blurRadius}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.blurRadius}
              min={0}
              max={2.5}
              step={0.05}
              unit="px"
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('blurRadius', v)}
            />
            <SliderRow
              label="Reflection Brightness"
              description="Adjusts reflected dancer & stage light luminance on the floor."
              value={floorReflection.brightness}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.brightness}
              min={0.3}
              max={2.0}
              step={0.05}
              unit="x"
              rose
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('brightness', v)}
            />
            <SliderRow
              label="Reflection Saturation"
              description="Controls color richness of reflected outfits and stage neon lights."
              value={floorReflection.saturation}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.saturation}
              min={0}
              max={2.0}
              step={0.05}
              unit="x"
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('saturation', v)}
            />
            <SliderRow
              label="Reflector Height Offset"
              description="Fine-tunes reflection plane height above custom stage floorboards (meters)."
              value={floorReflection.floorOffsetY}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.floorOffsetY}
              min={-0.25}
              max={0.25}
              step={0.002}
              unit="m"
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('floorOffsetY', v)}
            />
            <SliderRow
              label="Reflection Radius"
              description="Manual coverage radius (meters) when Auto Fit Floor is OFF."
              value={floorReflection.reflectionRadius}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.reflectionRadius}
              min={3.0}
              max={28.0}
              step={0.5}
              unit="m"
              locked={locked || !floorReflection.enabled || floorReflection.autoMatchStageFloor}
              onChange={(v) => updateFloorReflection('reflectionRadius', v)}
            />
            <SliderRow
              label="Radial Edge Feather"
              description="Feathers outer boundary smoothly so no hard square or circular border ever shows."
              value={floorReflection.edgeFeather}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.edgeFeather}
              min={0.02}
              max={0.85}
              step={0.02}
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('edgeFeather', v)}
            />
            <SliderRow
              label="Mobile RT Resolution"
              description="Scales off-screen mirror buffer resolution (0.45x keeps Helio G96 / mobile GPUs fast)."
              value={floorReflection.resolutionScale}
              defaultValue={DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG.resolutionScale}
              min={0.2}
              max={1.0}
              step={0.05}
              unit="x"
              locked={locked || !floorReflection.enabled}
              onChange={(v) => updateFloorReflection('resolutionScale', v)}
            />
          </div>
        </div>

        {/* Stage Props, Ceiling Screens & Billboards (15 Adjustable Properties) */}
        {importedStageName && (
          <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
            <div className="flex items-center justify-between gap-1">
              <span className="metallic-title-plate text-[10px] font-bold">
                <Layers className="w-3 h-3" /> Stage Props &amp; Ceiling Billboard (14)
              </span>
              <button
                onClick={handleResetPropTransform}
                className="min-h-[20px] px-1.5 rounded border border-white/35 bg-[#0d1016] neon-ui text-[9px] flex items-center gap-0.5 shrink-0"
                title="Reset all 14 billboard & stage prop transform controls"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset Props
              </button>
            </div>

            {importedStageProps.length > 0 ? (
              <>
                <div className="px-2 py-1 rounded bg-emerald-950/40 border border-emerald-400/30 text-[9px] text-emerald-200 leading-snug">
                  {activePropInfo?.autoRepairedCeiling
                    ? 'Auto Si=10 Applied: Companion .x prop was scaled 10x to restore PC MMD authored scale & ceiling height.'
                    : 'Author Placement Preserved: Props keep their exact original coordinates from stages.zip.'}
                </div>

                <div>
                  <label className="text-[9.5px] neon-ui/80 block mb-1">
                    Target Stage Prop ({importedStageProps.length} detected)
                  </label>
                  <select
                    value={activeStagePropId ?? importedStageProps[0]?.id ?? 'all'}
                    onChange={(e) => onSelectStageProp?.(e.target.value)}
                    className="w-full bg-[#090b0f] border border-white/35 rounded px-2 py-1 text-[10.5px] neon-cyan"
                  >
                    {importedStageProps.map((p) => (
                      <option key={p.id} value={p.id}>
                        {translateMMDName(p.name, 'stage')}
                        {p.autoRepairedCeiling ? ' [Si=10]' : ''} ({p.kind === 'companion' ? 'Part' : 'Billboard'})
                      </option>
                    ))}
                    {importedStageProps.length > 1 && (
                      <option value="all">All Discovered Props ({importedStageProps.length})</option>
                    )}
                  </select>
                  {activePropInfo && (
                    <div className="mt-1 flex items-center justify-between gap-1 text-[9px] text-white/65">
                      <span>
                        Y: {activePropInfo.originalMinY.toFixed(2)}–{activePropInfo.originalMaxY.toFixed(2)}m · Size:{' '}
                        {activePropInfo.originalMaxDim.toFixed(2)}m
                        {activePropInfo.sourceKind ? ` · .${activePropInfo.sourceKind}` : ''}
                      </span>
                      <button
                        onClick={() =>
                          onChange({
                            ...config,
                            stagePropTransform: {
                              ...stagePropTransform,
                              scale: stagePropTransform.scale >= 9.5 ? 1.0 : 10.0,
                              elevationY:
                                stagePropTransform.scale >= 9.5
                                  ? 0
                                  : Number(
                                      Math.max(
                                        -20,
                                        Math.min(50, activePropInfo.originalCenterY * 9.0)
                                      ).toFixed(1)
                                    ),
                            },
                          })
                        }
                        className="px-1.5 py-0.5 rounded border border-cyan-400/40 bg-cyan-950/40 text-cyan-200 font-semibold shrink-0"
                        title="Apply or reset PC MMD Si=10 scale & height offset"
                      >
                        {stagePropTransform.scale >= 9.5 ? 'Reset 1x' : 'Si=10 (x10)'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Prop #11: Billboard Mode + Prop #13: Double-Sided */}
                <div className="space-y-1">
                  <div className="text-[9.5px] neon-ui/80">Billboard Facing &amp; Sidedness</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['fixed', 'Fixed Angle'],
                        ['cylinder_yaw', 'Yaw Face Cam'],
                        ['spherical', '3D Face Cam'],
                      ] as [StagePropBillboardMode, string][]
                    ).map(([modeId, label]) => (
                      <button
                        key={modeId}
                        onClick={() => updatePropTransform('billboardMode', modeId)}
                        className={`min-h-[24px] px-1 rounded text-[9px] font-semibold border ${
                          stagePropTransform.billboardMode === modeId
                            ? 'border-white bg-zinc-800/85 neon-cyan'
                            : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => updatePropTransform('doubleSided', !stagePropTransform.doubleSided)}
                    className={`w-full min-h-[24px] px-2 rounded text-[9.5px] font-semibold border ${
                      stagePropTransform.doubleSided
                        ? 'border-white bg-zinc-800/85 neon-cyan'
                        : 'border-white/20 bg-[#0d1016] neon-ui opacity-65'
                    }`}
                  >
                    Double-Sided Billboard: {stagePropTransform.doubleSided ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Props #01-#10, #12, #14: 12 Precision Sliders */}
                <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                  <SliderRow
                    label="Ceiling Elevation (Y)"
                    description="Lifts or lowers the billboard/prop vertically toward ceiling height."
                    value={stagePropTransform.elevationY}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.elevationY}
                    min={-20}
                    max={50}
                    step={0.1}
                    unit="m"
                    rose
                    locked={locked}
                    onChange={(v) => updatePropTransform('elevationY', v)}
                  />
                  <SliderRow
                    label="Uniform Prop Scale"
                    description="Master size multiplier (use 3x–10x for giant overhead concert screens)."
                    value={stagePropTransform.scale}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.scale}
                    min={0.1}
                    max={30.0}
                    step={0.1}
                    unit="x"
                    rose
                    locked={locked}
                    onChange={(v) => updatePropTransform('scale', v)}
                  />
                  <SliderRow
                    label="Width Scale (X)"
                    description="Stretches or narrows billboard horizontal width independently."
                    value={stagePropTransform.scaleX}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.scaleX}
                    min={0.1}
                    max={30.0}
                    step={0.1}
                    unit="x"
                    locked={locked}
                    onChange={(v) => updatePropTransform('scaleX', v)}
                  />
                  <SliderRow
                    label="Height Scale (Y)"
                    description="Stretches or compacts billboard vertical height independently."
                    value={stagePropTransform.scaleY}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.scaleY}
                    min={0.1}
                    max={30.0}
                    step={0.1}
                    unit="x"
                    locked={locked}
                    onChange={(v) => updatePropTransform('scaleY', v)}
                  />
                  <SliderRow
                    label="Depth Scale (Z)"
                    description="Adjusts Z-depth thickness of 3D stage props or screens."
                    value={stagePropTransform.scaleZ}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.scaleZ}
                    min={0.1}
                    max={30.0}
                    step={0.1}
                    unit="x"
                    locked={locked}
                    onChange={(v) => updatePropTransform('scaleZ', v)}
                  />
                  <SliderRow
                    label="Lateral Offset (X)"
                    description="Shifts prop left (-) or right (+) across the stage."
                    value={stagePropTransform.offsetX}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.offsetX}
                    min={-50}
                    max={50}
                    step={0.1}
                    unit="m"
                    locked={locked}
                    onChange={(v) => updatePropTransform('offsetX', v)}
                  />
                  <SliderRow
                    label="Depth Offset (Z)"
                    description="Shifts prop toward camera (+) or deeper behind the stage (-)."
                    value={stagePropTransform.offsetZ}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.offsetZ}
                    min={-50}
                    max={50}
                    step={0.1}
                    unit="m"
                    locked={locked}
                    onChange={(v) => updatePropTransform('offsetZ', v)}
                  />
                  <SliderRow
                    label="Yaw Rotation (Y)"
                    description="Turns billboard horizontally left or right (degrees)."
                    value={stagePropTransform.rotationY}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.rotationY}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    locked={locked}
                    onChange={(v) => updatePropTransform('rotationY', v)}
                  />
                  <SliderRow
                    label="Pitch / Tilt (X)"
                    description="Tilts overhead ceiling screen downward toward dancers/camera."
                    value={stagePropTransform.rotationX}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.rotationX}
                    min={-90}
                    max={90}
                    step={1}
                    unit="°"
                    locked={locked}
                    onChange={(v) => updatePropTransform('rotationX', v)}
                  />
                  <SliderRow
                    label="Roll / Bank (Z)"
                    description="Tilts billboard side-to-side clockwise or counterclockwise."
                    value={stagePropTransform.rotationZ}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.rotationZ}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    locked={locked}
                    onChange={(v) => updatePropTransform('rotationZ', v)}
                  />
                  <SliderRow
                    label="Screen Glow / Emissive"
                    description="Boosts self-illuminated billboard brightness so graphics pop clearly."
                    value={stagePropTransform.emissiveBoost}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.emissiveBoost}
                    min={0}
                    max={5.0}
                    step={0.05}
                    unit="x"
                    rose
                    locked={locked}
                    onChange={(v) => updatePropTransform('emissiveBoost', v)}
                  />
                  <SliderRow
                    label="Billboard Opacity"
                    description="Adjusts transparency from subtle hologram (0.05) to solid display (1.0)."
                    value={stagePropTransform.opacity}
                    defaultValue={DEFAULT_STAGE_PROP_CONFIG.opacity}
                    min={0.05}
                    max={1.0}
                    step={0.02}
                    locked={locked}
                    onChange={(v) => updatePropTransform('opacity', v)}
                  />
                </div>
              </>
            ) : (
              <div className="px-2 py-1.5 rounded bg-[#0d1016] border border-white/15 text-[9.5px] neon-ui/70 leading-snug">
                No separate companion props or ceiling billboard sub-meshes were found in this stage file. If your stage uses a separate prop file (.x/.pmx), load all files in the ZIP or use Add mode above.
              </div>
            )}
          </div>
        )}

        {/* Imported Stage Morph Sliders (Material / Bone / Vertex / Group / UV) */}
        {importedStageName && importedStageMorphs.length > 0 && (
          <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
            <div className="flex items-center justify-between gap-1">
              <span className="metallic-title-plate text-[10px] font-bold">
                Stage Morphs ({importedStageMorphs.length})
              </span>
              <button
                onClick={onResetStageMorphs}
                className="min-h-[20px] px-1.5 rounded border border-white/35 bg-[#0d1016] neon-ui text-[9px] flex items-center gap-0.5 shrink-0"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset Morphs
              </button>
            </div>

            {importedStageMorphs.length > 6 && (
              <div className="relative">
                <Search className="w-3 h-3 neon-ui absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-75" />
                <input
                  type="text"
                  value={morphSearch}
                  onChange={(e) => setMorphSearch(e.target.value)}
                  placeholder="Filter stage morphs (AL, Light, Color, UV)..."
                  className="w-full pl-6 pr-2 py-1 rounded bg-[#090b0f] border border-white/30 text-[10px] neon-ui placeholder-zinc-400/70 focus:outline-none focus:border-white"
                />
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {filteredStageMorphs.map((m) => (
                <div key={m.name} className="space-y-0.5 bg-[#0d1016]/80 p-1.5 rounded border border-white/15">
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="font-semibold neon-cyan truncate">{m.name}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="text-[8.5px] px-1 rounded border border-white/25 neon-ui/80">
                        {m.typeLabel}
                      </span>
                      <span className="font-mono-tabular neon-pink w-9 text-right">
                        {Math.round(m.weight * 100)}%
                      </span>
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={Math.min(1, Math.max(0, m.weight))}
                    onChange={(e) => onStageMorphChange(m.name, parseFloat(e.target.value))}
                    className="w-full accent-cyan-400 h-1.5 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
          </>
        )}
      </div>
    );
  }
);
