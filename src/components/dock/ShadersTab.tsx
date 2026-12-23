import React, { useCallback, useRef, useState } from 'react';
import { Eye, Grid, Lock, RotateCcw, Sun, Unlock } from 'lucide-react';
import { MatCapStyle, ShaderId, ShaderParams, StageBackdrop } from '../../types';
import { DEFAULT_PER_SHADER_PARAMS, SHADER_PRESETS } from '../../mmd/ShaderLibrary';
import {
  WET_COAT_FACTORY_DEFAULTS,
  WET_COAT_USER_DEFAULTS,
} from '../../mmd/WetCoatShaderModule';
import {
  AdvancedRenderConfig,
  MaterialSlotOverride,
  MaterialSlotSummary,
} from '../../mmd/AdvancedRenderConfig';
import { SliderRow } from './SliderRow';
import { LightingRigPanel } from './render/LightingRigPanel';
import { MaterialSlotsPanel } from './render/MaterialSlotsPanel';

type ShaderSubTab = 'metal' | 'skin' | 'hair' | 'fabric' | 'toon' | 'wet' | 'look' | 'lights' | 'materials';

const SUB_TABS: { id: ShaderSubTab; label: string }[] = [
  { id: 'metal', label: 'Metallic' },
  { id: 'skin', label: 'Skin' },
  { id: 'hair', label: 'Hair' },
  { id: 'fabric', label: 'Fabric' },
  { id: 'toon', label: 'Toon & Outline' },
  { id: 'look', label: 'Look' },
  { id: 'lights', label: 'Lights' },
  { id: 'materials', label: 'Materials' },
];

const WET_COAT_SUB_TABS: { id: ShaderSubTab; label: string }[] = [
  { id: 'wet', label: 'Wet Coat' },
  { id: 'look', label: 'Look' },
  { id: 'lights', label: 'Lights' },
  { id: 'materials', label: 'Materials' },
];

const WET_KEY_TINTS = ['#fff5ea', '#ffffff', '#dbeafe', '#fce7f3', '#fef3c7'];

const MATCAP_STYLES: { id: MatCapStyle; label: string }[] = [
  { id: 'soft_studio', label: 'Studio' },
  { id: 'anime_pearl', label: 'Pearl' },
  { id: 'satin_silk', label: 'Satin' },
  { id: 'metallic_chrome', label: 'Chrome' },
  { id: 'model_sphere', label: 'Model SPH' },
];

const BACKDROP_OPTIONS: { id: StageBackdrop; label: string }[] = [
  { id: 'obsidian', label: 'Dark' },
  { id: 'studio_grid', label: 'Grid' },
  { id: 'midnight_cyclorama', label: 'Night' },
  { id: 'idol_concert', label: 'Concert' },
  { id: 'cyberpunk_arena', label: 'Cyber' },
  { id: 'sakura_shrine', label: 'Sakura' },
  { id: 'transparent_dark', label: 'Alpha' },
];

const KEY_TINTS = ['#fff8f2', '#ffffff', '#e0f2fe', '#fce7f3', '#fef3c7'];
const SKIN_TONE_SWATCHES = ['#ffefe8', '#ffe0d4', '#ffd3b8', '#f5c3a6', '#e8aa8e', '#c9886b'];
const SHADOW_COLOR_SWATCHES = ['#8a82a8', '#7c82ad', '#9e7d9b', '#73859c', '#9c837c', '#6e6a7c'];
const OUTLINE_COLOR_SWATCHES = ['#24192b', '#1b1b24', '#3a222d', '#1c2436', '#2e241d', '#0d0d12'];

export interface ShadersTabProps {
  shaderId: ShaderId;
  shaderParams: ShaderParams;
  backdrop: StageBackdrop;
  showGrid: boolean;
  showAxes: boolean;
  shadowsEnabled: boolean;
  fogEnabled: boolean;
  locked: boolean;
  onToggleLock: () => void;
  onSelectShader: (id: ShaderId) => void;
  onShaderChange: (id: ShaderId, params: ShaderParams) => void;
  onResetShader: (id: ShaderId) => void;
  onBackdropChange: (b: StageBackdrop) => void;
  onToggleGrid: () => void;
  onToggleAxes: () => void;
  onToggleShadows: () => void;
  onToggleFog: () => void;
  advancedRender: AdvancedRenderConfig;
  onAdvancedRenderChange: (next: AdvancedRenderConfig) => void;
  materialSlots: MaterialSlotSummary[];
  onMaterialSlotOverride: (materialIndex: number, patch: Partial<MaterialSlotOverride>) => void;
  onResetMaterialOverrides: () => void;
  onAutoDetectMaterialRoles: () => void;
}

