import React from 'react';
import { Droplets, RotateCcw } from 'lucide-react';
import {
  WET_COAT_PRESETS,
  WetnessMaskMode,
  WetPresetId,
  WetSkinClearcoatConfig,
} from '../../../mmd/AdvancedRenderConfig';
import { SliderRow } from '../SliderRow';

export interface WetCoatPanelProps {
  config: WetSkinClearcoatConfig;
  locked: boolean;
  isHydroSweatActive?: boolean;
  onChange: (next: WetSkinClearcoatConfig) => void;
}

const WET_PRESETS: { id: WetPresetId; label: string }[] = [
  { id: 'dewy_fresh', label: 'Dewy Fresh' },
  { id: 'rain_mist', label: 'Rain Mist' },
  { id: 'studio_sweat', label: 'Studio Sweat' },
  { id: 'glass_glow', label: 'Glass Glow' },
];

const MASK_MODES: { id: WetnessMaskMode; label: string }[] = [
  { id: 'full_body', label: 'Full Body' },
  { id: 'upper_glow', label: 'Upper Glow' },
  { id: 'sweat_streaks', label: 'Sweat Streaks' },
  { id: 'collar_shoulders', label: 'Collar & Shoulders' },
];

export const WetCoatPanel: React.FC<WetCoatPanelProps> = React.memo(
  ({ config, locked, isHydroSweatActive = false, onChange }) => {
    const def = WET_COAT_PRESETS[config.presetId] ?? WET_COAT_PRESETS.dewy_fresh;

    return (
      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
        <div className="flex items-center justify-between gap-1.5">
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Droplets className="w-3 h-3" /> Wet Skin &amp; Clearcoat Layer
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onChange({ ...WET_COAT_PRESETS.dewy_fresh, enabled: config.enabled })}
              title="Reset Wet Clearcoat defaults"
              className="min-h-[22px] px-1.5 rounded border border-white/30 bg-[#0d1016] neon-ui text-[9px] font-semibold flex items-center gap-0.5"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset
            </button>
            <button
              onClick={() => onChange({ ...config, enabled: !config.enabled })}
              className={`min-h-[22px] px-2.5 rounded text-[9.5px] font-bold border ${
                config.enabled
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              {config.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <p className="text-[9px] neon-ui opacity-75 leading-snug">
          Transparent dielectric moisture film with Fresnel reflection and controlled highlights — preserves original skin hue and saturation without looking plastic.
        </p>

        {isHydroSweatActive && (
          <div className="px-2 py-1 rounded border border-cyan-400/35 bg-cyan-950/35 text-[8.5px] neon-cyan leading-snug">
            Hydro Sweat (IOR 1.333) is already active in Look. Enabling Wet Coat adds a second moisture film layer on top.
          </div>
        )}

        {/* Presets */}
        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
          {WET_PRESETS.map((p) => {
            const active = config.presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onChange({ ...WET_COAT_PRESETS[p.id], enabled: true })}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                  active
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/55'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {config.enabled && (
          <div className="space-y-2 pt-1 border-t border-white/15">
            <div>
              <div className="text-[9.5px] neon-ui opacity-85 mb-1">Wetness Mask Pattern</div>
              <div className="grid grid-cols-2 gap-1">
                {MASK_MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onChange({ ...config, wetnessMaskMode: m.id })}
                    className={`min-h-[22px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                      config.wetnessMaskMode === m.id
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/55'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Clearcoat Intensity"
                description="Thickness & clarity of the transparent wet coat film."
                value={config.clearcoatStrength}
                defaultValue={def.clearcoatStrength}
                min={0}
                max={2.0}
                step={0.04}
                locked={locked}
                onChange={(v) => onChange({ ...config, clearcoatStrength: v })}
              />
              <SliderRow
                label="Clearcoat Roughness"
                description="Mirror-like water sheen (low) vs misted damp satin (high)."
                value={config.clearcoatRoughness}
                defaultValue={def.clearcoatRoughness}
                min={0.02}
                max={0.65}
                step={0.01}
                locked={locked}
                onChange={(v) => onChange({ ...config, clearcoatRoughness: v })}
              />
              <SliderRow
                label="Wet Specular Intensity"
                description="Brightness of specular highlights over wet skin curves."
                value={config.specularIntensity}
                defaultValue={def.specularIntensity}
                min={0}
                max={2.5}
                step={0.05}
                locked={locked}
                onChange={(v) => onChange({ ...config, specularIntensity: v })}
              />
              <SliderRow
                label="Fresnel Film Reflections"
                description="Grazing-angle transparent reflection along shoulders and contours."
                value={config.fresnelReflections}
                defaultValue={def.fresnelReflections}
                min={0}
                max={2.0}
                step={0.04}
                locked={locked}
                onChange={(v) => onChange({ ...config, fresnelReflections: v })}
              />
              <SliderRow
                label="Wetness Mask Threshold"
                description="Shrinks wet patches to peak highlights when raised."
                value={config.wetMaskThreshold}
                defaultValue={def.wetMaskThreshold}
                min={0}
                max={0.9}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, wetMaskThreshold: v })}
              />
              <SliderRow
                label="Mask Edge Contrast"
                description="Smooth mist fade (low) vs distinct bead/streak edges (high)."
                value={config.wetMaskContrast}
                defaultValue={def.wetMaskContrast}
                min={0.1}
                max={1.5}
                step={0.03}
                locked={locked}
                onChange={(v) => onChange({ ...config, wetMaskContrast: v })}
              />
              <SliderRow
                label="Droplet Micro-Relief"
                description="Procedural fine bead perturbation catching specular glints."
                value={config.dropletMicroRelief}
                defaultValue={def.dropletMicroRelief}
                min={0}
                max={1.5}
                step={0.03}
                rose
                locked={locked}
                onChange={(v) => onChange({ ...config, dropletMicroRelief: v })}
              />
              <SliderRow
                label="Rain Slide Speed"
                description="Animates vertical gravity flow of droplets across skin & outfits."
                value={config.rainSlideSpeed}
                defaultValue={def.rainSlideSpeed}
                min={0}
                max={1.5}
                step={0.03}
                locked={locked}
                onChange={(v) => onChange({ ...config, rainSlideSpeed: v })}
              />
              <SliderRow
                label="Wet Gloss Boost"
                description="Amplifies luminous liquid specular sheen & studio reflection crispness."
                value={config.wetGlowBoost}
                defaultValue={def.wetGlowBoost}
                min={0.2}
                max={2.5}
                step={0.04}
                rose
                locked={locked}
                onChange={(v) => onChange({ ...config, wetGlowBoost: v })}
              />
              <label className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-white/25 bg-[#0d1016] cursor-pointer">
                <span className="text-[10px] neon-ui font-semibold">Wet Sheen Tint Color</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9.5px] neon-cyan font-mono">{config.wetTintColor}</span>
                  <input
                    type="color"
                    value={config.wetTintColor}
                    onChange={(e) => onChange({ ...config, wetTintColor: e.target.value })}
                    className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </div>
              </label>
              <SliderRow
                label="Wet Sheen Tint Mix"
                description="Blends crisp ice-blue / custom color reflection into wet clearcoat glints."
                value={config.wetTintMix}
                defaultValue={def.wetTintMix}
                min={0}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, wetTintMix: v })}
              />
              <SliderRow
                label="Skin Color Saturation Preserve"
                description="Protects original anime skin warmth from greying under reflections."
                value={config.saturationPreserve}
                defaultValue={def.saturationPreserve}
                min={0.4}
                max={1.2}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, saturationPreserve: v })}
              />
              <SliderRow
                label="Wet Albedo Darken Limit"
                description="Maximum subtle moisture darkening under wet areas (0 = none)."
                value={config.albedoDarkenLimit}
                defaultValue={def.albedoDarkenLimit}
                min={0}
                max={0.4}
                step={0.01}
                locked={locked}
                onChange={(v) => onChange({ ...config, albedoDarkenLimit: v })}
              />
              <SliderRow
                label="Clothing Wet Bleed"
                description="Extends subtle damp sheen onto outfits and fabric."
                value={config.wetClothingBleed}
                defaultValue={def.wetClothingBleed}
                min={0}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, wetClothingBleed: v })}
              />
            </div>
          </div>
        )}
      </div>
    );
  }
);
