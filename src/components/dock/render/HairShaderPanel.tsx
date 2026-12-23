import React from 'react';
import { RotateCcw, Wind } from 'lucide-react';
import {
  AdvancedHairShaderConfig,
  HAIR_SHADER_PRESETS,
  HairPresetId,
} from '../../../mmd/AdvancedRenderConfig';
import { SliderRow } from '../SliderRow';

export interface HairShaderPanelProps {
  config: AdvancedHairShaderConfig;
  locked: boolean;
  onChange: (next: AdvancedHairShaderConfig) => void;
}

const HAIR_PRESETS: { id: HairPresetId; label: string }[] = [
  { id: 'silky_idol', label: 'Silky Idol' },
  { id: 'dual_halo', label: 'Dual Halo' },
  { id: 'velvet_strands', label: 'Velvet' },
  { id: 'crisp_anime', label: 'Crisp Anime' },
];

export const HairShaderPanel: React.FC<HairShaderPanelProps> = React.memo(
  ({ config, locked, onChange }) => {
    const def = HAIR_SHADER_PRESETS[config.presetId] ?? HAIR_SHADER_PRESETS.silky_idol;

    return (
      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
        <div className="flex items-center justify-between gap-1.5">
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Wind className="w-3 h-3" /> Anisotropic Hair Shader
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onChange({ ...HAIR_SHADER_PRESETS.silky_idol, enabled: config.enabled })}
              title="Reset Hair Shader defaults"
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
          Kajiya-Kay dual-lobe directional hair specular highlights following strand flow, plus strand micro-normal grain, rim highlights, and backlit translucency.
        </p>

        {/* Presets */}
        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
          {HAIR_PRESETS.map((p) => {
            const active = config.presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onChange({ ...HAIR_SHADER_PRESETS[p.id], enabled: true })}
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
          <div className={`flex flex-col gap-1.5 pt-1 border-t border-white/15 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow
              label="Anisotropy Strength"
              description="Shapes highlights into directional hair ribbons instead of circular spots."
              value={config.anisotropyStrength}
              defaultValue={def.anisotropyStrength}
              min={0}
              max={2.0}
              step={0.04}
              locked={locked}
              onChange={(v) => onChange({ ...config, anisotropyStrength: v })}
            />
            <SliderRow
              label="Primary Lobe Roughness"
              description="Crisp angel-ring ribbon (low) vs soft silky spread (high)."
              value={config.primaryRoughness}
              defaultValue={def.primaryRoughness}
              min={0.05}
              max={0.85}
              step={0.02}
              locked={locked}
              onChange={(v) => onChange({ ...config, primaryRoughness: v })}
            />
            <SliderRow
              label="Primary Highlight Gain"
              description="Brightness of the primary white specular ribbon."
              value={config.primarySpecular}
              defaultValue={def.primarySpecular}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) => onChange({ ...config, primarySpecular: v })}
            />
            <SliderRow
              label="Primary Ribbon Shift"
              description="Slides the main hair highlight up or down along hair flow."
              value={config.primaryHighlightShift}
              defaultValue={def.primaryHighlightShift}
              min={-0.45}
              max={0.45}
              step={0.02}
              locked={locked}
              onChange={(v) => onChange({ ...config, primaryHighlightShift: v })}
            />
            <SliderRow
              label="Secondary Lobe Intensity"
              description="Warm colored secondary internal bounce lobe beneath the primary band."
              value={config.secondaryLobeIntensity}
              defaultValue={def.secondaryLobeIntensity}
              min={0}
              max={2.0}
              step={0.04}
              rose
              locked={locked}
              onChange={(v) => onChange({ ...config, secondaryLobeIntensity: v })}
            />
            <SliderRow
              label="Secondary Lobe Shift"
              description="Separates secondary colored halo offset from the primary highlight."
              value={config.secondaryLobeShift}
              defaultValue={def.secondaryLobeShift}
              min={-0.55}
              max={0.45}
              step={0.02}
              locked={locked}
              onChange={(v) => onChange({ ...config, secondaryLobeShift: v })}
            />
            <SliderRow
              label="Secondary Albedo Tint Mix"
              description="Tints secondary bounce with the hair's natural pigment."
              value={config.secondaryLobeTintMix}
              defaultValue={def.secondaryLobeTintMix}
              min={0}
              max={1.2}
              step={0.03}
              locked={locked}
              onChange={(v) => onChange({ ...config, secondaryLobeTintMix: v })}
            />
            <SliderRow
              label="Hair Fresnel Rim Glow"
              description="Crisp halo highlight along loose hair tips and silhouettes."
              value={config.fresnelRimIntensity}
              defaultValue={def.fresnelRimIntensity}
              min={0}
              max={2.0}
              step={0.04}
              locked={locked}
              onChange={(v) => onChange({ ...config, fresnelRimIntensity: v })}
            />
            <SliderRow
              label="Fresnel Rim Width"
              description="Controls edge tightness of the hair rim highlight."
              value={config.fresnelRimWidth}
              defaultValue={def.fresnelRimWidth}
              min={1.2}
              max={6.0}
              step={0.1}
              locked={locked}
              onChange={(v) => onChange({ ...config, fresnelRimWidth: v })}
            />
            <SliderRow
              label="Backlit Strand Translucency"
              description="Simulates warm light scattering through fine hair tips when backlit."
              value={config.translucencyStrength}
              defaultValue={def.translucencyStrength}
              min={0}
              max={1.8}
              step={0.04}
              rose
              locked={locked}
              onChange={(v) => onChange({ ...config, translucencyStrength: v })}
            />
            <SliderRow
              label="Strand Micro-Normal Detail"
              description="Breaks highlights into silky micro-strand fibers along hair direction."
              value={config.normalDetailStrength}
              defaultValue={def.normalDetailStrength}
              min={0}
              max={1.5}
              step={0.03}
              locked={locked}
              onChange={(v) => onChange({ ...config, normalDetailStrength: v })}
            />
            <SliderRow
              label="Strand Frequency"
              description="Density of hair strand micro-ribbons (higher = finer fibers)."
              value={config.strandFrequency}
              defaultValue={def.strandFrequency}
              min={8}
              max={64}
              step={1}
              locked={locked}
              onChange={(v) => onChange({ ...config, strandFrequency: v })}
            />
          </div>
        )}
      </div>
    );
  }
);
