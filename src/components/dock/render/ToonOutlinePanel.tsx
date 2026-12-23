import React from 'react';
import { Layers, RotateCcw } from 'lucide-react';
import {
  ANIME_TOON_PRESETS,
  AnimeToonConfig,
  isMobileDevice,
  ToonPresetId,
  ToonRampMode,
} from '../../../mmd/AdvancedRenderConfig';
import { SliderRow } from '../SliderRow';

export interface ToonOutlinePanelProps {
  config: AnimeToonConfig;
  locked: boolean;
  onChange: (next: AnimeToonConfig) => void;
}

const TOON_PRESETS: { id: ToonPresetId; label: string }[] = [
  { id: 'faithful_mmd', label: 'Faithful MMD' },
  { id: 'modern_hybrid', label: 'Modern Hybrid' },
  { id: 'pastel_cel', label: 'Pastel Cel' },
  { id: 'ink_graphic', label: 'Ink Graphic' },
];

const RAMP_MODES: { id: ToonRampMode; label: string }[] = [
  { id: 'procedural_smooth', label: 'Smooth Ramp' },
  { id: 'pmx_sharp_cel', label: 'Sharp Cel' },
  { id: 'soft_watercolor', label: 'Watercolor' },
];

export const ToonOutlinePanel: React.FC<ToonOutlinePanelProps> = React.memo(
  ({ config, locked, onChange }) => {
    const def = ANIME_TOON_PRESETS[config.presetId] ?? ANIME_TOON_PRESETS.faithful_mmd;

    return (
      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
        <div className="flex items-center justify-between gap-1.5">
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Layers className="w-3 h-3" /> Anime Toon &amp; Ink Outlines
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() =>
                onChange({
                  ...ANIME_TOON_PRESETS.faithful_mmd,
                  enabled: config.enabled,
                  outlineEnabled: config.outlineEnabled,
                })
              }
              title="Reset Toon & Outline defaults"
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
              Toon: {config.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <p className="text-[9px] neon-ui opacity-75 leading-snug">
          MMD-faithful cel ramp shading, tinted soft shadows, hybrid PBR blend, anime rim lighting, and inverted-hull vertex-normal ink outlines.
        </p>

        {/* Presets */}
        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
          {TOON_PRESETS.map((p) => {
            const active = config.presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onChange({ ...ANIME_TOON_PRESETS[p.id], enabled: true })}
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
            <div className="grid grid-cols-3 gap-1">
              {RAMP_MODES.map((rm) => (
                <button
                  key={rm.id}
                  onClick={() => onChange({ ...config, rampMode: rm.id })}
                  className={`min-h-[22px] px-1.5 rounded text-[9.5px] font-semibold border transition-colors ${
                    config.rampMode === rm.id
                      ? 'border-white bg-zinc-800/90 neon-cyan'
                      : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/55'
                  }`}
                >
                  {rm.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded border border-white/20 bg-[#0d1016]">
              <span className="text-[9.5px] neon-ui">Toon Shadow Tint</span>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <span className="text-[9px] font-mono neon-cyan uppercase">{config.shadowTint}</span>
                <input
                  type="color"
                  value={config.shadowTint}
                  disabled={locked}
                  onChange={(e) => onChange({ ...config, shadowTint: e.target.value })}
                  className="w-6 h-5 rounded border border-white/35 bg-transparent cursor-pointer"
                />
              </label>
            </div>

            <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
              <SliderRow
                label="Hybrid PBR Mix"
                description="0% pure graphic anime cel · 100% full PBR lighting + toon overlay."
                value={config.hybridPbrMix}
                defaultValue={def.hybridPbrMix}
                min={0}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, hybridPbrMix: v })}
              />
              <SliderRow
                label="Cel Shadow Bands"
                description="Number of discrete anime tonal steps from light into shadow."
                value={config.celBands}
                defaultValue={def.celBands}
                min={2}
                max={6}
                step={1}
                locked={locked}
                onChange={(v) => onChange({ ...config, celBands: v })}
              />
              <SliderRow
                label="Shadow Transition Softness"
                description="Crisp ink cut (low) vs painterly feathered shadow edge (high)."
                value={config.shadowTransitionSoftness}
                defaultValue={def.shadowTransitionSoftness}
                min={0.01}
                max={0.45}
                step={0.01}
                locked={locked}
                onChange={(v) => onChange({ ...config, shadowTransitionSoftness: v })}
              />
              <SliderRow
                label="Shadow Terminator Shift"
                description="Offsets where cel shadows start across faces and clothes."
                value={config.shadowShiftBias}
                defaultValue={def.shadowShiftBias}
                min={-0.25}
                max={0.35}
                step={0.01}
                locked={locked}
                onChange={(v) => onChange({ ...config, shadowShiftBias: v })}
              />
              <SliderRow
                label="Shadow Depth Darkness"
                description="How deep cel shadows darken relative to illuminated surface."
                value={config.shadowDarkness}
                defaultValue={def.shadowDarkness}
                min={0.02}
                max={0.85}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, shadowDarkness: v })}
              />
              <SliderRow
                label="Anime Toon Warmth"
                description="Adds warm blush bounce near light-to-shadow skin borders."
                value={config.toonWarmth}
                defaultValue={def.toonWarmth}
                min={0}
                max={1.5}
                step={0.03}
                rose
                locked={locked}
                onChange={(v) => onChange({ ...config, toonWarmth: v })}
              />
              <SliderRow
                label="Anime Rim Intensity"
                description="Crisp backlit edge outline highlight around silhouette."
                value={config.rimIntensity}
                defaultValue={def.rimIntensity}
                min={0}
                max={2.5}
                step={0.05}
                locked={locked}
                onChange={(v) => onChange({ ...config, rimIntensity: v })}
              />
              <SliderRow
                label="Anime Rim Width"
                description="Broad rim glow (low) vs razor-sharp edge line (high)."
                value={config.rimWidth}
                defaultValue={def.rimWidth}
                min={1.2}
                max={6.0}
                step={0.1}
                locked={locked}
                onChange={(v) => onChange({ ...config, rimWidth: v })}
              />
              <SliderRow
                label="Rim Cut Threshold"
                description="Clips anime rim highlight cleanly into crisp cel rim bands."
                value={config.rimThreshold}
                defaultValue={def.rimThreshold}
                min={0.05}
                max={0.85}
                step={0.02}
                locked={locked}
                onChange={(v) => onChange({ ...config, rimThreshold: v })}
              />
            </div>
          </div>
        )}

        {/* Inverted-Hull Ink Outline Sub-section */}
        <div className="space-y-1.5 pt-1.5 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold neon-ui">
              Inverted-Hull Ink Outlines <span className="opacity-65">(Skinned Mesh Pass)</span>
            </span>
            <button
              onClick={() => onChange({ ...config, outlineEnabled: !config.outlineEnabled })}
              className={`min-h-[22px] px-2.5 rounded text-[9.5px] font-bold border ${
                config.outlineEnabled
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
              }`}
            >
              {config.outlineEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {config.outlineEnabled && (
            <div className="space-y-1.5">
              <div className={`flex items-center justify-between gap-2 px-1.5 py-1.5 rounded border border-white/20 bg-[#0d1016] ${isMobileDevice ? 'opacity-55' : ''}`}>
                <div className="min-w-0">
                  <div className="text-[9.5px] font-semibold neon-ui leading-tight">
                    HD Native-DPI Overlay{' '}
                    {isMobileDevice && <span className="text-[8px] text-amber-300/90">[PC Only]</span>}
                  </div>
                  <div className="text-[8.5px] neon-ui opacity-65 leading-tight">
                    Keeps lines razor-sharp even when downscaling resolution (disabled on mobile for fast single-pass ink).
                  </div>
                </div>
                <button
                  disabled={isMobileDevice}
                  onClick={() =>
                    onChange({ ...config, hdOutlineEnabled: !config.hdOutlineEnabled })
                  }
                  className={`shrink-0 min-h-[22px] px-2.5 rounded text-[9.5px] font-bold border ${
                    !isMobileDevice && config.hdOutlineEnabled
                      ? 'border-white bg-zinc-800/90 neon-cyan'
                      : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
                  } ${isMobileDevice ? 'cursor-not-allowed' : ''}`}
                >
                  {isMobileDevice ? 'PC ONLY' : config.hdOutlineEnabled ? 'HD ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded border border-white/20 bg-[#0d1016]">
                <span className="text-[9.5px] neon-ui">Ink Outline Color</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-[9px] font-mono neon-cyan uppercase">{config.outlineColor}</span>
                  <input
                    type="color"
                    value={config.outlineColor}
                    disabled={locked}
                    onChange={(e) => onChange({ ...config, outlineColor: e.target.value })}
                    className="w-6 h-5 rounded border border-white/35 bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              <div className={`flex flex-col gap-1.5 ${locked ? 'pointer-events-none opacity-75' : ''}`}>
                <SliderRow
                  label="Outline Width"
                  description="Multiplier over each PMX material's native edge thickness."
                  value={config.outlineWidth}
                  defaultValue={def.outlineWidth}
                  min={0.1}
                  max={3.0}
                  step={0.05}
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineWidth: v })}
                />
                <SliderRow
                  label={isMobileDevice ? 'HD Outline DPI Scale [PC Only]' : 'HD Outline DPI Scale'}
                  description="Independent screen DPI multiplier for outline overlay (1.0x = crisp native screen; disabled on mobile)."
                  value={config.outlineHdResScale}
                  defaultValue={def.outlineHdResScale}
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  unit="x"
                  locked={locked || isMobileDevice}
                  onChange={(v) => onChange({ ...config, outlineHdResScale: v })}
                />
                <SliderRow
                  label="Min Screen Thickness"
                  description="Pixel floor when zoomed far out so thin outlines never break into dots."
                  value={config.outlineMinScreenPx}
                  defaultValue={def.outlineMinScreenPx}
                  min={0.3}
                  max={3.5}
                  step={0.05}
                  unit="px"
                  locked={locked}
                  onChange={(v) =>
                    onChange({
                      ...config,
                      outlineMinScreenPx: v,
                      outlineMaxScreenPx: Math.max(config.outlineMaxScreenPx, v),
                    })
                  }
                />
                <SliderRow
                  label="Max Screen Thickness"
                  description="Pixel ceiling in extreme close-ups so ink lines never bloat."
                  value={config.outlineMaxScreenPx}
                  defaultValue={def.outlineMaxScreenPx}
                  min={1.5}
                  max={10.0}
                  step={0.1}
                  unit="px"
                  locked={locked}
                  onChange={(v) =>
                    onChange({
                      ...config,
                      outlineMaxScreenPx: Math.max(v, config.outlineMinScreenPx),
                    })
                  }
                />
                <SliderRow
                  label="Zoom Perspective Mix"
                  description="0% constant pixel stroke · 100% scales physically with camera distance."
                  value={config.outlineDistanceScale}
                  defaultValue={def.outlineDistanceScale}
                  min={0.0}
                  max={1.0}
                  step={0.02}
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineDistanceScale: v })}
                />
                <SliderRow
                  label="Outline Distance Fade"
                  description="Distance where far-stage outlines start tapering away cleanly."
                  value={config.outlineDistanceFade}
                  defaultValue={def.outlineDistanceFade}
                  min={4}
                  max={60}
                  step={0.5}
                  unit="m"
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineDistanceFade: v })}
                />
                <SliderRow
                  label="Ink Opacity"
                  description="Master ink alpha density across all model outlines."
                  value={config.outlineOpacity}
                  defaultValue={def.outlineOpacity}
                  min={0.15}
                  max={1.0}
                  step={0.02}
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineOpacity: v })}
                />
                <SliderRow
                  label="Edge AA & Grazing Softness"
                  description="Feathers glancing-angle strokes and smooths sub-pixel hairlines."
                  value={config.outlineSoftness}
                  defaultValue={def.outlineSoftness}
                  min={0.0}
                  max={1.0}
                  step={0.02}
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineSoftness: v })}
                />
                <SliderRow
                  label="Face Contour Weight"
                  description="Tames nose/cheek ink thickness so facial expressions stay clean."
                  value={config.outlineFaceWeight}
                  defaultValue={def.outlineFaceWeight}
                  min={0.0}
                  max={1.5}
                  step={0.02}
                  rose
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineFaceWeight: v })}
                />
                <SliderRow
                  label="Hair Strand Weight"
                  description="Emphasizes outer hair silhouettes and bangs at all zoom distances."
                  value={config.outlineHairWeight}
                  defaultValue={def.outlineHairWeight}
                  min={0.2}
                  max={2.0}
                  step={0.02}
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineHairWeight: v })}
                />
                <SliderRow
                  label="Z-Depth Poke Bias"
                  description="Pushes outline hulls slightly behind surface to eliminate self-intersection artifacts."
                  value={config.outlineDepthBias}
                  defaultValue={def.outlineDepthBias}
                  min={0.0}
                  max={3.0}
                  step={0.05}
                  locked={locked}
                  onChange={(v) => onChange({ ...config, outlineDepthBias: v })}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
