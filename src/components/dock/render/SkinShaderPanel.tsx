import React from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import {
  AdvancedSkinShaderConfig,
  SKIN_SHADER_PRESETS,
  SkinPresetId,
} from '../../../mmd/AdvancedRenderConfig';
import { SliderRow } from '../SliderRow';

export interface SkinShaderPanelProps {
  config: AdvancedSkinShaderConfig;
  locked: boolean;
  onChange: (next: AdvancedSkinShaderConfig) => void;
}

const PRESET_LIST: { id: SkinPresetId; label: string }[] = [
  { id: 'porcelain_anime', label: 'Porcelain' },
  { id: 'soft_peach', label: 'Peach' },
  { id: 'sunlit_studio', label: 'Sunlit' },
  { id: 'velvet_sss', label: 'Velvet SSS' },
];

export const SkinShaderPanel: React.FC<SkinShaderPanelProps> = React.memo(
  ({ config, locked, onChange }) => {
    const def = SKIN_SHADER_PRESETS[config.presetId] ?? SKIN_SHADER_PRESETS.porcelain_anime;

    return (
      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
        <div className="flex items-center justify-between gap-1.5">
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Advanced Skin &amp; SSS
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onChange({ ...SKIN_SHADER_PRESETS.porcelain_anime, enabled: config.enabled })}
              title="Reset Skin Shader defaults"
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
          Preserves original PMX skin textures &amp; face colors while adding subsurface scattering, GGX microfacet BRDF, soft wrap light, and pore microdetail.
        </p>

        {/* Skin Presets */}
        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
          {PRESET_LIST.map((p) => {
            const active = config.presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onChange({ ...SKIN_SHADER_PRESETS[p.id], enabled: true })}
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
          <div className="space-y-1.5 pt-1 border-t border-white/15">
            <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded border border-white/20 bg-[#0d1016]">
              <span className="text-[9.5px] neon-ui">
                Subsurface Scatter Tint <span className="opacity-65">(warm hemoglobin glow)</span>
              </span>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <span className="text-[9px] font-mono neon-cyan uppercase">{config.sssTint}</span>
                <input
                  type="color"
                  value={config.sssTint}
                  disabled={locked}
                  onChange={(e) => onChange({ ...config, sssTint: e.target.value })}
                  className="w-6 h-5 rounded border border-white/35 bg-transparent cursor-pointer"
                />
              </label>
            </div>

            <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="SSS Strength"
                description="Subsurface warm light transmission around terminator curves."
                value={config.sssStrength}
                defaultValue={def.sssStrength}
                min={0}
                max={2.0}
                step={0.04}
                rose
                locked={locked}
                onChange={(v) => onChange({ ...config, sssStrength: v })}
              />
              <SliderRow
                label="SSS Scatter Radius"
                description="Controls how far warm scattering spreads into shadow edges."
                value={config.sssRadius}
                defaultValue={def.sssRadius}
                min={0.05}
                max={1.5}
                step={0.03}
                locked={locked}
                onChange={(v) => onChange({ ...config, sssRadius: v })}
              />
              <SliderRow
                label="Soft Skin Lighting Wrap"
                description="Wraps diffuse light gently around shoulders, cheeks, and limbs."
                value={config.softLightingWrap}
                defaultValue={def.softLightingWrap}
                min={0}
                max={1.5}
                step={0.03}
                locked={locked}
                onChange={(v) => onChange({ ...config, softLightingWrap: v })}
              />
              <SliderRow
                label="Skin Roughness"
                description="Satin porcelain look (low) vs velvety matte skin (high)."
                value={config.skinRoughness}
                defaultValue={def.skinRoughness}
                min={0.08}
                max={0.95}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, skinRoughness: v })}
              />
              <SliderRow
                label="Natural Specular Response"
                description="Balances dielectric skin sheen without looking oily."
                value={config.specularResponse}
                defaultValue={def.specularResponse}
                min={0}
                max={2.0}
                step={0.04}
                locked={locked}
                onChange={(v) => onChange({ ...config, specularResponse: v })}
              />
              <SliderRow
                label="Microfacet BRDF Boost"
                description="Dual-lobe GGX specular clarity across curved anatomy."
                value={config.microfacetBrdfBoost}
                defaultValue={def.microfacetBrdfBoost}
                min={0}
                max={2.0}
                step={0.04}
                locked={locked}
                onChange={(v) => onChange({ ...config, microfacetBrdfBoost: v })}
              />
              <SliderRow
                label="Fresnel Grazing Glow"
                description="Luminous grazing-angle skin sheen along silhouette edges."
                value={config.fresnelIntensity}
                defaultValue={def.fresnelIntensity}
                min={0}
                max={2.0}
                step={0.04}
                locked={locked}
                onChange={(v) => onChange({ ...config, fresnelIntensity: v })}
              />
              <SliderRow
                label="Fresnel Tightness"
                description="Tight edge rim (high) vs broad velvety wrap (low)."
                value={config.fresnelPower}
                defaultValue={def.fresnelPower}
                min={1.2}
                max={6.0}
                step={0.1}
                locked={locked}
                onChange={(v) => onChange({ ...config, fresnelPower: v })}
              />
              <SliderRow
                label="Soft Highlight Gain"
                description="Gentle luminous bloom-free skin highlights on collarbone & bridge."
                value={config.softHighlightGain}
                defaultValue={def.softHighlightGain}
                min={0}
                max={2.0}
                step={0.04}
                rose
                locked={locked}
                onChange={(v) => onChange({ ...config, softHighlightGain: v })}
              />
              <SliderRow
                label="Microdetail Pore Relief"
                description="Subtle procedural skin micro-grain normal relief."
                value={config.microdetailStrength}
                defaultValue={def.microdetailStrength}
                min={0}
                max={1.5}
                step={0.03}
                locked={locked}
                onChange={(v) => onChange({ ...config, microdetailStrength: v })}
              />
              <SliderRow
                label="Microdetail Tiling Scale"
                description="Fine grain density (higher = smaller skin pores)."
                value={config.microdetailScale}
                defaultValue={def.microdetailScale}
                min={6}
                max={64}
                step={1}
                locked={locked}
                onChange={(v) => onChange({ ...config, microdetailScale: v })}
              />
              <SliderRow
                label="Face Softness Bias"
                description="Softens harsh shadows on anime faces while keeping eyes crisp."
                value={config.faceSoftnessBias}
                defaultValue={def.faceSoftnessBias}
                min={0}
                max={1.5}
                step={0.04}
                rose
                locked={locked}
                onChange={(v) => onChange({ ...config, faceSoftnessBias: v })}
              />
            </div>
          </div>
        )}
      </div>
    );
  }
);