export const ShadersTab: React.FC<ShadersTabProps> = React.memo((props) => {
  const {
    shaderId,
    shaderParams,
    backdrop,
    showGrid,
    showAxes,
    shadowsEnabled,
    fogEnabled,
    locked,
    onToggleLock,
    onSelectShader,
    onShaderChange,
    onResetShader,
    onBackdropChange,
    onToggleGrid,
    onToggleAxes,
    onToggleShadows,
    onToggleFog,
    advancedRender,
    onAdvancedRenderChange,
    materialSlots,
    onMaterialSlotOverride,
    onResetMaterialOverrides,
    onAutoDetectMaterialRoles,
  } = props;

  const [subTab, setSubTab] = useState<ShaderSubTab>('metal');
  const stateRef = useRef({ shaderId, shaderParams });
  stateRef.current = { shaderId, shaderParams };

  const updateField = useCallback(
    <K extends keyof ShaderParams>(key: K, val: ShaderParams[K]) => {
      const cur = stateRef.current;
      onShaderChange(cur.shaderId, { ...cur.shaderParams, [key]: val });
    },
    [onShaderChange]
  );

  const isWetCoat = shaderId === 'wet_clearcoat';
  const def = DEFAULT_PER_SHADER_PARAMS[shaderId] ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd;
  const visibleSubTabs = isWetCoat ? WET_COAT_SUB_TABS : SUB_TABS;
  const activeSubTab: ShaderSubTab = visibleSubTabs.some((t) => t.id === subTab)
    ? subTab
    : isWetCoat
      ? 'wet'
      : 'metal';

  // Metallic PBR callbacks (metals & accessories only — never skin/face)
  const onMetallic = useCallback((v: number) => updateField('metallic', v), [updateField]);
  const onMetalAnisotropy = useCallback((v: number) => updateField('metalAnisotropy', v), [updateField]);
  const onMetalChromeDepth = useCallback((v: number) => updateField('metalChromeDepth', v), [updateField]);
  const onGlossiness = useCallback((v: number) => updateField('glossiness', v), [updateField]);
  const onSpecularIntensity = useCallback((v: number) => updateField('specularIntensity', v), [updateField]);

  // Skin callbacks
  const onSkinSss = useCallback((v: number) => updateField('skinSss', v), [updateField]);
  const onSkinWet = useCallback((v: number) => updateField('skinWet', v), [updateField]);
  const onSkinClearcoat = useCallback((v: number) => updateField('skinClearcoat', v), [updateField]);
  const onSkinSpecular = useCallback((v: number) => updateField('skinSpecular', v), [updateField]);
  const onSkinRoughness = useCallback((v: number) => updateField('skinRoughness', v), [updateField]);
  const onSkinMicroNormal = useCallback((v: number) => updateField('skinMicroNormal', v), [updateField]);
  const onSkinTranslucency = useCallback((v: number) => updateField('skinTranslucency', v), [updateField]);
  const onSkinToneStrength = useCallback((v: number) => updateField('skinToneStrength', v), [updateField]);

  // Hair callbacks
  const onHairAnisotropy = useCallback((v: number) => updateField('hairAnisotropy', v), [updateField]);
  const onHairSpecular = useCallback((v: number) => updateField('hairSpecular', v), [updateField]);
  const onHairRoughness = useCallback((v: number) => updateField('hairRoughness', v), [updateField]);
  const onHairRim = useCallback((v: number) => updateField('hairRim', v), [updateField]);
  const onHairStrandDetail = useCallback((v: number) => updateField('hairStrandDetail', v), [updateField]);

  // Fabric callbacks
  const onFabricPbr = useCallback((v: number) => updateField('fabricPbr', v), [updateField]);
  const onFabricSheen = useCallback((v: number) => updateField('fabricSheen', v), [updateField]);
  const onFabricNormalDetail = useCallback((v: number) => updateField('fabricNormalDetail', v), [updateField]);
  const onFabricTranslucency = useCallback((v: number) => updateField('fabricTranslucency', v), [updateField]);
  const onFabricRoughness = useCallback((v: number) => updateField('fabricRoughness', v), [updateField]);

  // Cel / Toon / MatCap / Outline callbacks
  const onCelShading = useCallback((v: number) => updateField('celShading', v), [updateField]);
  const onCelBands = useCallback((v: number) => updateField('celBands', v), [updateField]);
  const onToonShadowStrength = useCallback((v: number) => updateField('toonShadowStrength', v), [updateField]);
  const onToonShadowSoftness = useCallback((v: number) => updateField('toonShadowSoftness', v), [updateField]);
  const onMatcapStrength = useCallback((v: number) => updateField('matcapStrength', v), [updateField]);
  const onOutlineWidth = useCallback((v: number) => updateField('outlineWidth', v), [updateField]);
  const onOutlineOpacity = useCallback((v: number) => updateField('outlineOpacity', v), [updateField]);
  const onOutlineSoftness = useCallback((v: number) => updateField('outlineSoftness', v), [updateField]);

  // Shared look & Wet Coat callbacks
  const onExposure = useCallback((v: number) => updateField('exposure', v), [updateField]);
  const onSaturation = useCallback((v: number) => updateField('saturation', v), [updateField]);
  const onContrast = useCallback((v: number) => updateField('contrast', v), [updateField]);
  const onAoStrength = useCallback((v: number) => updateField('aoStrength', v), [updateField]);
  const onClearcoat = useCallback((v: number) => updateField('clearcoat', v), [updateField]);
  const onRimIntensity = useCallback((v: number) => updateField('rimIntensity', v), [updateField]);
  const onLightAzimuth = useCallback((v: number) => updateField('lightAzimuth', v), [updateField]);
  const onLightElevation = useCallback((v: number) => updateField('lightElevation', v), [updateField]);

  const applyWetCoatPreset = useCallback(
    (preset: 'user' | 'factory') => {
      const src = preset === 'factory' ? WET_COAT_FACTORY_DEFAULTS : WET_COAT_USER_DEFAULTS;
      onShaderChange('wet_clearcoat', {
        ...stateRef.current.shaderParams,
        ...src,
        outlineEnabled: false,
      });
    },
    [onShaderChange]
  );

  const outlineOn = shaderParams.outlineEnabled !== false;

  return (
    <div className="space-y-2">
      {/* Shader Mode Switcher */}
      <div className="bg-[#090b0f]/80 p-1.5 rounded-lg border border-white/25 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          {SHADER_PRESETS.map((preset) => {
            const active = shaderId === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => {
                  onSelectShader(preset.id);
                  setSubTab(preset.id === 'wet_clearcoat' ? 'wet' : 'metal');
                }}
                className={`min-h-[30px] px-2 py-1 rounded border text-left transition-colors ${
                  active
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui hover:border-white/50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-bold truncate">
                  <span
                    className="w-2 h-2 rounded-full border border-white/60 shrink-0"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span className="truncate">{preset.name}</span>
                </div>
                <div className="text-[8.5px] text-zinc-400 truncate">{preset.badge}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-Tab Selector + Global Lock */}
      <div className="flex items-center gap-1.5 bg-[#090b0f]/80 p-1 rounded-lg border border-white/25">
        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll flex-1 min-w-0">
          {visibleSubTabs.map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                  active
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/55'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          onClick={onToggleLock}
          title="Lock sliders so phone scrolling doesn't nudge values"
          className={`shrink-0 whitespace-nowrap min-h-[24px] px-2 rounded text-[10px] font-semibold border flex items-center gap-1 transition-colors ${
            locked ? 'border-white/40 bg-[#0d1016] neon-ui' : 'border-white bg-zinc-800/90 neon-cyan'
          }`}
        >
          {locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
          <span>{locked ? 'Locked' : 'Unlocked'}</span>
        </button>
      </div>

      {/* Active Shader Header Banner */}
      {isWetCoat ? (
        <div className="px-2 py-1.5 rounded-lg border border-white/25 bg-[#090b0f]/80 space-y-1.5 text-[9.5px]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold neon-cyan flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-200 border border-white/60 shrink-0" />
                <span>Wet Coat Clearcoat</span>
              </div>
              <div className="text-zinc-400 truncate">
                Bhh PBR IBL · Glossy Clearcoat · Micro-Cavity AO · ACES 0.90
              </div>
            </div>
            <button
              onClick={() => onResetShader('wet_clearcoat')}
              className="min-h-[22px] px-2 rounded bg-[#0d1016] border border-white/40 hover:border-white text-[9.5px] font-medium neon-cyan shrink-0 whitespace-nowrap flex items-center gap-1"
              title="Reset Wet Coat shader settings to default"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => applyWetCoatPreset('user')}
              className="min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/35 hover:border-white text-[9.5px] font-semibold neon-cyan transition-colors"
            >
              User Tune
            </button>
            <button
              onClick={() => applyWetCoatPreset('factory')}
              className="min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/35 hover:border-white text-[9.5px] font-semibold neon-ui transition-colors"
            >
              Factory Clearcoat
            </button>
          </div>
        </div>
      ) : (
        <div className="px-2 py-1.5 rounded-lg border border-white/20 bg-[#090b0f]/80 flex items-center justify-between gap-2 text-[9.5px]">
          <div className="min-w-0">
            <div className="font-semibold neon-cyan flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-200 border border-white/60 shrink-0" />
              <span>Metallic PBR Studio</span>
            </div>
            <div className="text-zinc-400 truncate">
              Chrome metals &amp; accessories · Satin hair · 100% organic skin &amp; face
            </div>
          </div>
          <button
            onClick={() => onResetShader('unified_mmd')}
            className="min-h-[22px] px-2 rounded bg-[#0d1016] border border-white/40 hover:border-white text-[9.5px] font-medium neon-cyan shrink-0 whitespace-nowrap flex items-center gap-1"
            title="Reset Metallic PBR shader settings to default"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Reset
          </button>
        </div>
      )}

      {/* WET COAT CLEARCOAT (Bhh exact controls) */}
      {isWetCoat && activeSubTab === 'wet' && (
        <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
              Wet Coat Clearcoat Tuning
            </span>
            <div className="flex items-center gap-1">
              {WET_KEY_TINTS.map((hex) => (
                <button
                  key={hex}
                  onClick={() => updateField('keyLightTint', hex)}
                  className={`w-3.5 h-3.5 rounded-full border ${
                    (shaderParams.keyLightTint || def.keyLightTint).toLowerCase() === hex.toLowerCase()
                      ? 'border-white scale-110'
                      : 'border-white/35 opacity-75'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={`Key light tint ${hex}`}
                />
              ))}
            </div>
          </div>
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Clearcoat"
              description="Wet clearcoat specular & grazing Fresnel layer."
              value={shaderParams.clearcoat ?? def.clearcoat ?? 0}
              defaultValue={def.clearcoat ?? WET_COAT_USER_DEFAULTS.clearcoat}
              min={0}
              max={1.5}
              step={0.02}
              locked={locked}
              onChange={onClearcoat}
            />
            <SliderRow
              label="Glossiness"
              description="Surface glossiness controlling PBR roughness."
              value={shaderParams.glossiness ?? def.glossiness}
              defaultValue={def.glossiness}
              min={0.02}
              max={0.98}
              step={0.02}
              locked={locked}
              onChange={onGlossiness}
            />
            <SliderRow
              label="Specular Intensity"
              description="Direct highlight multiplier on the wet coat lobe."
              value={shaderParams.specularIntensity ?? def.specularIntensity}
              defaultValue={def.specularIntensity}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={onSpecularIntensity}
            />
            <SliderRow
              label="Rim Intensity"
              description="Subtle silhouette rim kicker separating edges."
              value={shaderParams.rimIntensity ?? def.rimIntensity}
              defaultValue={def.rimIntensity}
              min={0}
              max={1.5}
              step={0.02}
              locked={locked}
              onChange={onRimIntensity}
            />
            <SliderRow
              label="Cavity AO"
              description="Micro-cavity ambient occlusion in folds & undersides."
              value={shaderParams.aoStrength ?? def.aoStrength}
              defaultValue={def.aoStrength}
              min={0}
              max={1.5}
              step={0.02}
              locked={locked}
              onChange={onAoStrength}
            />
            <SliderRow
              label="Exposure"
              description="Pre-grade linear exposure gain."
              value={shaderParams.exposure ?? def.exposure}
              defaultValue={def.exposure}
              min={0.45}
              max={1.85}
              step={0.02}
              locked={locked}
              onChange={onExposure}
            />
            <SliderRow
              label="Saturation"
              description="Color richness grade around luminance."
              value={shaderParams.saturation ?? def.saturation}
              defaultValue={def.saturation}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={onSaturation}
            />
            <SliderRow
              label="Contrast"
              description="Shadow-preserving contrast pivot at 0.18 mid-gray."
              value={shaderParams.contrast ?? def.contrast}
              defaultValue={def.contrast}
              min={0.5}
              max={2.0}
              step={0.02}
              locked={locked}
              onChange={onContrast}
            />
            <SliderRow
              label="Light Azimuth"
              description="Horizontal direction of the specular/rim key vector."
              value={shaderParams.lightAzimuth ?? def.lightAzimuth}
              defaultValue={def.lightAzimuth}
              min={-180}
              max={180}
              step={1}
              unit="°"
              locked={locked}
              onChange={onLightAzimuth}
            />
            <SliderRow
              label="Light Elevation"
              description="Vertical angle of the specular/rim key vector."
              value={shaderParams.lightElevation ?? def.lightElevation}
              defaultValue={def.lightElevation}
              min={10}
              max={85}
              step={1}
              unit="°"
              locked={locked}
              onChange={onLightElevation}
            />
          </div>
        </div>
      )}

      {/* METALLIC PBR (metals & accessories only — never skin/face) */}
      {!isWetCoat && activeSubTab === 'metal' && (
        <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
              Smart Metallic PBR
            </span>
            <span className="text-[9px] text-zinc-400">
              Skin &amp; face stay 0% metal
            </span>
          </div>
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Metallic Strength"
              description="Conductor chrome intensity on armor, buckles, jewelry & accessories."
              value={shaderParams.metallic ?? def.metallic}
              defaultValue={def.metallic}
              min={0}
              max={1.35}
              step={0.02}
              locked={locked}
              onChange={onMetallic}
            />
            <SliderRow
              label="Brushed Anisotropy"
              description="Elongated machined steel/gold highlight streak along curved surfaces."
              value={shaderParams.metalAnisotropy ?? def.metalAnisotropy}
              defaultValue={def.metalAnisotropy}
              min={0}
              max={1.25}
              step={0.02}
              locked={locked}
              onChange={onMetalAnisotropy}
            />
            <SliderRow
              label="Chrome Depth"
              description="Studio reflection contrast & softbox crispness (0 = satin, 1.5 = mirror)."
              value={shaderParams.metalChromeDepth ?? def.metalChromeDepth}
              defaultValue={def.metalChromeDepth}
              min={0}
              max={1.5}
              step={0.02}
              locked={locked}
              onChange={onMetalChromeDepth}
            />
            <SliderRow
              label="Global Glossiness"
              description="Live roughness balance across metal, satin hair & cloth (skin stays soft)."
              value={shaderParams.glossiness ?? def.glossiness}
              defaultValue={def.glossiness}
              min={0}
              max={1.0}
              step={0.02}
              locked={locked}
              onChange={onGlossiness}
            />
            <SliderRow
              label="Specular Intensity"
              description="Master highlight & reflection gain across every live material lobe."
              value={shaderParams.specularIntensity ?? def.specularIntensity}
              defaultValue={def.specularIntensity}
              min={0}
              max={2.0}
              step={0.04}
              locked={locked}
              onChange={onSpecularIntensity}
            />
          </div>
        </div>
      )}

      {/* SKIN (8 controls) */}
      {!isWetCoat && activeSubTab === 'skin' && (
        <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
            Skin Shader
          </span>
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Subsurface Scattering (SSS)"
              description="Warm dermal scattering across cheeks, ears & shadow edges."
              value={shaderParams.skinSss ?? def.skinSss}
              defaultValue={def.skinSss}
              min={0}
              max={1.8}
              step={0.04}
              rose
              locked={locked}
              onChange={onSkinSss}
            />
            <SliderRow
              label="Wet Skin / Sweat"
              description="Damp sheen & subtle micro-droplet highlights (0 = dry, fast)."
              value={shaderParams.skinWet ?? def.skinWet}
              defaultValue={def.skinWet}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onSkinWet}
            />
            <SliderRow
              label="Clearcoat"
              description="Glossy clearcoat layer on top of skin (0 = off)."
              value={shaderParams.skinClearcoat ?? def.skinClearcoat}
              defaultValue={def.skinClearcoat}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onSkinClearcoat}
            />
            <SliderRow
              label="Skin Specular"
              description="Controls soft natural shine on shoulders, thighs & face."
              value={shaderParams.skinSpecular ?? def.skinSpecular}
              defaultValue={def.skinSpecular}
              min={0}
              max={1.8}
              step={0.04}
              locked={locked}
              onChange={onSkinSpecular}
            />
            <SliderRow
              label="Skin Roughness"
              description="Lower = smoother glossy skin, higher = soft matte porcelain."
              value={shaderParams.skinRoughness ?? def.skinRoughness}
              defaultValue={def.skinRoughness}
              min={0.12}
              max={0.92}
              step={0.02}
              locked={locked}
              onChange={onSkinRoughness}
            />
            <SliderRow
              label="Micro Normal Detail"
              description="Subtle skin pore micro-surface bump."
              value={shaderParams.skinMicroNormal ?? def.skinMicroNormal}
              defaultValue={def.skinMicroNormal}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onSkinMicroNormal}
            />
            <SliderRow
              label="Skin Translucency"
              description="Soft backlit warm glow along thin skin edges."
              value={shaderParams.skinTranslucency ?? def.skinTranslucency}
              defaultValue={def.skinTranslucency}
              min={0}
              max={1.5}
              step={0.04}
              rose
              locked={locked}
              onChange={onSkinTranslucency}
            />
            <div className="pt-1 border-t border-white/15 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] neon-ui font-semibold">Skin Tone / Albedo Control</span>
                <div className="flex items-center gap-1">
                  {SKIN_TONE_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => updateField('skinToneTint', hex)}
                      className={`w-3.5 h-3.5 rounded-full border ${
                        (shaderParams.skinToneTint || def.skinToneTint).toLowerCase() === hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={shaderParams.skinToneTint || def.skinToneTint}
                    onChange={(e) => updateField('skinToneTint', e.target.value)}
                    className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
              <SliderRow
                label="Skin Tone Blend"
                description="0 = original model texture, higher blends selected tone tint."
                value={shaderParams.skinToneStrength ?? def.skinToneStrength}
                defaultValue={def.skinToneStrength}
                min={0}
                max={1.0}
                step={0.02}
                rose
                locked={locked}
                onChange={onSkinToneStrength}
              />
            </div>
          </div>
        </div>
      )}

      {/* HAIR (5 controls) */}
      {!isWetCoat && activeSubTab === 'hair' && (
        <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
            Hair Shader
          </span>
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Anisotropic Hair"
              description="Dual-lobe silky ribbon highlight band across hair strands."
              value={shaderParams.hairAnisotropy ?? def.hairAnisotropy}
              defaultValue={def.hairAnisotropy}
              min={0}
              max={1.6}
              step={0.04}
              locked={locked}
              onChange={onHairAnisotropy}
            />
            <SliderRow
              label="Hair Specular"
              description="Overall brightness of the hair highlight bands."
              value={shaderParams.hairSpecular ?? def.hairSpecular}
              defaultValue={def.hairSpecular}
              min={0}
              max={1.8}
              step={0.04}
              locked={locked}
              onChange={onHairSpecular}
            />
            <SliderRow
              label="Hair Roughness"
              description="Lower = crisp glossy anime ring, higher = soft satin hair."
              value={shaderParams.hairRoughness ?? def.hairRoughness}
              defaultValue={def.hairRoughness}
              min={0.08}
              max={0.75}
              step={0.02}
              locked={locked}
              onChange={onHairRoughness}
            />
            <SliderRow
              label="Hair Rim Lighting"
              description="Optional edge rim light on hair only (default 0 = off)."
              value={shaderParams.hairRim ?? def.hairRim}
              defaultValue={def.hairRim}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onHairRim}
            />
            <SliderRow
              label="Hair Strand Detail"
              description="Fine anisotropic strand breakup along hair normal direction."
              value={shaderParams.hairStrandDetail ?? def.hairStrandDetail}
              defaultValue={def.hairStrandDetail}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onHairStrandDetail}
            />
          </div>
        </div>
      )}

      {/* FABRIC / CLOTH (5 controls) */}
      {!isWetCoat && activeSubTab === 'fabric' && (
        <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
            Fabric / Cloth Shader
          </span>
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Fabric PBR"
              description="Physical GGX reflection & studio environment response on clothes."
              value={shaderParams.fabricPbr ?? def.fabricPbr}
              defaultValue={def.fabricPbr}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onFabricPbr}
            />
            <SliderRow
              label="Fabric Sheen"
              description="Soft albedo-tinted velvety sheen on cloth folds (no white halo)."
              value={shaderParams.fabricSheen ?? def.fabricSheen}
              defaultValue={def.fabricSheen}
              min={0}
              max={1.2}
              step={0.04}
              locked={locked}
              onChange={onFabricSheen}
            />
            <SliderRow
              label="Cloth Normal Detail"
              description="Fine woven cloth micro-normal texture across outfits."
              value={shaderParams.fabricNormalDetail ?? def.fabricNormalDetail}
              defaultValue={def.fabricNormalDetail}
              min={0}
              max={1.5}
              step={0.04}
              locked={locked}
              onChange={onFabricNormalDetail}
            />
            <SliderRow
              label="Fabric Translucency"
              description="Backlit glow through thin skirts, ribbons & sleeves."
              value={shaderParams.fabricTranslucency ?? def.fabricTranslucency}
              defaultValue={def.fabricTranslucency}
              min={0}
              max={1.2}
              step={0.04}
              locked={locked}
              onChange={onFabricTranslucency}
            />
            <SliderRow
              label="Fabric Roughness"
              description="Lower = silk/vinyl sheen, higher = soft cotton/wool matte."
              value={shaderParams.fabricRoughness ?? def.fabricRoughness}
              defaultValue={def.fabricRoughness}
              min={0.14}
              max={0.95}
              step={0.02}
              locked={locked}
              onChange={onFabricRoughness}
            />
          </div>
        </div>
      )}

      {/* CEL SHADING, TOON SHADOW, MATCAP & SMOOTH OUTLINE */}
      {!isWetCoat && activeSubTab === 'toon' && (
        <div className="space-y-2">
          <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
            <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
              Cel Shading &amp; Toon Shadow
            </span>
            <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Cel Shading"
                description="0 = smooth PBR lighting, 1 = stylized anime cel shading."
                value={shaderParams.celShading ?? def.celShading}
                defaultValue={def.celShading}
                min={0}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={onCelShading}
              />
              <SliderRow
                label="Cel Bands"
                description="Number of shading steps across curved surfaces."
                value={shaderParams.celBands ?? def.celBands}
                defaultValue={def.celBands}
                min={2}
                max={6}
                step={1}
                locked={locked}
                onChange={onCelBands}
              />
              <SliderRow
                label="Toon Shadow Strength"
                description="Depth & tint saturation of toon shadow regions."
                value={shaderParams.toonShadowStrength ?? def.toonShadowStrength}
                defaultValue={def.toonShadowStrength}
                min={0}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={onToonShadowStrength}
              />
              <SliderRow
                label="Toon Shadow Softness"
                description="Crisp anime step on left vs smooth gradient edge on right."
                value={shaderParams.toonShadowSoftness ?? def.toonShadowSoftness}
                defaultValue={def.toonShadowSoftness}
                min={0.02}
                max={0.45}
                step={0.01}
                locked={locked}
                onChange={onToonShadowSoftness}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] neon-ui font-semibold">Toon Shadow Color</span>
                <div className="flex items-center gap-1">
                  {SHADOW_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => updateField('toonShadowColor', hex)}
                      className={`w-3.5 h-3.5 rounded-full border ${
                        (shaderParams.toonShadowColor || def.toonShadowColor).toLowerCase() === hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={shaderParams.toonShadowColor || def.toonShadowColor}
                    onChange={(e) => updateField('toonShadowColor', e.target.value)}
                    className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* MatCap */}
          <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
            <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
              MatCap
            </span>
            <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
              {MATCAP_STYLES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateField('matcapStyle', m.id)}
                  className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                    (shaderParams.matcapStyle || def.matcapStyle) === m.id
                      ? 'border-white bg-zinc-800/90 neon-cyan'
                      : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/55'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className={locked ? 'pointer-events-none opacity-75' : ''}>
              <SliderRow
                label="MatCap Blend"
                description="0 = off. Blend studio/pearl/satin/chrome or model SPH MatCap."
                value={shaderParams.matcapStrength ?? def.matcapStrength}
                defaultValue={def.matcapStrength}
                min={0}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={onMatcapStrength}
              />
            </div>
          </div>

          {/* Smooth Inverted-Hull Outline Shader */}
          <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
            <div className="flex items-center justify-between gap-2">
              <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
                Outline Shader (Smooth)
              </span>
              <button
                onClick={() => updateField('outlineEnabled', !outlineOn)}
                className={`min-h-[22px] px-2.5 rounded text-[10px] font-semibold border transition-colors ${
                  outlineOn
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui opacity-75'
                }`}
              >
                {outlineOn ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className={`flex flex-col gap-1.5 ${locked || !outlineOn ? 'pointer-events-none opacity-60' : ''}`}>
              <SliderRow
                label="Outline Width"
                description="Smooth back-face hull line thickness (never pixelated)."
                value={shaderParams.outlineWidth ?? def.outlineWidth}
                defaultValue={def.outlineWidth}
                min={0.1}
                max={2.5}
                step={0.05}
                locked={locked}
                onChange={onOutlineWidth}
              />
              <SliderRow
                label="Outline Opacity"
                description="Transparency of the contour line ink."
                value={shaderParams.outlineOpacity ?? def.outlineOpacity}
                defaultValue={def.outlineOpacity}
                min={0.1}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={onOutlineOpacity}
              />
              <SliderRow
                label="Outline Softness"
                description="Anti-aliased grazing fade for clean curves at all angles."
                value={shaderParams.outlineSoftness ?? def.outlineSoftness}
                defaultValue={def.outlineSoftness}
                min={0.0}
                max={1.0}
                step={0.03}
                locked={locked}
                onChange={onOutlineSoftness}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] neon-ui font-semibold">Outline Color</span>
                <div className="flex items-center gap-1">
                  {OUTLINE_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      onClick={() => updateField('outlineColor', hex)}
                      className={`w-3.5 h-3.5 rounded-full border ${
                        (shaderParams.outlineColor || def.outlineColor).toLowerCase() === hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={shaderParams.outlineColor || def.outlineColor}
                    onChange={(e) => updateField('outlineColor', e.target.value)}
                    className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LOOK (Backdrop + Global Grade) */}
      {activeSubTab === 'look' && (
        <div className="space-y-2">
          <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
            <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
              Backdrop &amp; Environment
            </span>
            <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
              {BACKDROP_OPTIONS.map((b) => (
                <button
                  key={b.id}
                  onClick={() => onBackdropChange(b.id)}
                  className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[10px] font-semibold border transition-colors ${
                    backdrop === b.id
                      ? 'border-white bg-zinc-800/90 neon-cyan'
                      : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/55'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
              <button
                onClick={onToggleGrid}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 ${
                  showGrid ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                <Grid className="w-2.5 h-2.5" /> Grid
              </button>
              <button
                onClick={onToggleAxes}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border ${
                  showAxes ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                XYZ Axis
              </button>
              <button
                onClick={onToggleShadows}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 ${
                  shadowsEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                <Sun className="w-2.5 h-2.5" /> Shadow
              </button>
              <button
                onClick={onToggleFog}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border flex items-center gap-1 ${
                  fogEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                <Eye className="w-2.5 h-2.5" /> Fog
              </button>
            </div>
          </div>

          <div className={`bg-[#090b0f]/80 p-2 rounded-lg border ${locked ? 'border-white/25' : 'border-white/55'} space-y-2`}>
            <div className="flex items-center justify-between gap-2">
              <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider">
                Global Grade &amp; Key Tint
              </span>
              <div className="flex items-center gap-1">
                {KEY_TINTS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateField('keyLightTint', hex)}
                    className={`w-3.5 h-3.5 rounded-full border ${
                      (shaderParams.keyLightTint || def.keyLightTint).toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/35 opacity-75'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
            <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow label="Exposure" description="Overall model brightness before tone mapping." value={shaderParams.exposure ?? def.exposure} defaultValue={def.exposure} min={0.5} max={1.55} step={0.02} locked={locked} onChange={onExposure} />
              <SliderRow label="Saturation" description="Muted on left vs rich vivid colors on right." value={shaderParams.saturation ?? def.saturation} defaultValue={def.saturation} min={0.5} max={2.0} step={0.04} locked={locked} onChange={onSaturation} />
              <SliderRow label="Contrast" description="Soft haze on left vs punchy contrast on right." value={shaderParams.contrast ?? def.contrast} defaultValue={def.contrast} min={0.8} max={1.6} step={0.02} locked={locked} onChange={onContrast} />
              <SliderRow label="Cavity AO" description="Subtle crease & fold occlusion depth." value={shaderParams.aoStrength ?? def.aoStrength} defaultValue={def.aoStrength} min={0} max={1.5} step={0.04} locked={locked} onChange={onAoStrength} />
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'lights' && (
        <LightingRigPanel
          config={advancedRender.lighting}
          locked={locked}
          onChange={(lighting) => onAdvancedRenderChange({ ...advancedRender, lighting })}
        />
      )}

      {activeSubTab === 'materials' && (
        <MaterialSlotsPanel
          slots={materialSlots}
          locked={locked}
          onOverrideChange={onMaterialSlotOverride}
          onResetAll={onResetMaterialOverrides}
          onAutoDetect={onAutoDetectMaterialRoles}
        />
      )}
    </div>
  );
});
