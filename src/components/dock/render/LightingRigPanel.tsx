import React from 'react';
import { RotateCcw, Sun } from 'lucide-react';
import {
  AdvancedLightingConfig,
  LIGHTING_RIG_PRESETS,
  LightingRigPresetId,
  ShadowQualityTier,
} from '../../../mmd/AdvancedRenderConfig';
import { SliderRow } from '../SliderRow';

export interface LightingRigPanelProps {
  config: AdvancedLightingConfig;
  locked: boolean;
  onChange: (next: AdvancedLightingConfig) => void;
}

const RIG_PRESETS: { id: LightingRigPresetId; label: string }[] = [
  { id: 'studio_three_point', label: 'Studio 3-Pt' },
  { id: 'idol_warm_stage', label: 'Idol Warm' },
  { id: 'cyber_cool_rim', label: 'Cyber Rim' },
  { id: 'soft_dramatic', label: 'Dramatic' },
  { id: 'golden_hour', label: 'Golden Hour' },
];

const SHADOW_TIERS: { id: ShadowQualityTier; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: '512', label: '512px' },
  { id: '1024', label: '1024px' },
  { id: '2048', label: '2048px' },
];

export const LightingRigPanel: React.FC<LightingRigPanelProps> = React.memo(
  ({ config, locked, onChange }) => {
    const def = LIGHTING_RIG_PRESETS[config.presetId] ?? LIGHTING_RIG_PRESETS.studio_three_point;

    const ColorChip = (label: string, val: string, field: keyof AdvancedLightingConfig) => (
      <label className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border border-white/20 bg-[#0d1016] cursor-pointer">
        <span className="text-[9.5px] neon-ui truncate">{label}</span>
        <span className="flex items-center gap-1 shrink-0">
          <span className="text-[8.5px] font-mono neon-cyan uppercase">{val}</span>
          <input
            type="color"
            value={val}
            disabled={locked}
            onChange={(e) => onChange({ ...config, [field]: e.target.value })}
            className="w-5 h-4 rounded border border-white/35 bg-transparent cursor-pointer"
          />
        </span>
      </label>
    );

    return (
      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
        <div className="flex items-center justify-between gap-1.5">
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Sun className="w-3 h-3" /> Studio 3-Point &amp; HDR Lighting
          </span>
          <button
            onClick={() => onChange({ ...LIGHTING_RIG_PRESETS.studio_three_point })}
            title="Reset Lighting Rig defaults"
            className="min-h-[22px] px-1.5 rounded border border-white/30 bg-[#0d1016] neon-ui text-[9px] font-semibold flex items-center gap-0.5 shrink-0"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Reset
          </button>
        </div>

        {/* Presets */}
        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
          {RIG_PRESETS.map((p) => {
            const active = config.presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onChange({ ...LIGHTING_RIG_PRESETS[p.id] })}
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

        {/* Key Light */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="text-[9.5px] font-bold neon-cyan uppercase tracking-wider">Key Light</div>
          {ColorChip('Key Color', config.keyColor, 'keyColor')}
          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            <SliderRow label="Key Intensity" value={config.keyIntensity} defaultValue={def.keyIntensity} min={0} max={3.0} step={0.05} locked={locked} onChange={(v) => onChange({ ...config, keyIntensity: v })} />
            <SliderRow label="Key Azimuth" value={config.keyAzimuthDeg} defaultValue={def.keyAzimuthDeg} min={-180} max={180} step={4} unit="°" locked={locked} onChange={(v) => onChange({ ...config, keyAzimuthDeg: v })} />
            <SliderRow label="Key Elevation" value={config.keyElevationDeg} defaultValue={def.keyElevationDeg} min={5} max={85} step={2} unit="°" locked={locked} onChange={(v) => onChange({ ...config, keyElevationDeg: v })} />
          </div>
        </div>

        {/* Fill Light */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold neon-cyan uppercase tracking-wider">Fill Light</span>
            <button
              onClick={() => onChange({ ...config, fillEnabled: !config.fillEnabled })}
              className={`min-h-[20px] px-2 rounded text-[9px] font-bold border ${
                config.fillEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              {config.fillEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          {config.fillEnabled && (
            <div className="space-y-1.5">
              {ColorChip('Fill Color', config.fillColor, 'fillColor')}
              <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                <SliderRow label="Fill Intensity" value={config.fillIntensity} defaultValue={def.fillIntensity} min={0} max={2.0} step={0.04} locked={locked} onChange={(v) => onChange({ ...config, fillIntensity: v })} />
                <SliderRow label="Fill Azimuth" value={config.fillAzimuthDeg} defaultValue={def.fillAzimuthDeg} min={-180} max={180} step={5} unit="°" locked={locked} onChange={(v) => onChange({ ...config, fillAzimuthDeg: v })} />
                <SliderRow label="Fill Elevation" value={config.fillElevationDeg} defaultValue={def.fillElevationDeg} min={-20} max={80} step={2} unit="°" locked={locked} onChange={(v) => onChange({ ...config, fillElevationDeg: v })} />
              </div>
            </div>
          )}
        </div>

        {/* Rim Light */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold neon-cyan uppercase tracking-wider">Back Rim Kicker</span>
            <button
              onClick={() => onChange({ ...config, rimEnabled: !config.rimEnabled })}
              className={`min-h-[20px] px-2 rounded text-[9px] font-bold border ${
                config.rimEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              {config.rimEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          {config.rimEnabled && (
            <div className="space-y-1.5">
              {ColorChip('Rim Color', config.rimColor, 'rimColor')}
              <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                <SliderRow label="Rim Intensity" value={config.rimIntensity} defaultValue={def.rimIntensity} min={0} max={2.5} step={0.05} locked={locked} onChange={(v) => onChange({ ...config, rimIntensity: v })} />
                <SliderRow label="Rim Edge Width" value={config.rimWidth} defaultValue={def.rimWidth} min={1.2} max={6.0} step={0.1} locked={locked} onChange={(v) => onChange({ ...config, rimWidth: v })} />
              </div>
            </div>
          )}
        </div>

        {/* Point Light */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold neon-cyan uppercase tracking-wider">Accent Point Light</span>
            <button
              onClick={() => onChange({ ...config, pointEnabled: !config.pointEnabled })}
              className={`min-h-[20px] px-2 rounded text-[9px] font-bold border ${
                config.pointEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              {config.pointEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          {config.pointEnabled && (
            <div className="space-y-1.5">
              {ColorChip('Point Color', config.pointColor, 'pointColor')}
              <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                <SliderRow label="Point Intensity" value={config.pointIntensity} defaultValue={def.pointIntensity} min={0} max={3.5} step={0.05} locked={locked} onChange={(v) => onChange({ ...config, pointIntensity: v })} />
                <SliderRow label="Point Radius" value={config.pointRadius} defaultValue={def.pointRadius} min={1.0} max={16.0} step={0.25} unit="m" locked={locked} onChange={(v) => onChange({ ...config, pointRadius: v })} />
                <SliderRow label="Point X Offset" value={config.pointPosX} defaultValue={def.pointPosX} min={-5.0} max={5.0} step={0.1} locked={locked} onChange={(v) => onChange({ ...config, pointPosX: v })} />
                <SliderRow label="Point Y Height" value={config.pointPosY} defaultValue={def.pointPosY} min={0.2} max={5.0} step={0.1} locked={locked} onChange={(v) => onChange({ ...config, pointPosY: v })} />
                <SliderRow label="Point Z Depth" value={config.pointPosZ} defaultValue={def.pointPosZ} min={-5.0} max={5.0} step={0.1} locked={locked} onChange={(v) => onChange({ ...config, pointPosZ: v })} />
              </div>
            </div>
          )}
        </div>

        {/* Spotlight */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold neon-cyan uppercase tracking-wider">Stage Spotlight</span>
            <button
              onClick={() => onChange({ ...config, spotEnabled: !config.spotEnabled })}
              className={`min-h-[20px] px-2 rounded text-[9px] font-bold border ${
                config.spotEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              {config.spotEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          {config.spotEnabled && (
            <div className="space-y-1.5">
              {ColorChip('Spot Color', config.spotColor, 'spotColor')}
              <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                <SliderRow label="Spot Intensity" value={config.spotIntensity} defaultValue={def.spotIntensity} min={0} max={3.5} step={0.05} locked={locked} onChange={(v) => onChange({ ...config, spotIntensity: v })} />
                <SliderRow label="Spot Cone Angle" value={config.spotAngleDeg} defaultValue={def.spotAngleDeg} min={10} max={75} step={1} unit="°" locked={locked} onChange={(v) => onChange({ ...config, spotAngleDeg: v })} />
                <SliderRow label="Spot Penumbra" value={config.spotPenumbra} defaultValue={def.spotPenumbra} min={0} max={1.0} step={0.02} locked={locked} onChange={(v) => onChange({ ...config, spotPenumbra: v })} />
              </div>
            </div>
          )}
        </div>

        {/* HDR Env, AO & Shadows */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold neon-cyan uppercase tracking-wider">HDR IBL &amp; Shadows</span>
            <button
              onClick={() => onChange({ ...config, hdrEnvEnabled: !config.hdrEnvEnabled })}
              className={`min-h-[20px] px-2 rounded text-[9px] font-bold border ${
                config.hdrEnvEnabled ? 'border-white bg-zinc-800/90 neon-cyan' : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              HDR IBL: {config.hdrEnvEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {SHADOW_TIERS.map((st) => (
              <button
                key={st.id}
                onClick={() => onChange({ ...config, shadowQuality: st.id })}
                className={`min-h-[22px] px-1.5 rounded text-[9.5px] font-semibold font-mono-tabular border ${
                  config.shadowQuality === st.id
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
            {config.hdrEnvEnabled && (
              <SliderRow label="HDR Env Intensity" value={config.hdrEnvIntensity} defaultValue={def.hdrEnvIntensity} min={0} max={2.5} step={0.05} locked={locked} onChange={(v) => onChange({ ...config, hdrEnvIntensity: v })} />
            )}
            <SliderRow label="Shader Cavity AO" value={config.ambientOcclusionStrength} defaultValue={def.ambientOcclusionStrength} min={0} max={1.8} step={0.04} locked={locked} onChange={(v) => onChange({ ...config, ambientOcclusionStrength: v })} />
            <SliderRow label="Floor Contact Shadow" value={config.contactShadowStrength} defaultValue={def.contactShadowStrength} min={0} max={1.5} step={0.04} locked={locked} onChange={(v) => onChange({ ...config, contactShadowStrength: v })} />
            <SliderRow label="Shadow Bias" value={config.shadowBias} defaultValue={def.shadowBias} min={-0.004} max={0.002} step={0.0001} locked={locked} onChange={(v) => onChange({ ...config, shadowBias: v })} />
            <SliderRow label="Shadow Softness" value={config.shadowSoftness} defaultValue={def.shadowSoftness} min={0.25} max={2.5} step={0.05} locked={locked} onChange={(v) => onChange({ ...config, shadowSoftness: v })} />
          </div>
        </div>
      </div>
    );
  }
);
