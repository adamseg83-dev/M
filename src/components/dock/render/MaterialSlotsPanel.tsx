import React, { useEffect, useState } from 'react';
import { Layers, RotateCcw, Wand2 } from 'lucide-react';
import {
  createDefaultMaterialSlotOverride,
  MaterialRole,
  MaterialSlotOverride,
  MaterialSlotSummary,
} from '../../../mmd/AdvancedRenderConfig';
import { SliderRow } from '../SliderRow';

export interface MaterialSlotsPanelProps {
  slots: MaterialSlotSummary[];
  locked: boolean;
  onOverrideChange: (materialIndex: number, patch: Partial<MaterialSlotOverride>) => void;
  onResetAll: () => void;
  onAutoDetect: () => void;
}

const ROLE_OPTIONS: { id: MaterialRole; label: string }[] = [
  { id: 'cloth', label: 'Cloth' },
  { id: 'skin', label: 'Skin' },
  { id: 'face', label: 'Face' },
  { id: 'hair', label: 'Hair' },
  { id: 'eye', label: 'Eye' },
  { id: 'metal', label: 'Metal' },
  { id: 'accessory', label: 'Accessory' },
];

export const MaterialSlotsPanel: React.FC<MaterialSlotsPanelProps> = React.memo(
  ({ slots, locked, onOverrideChange, onResetAll, onAutoDetect }) => {
    const [selectedIdx, setSelectedIdx] = useState<number>(0);

    useEffect(() => {
      if (slots.length === 0) return;
      if (!slots.some((s) => s.materialIndex === selectedIdx)) {
        setSelectedIdx(slots[0].materialIndex);
      }
    }, [slots, selectedIdx]);

    const current = slots.find((s) => s.materialIndex === selectedIdx) ?? slots[0];

    if (!current) {
      return (
        <div className="bg-[#090b0f]/80 p-3 rounded-lg border border-white/25 text-center space-y-1">
          <div className="text-[10.5px] font-semibold neon-cyan">No Character Materials Loaded</div>
          <p className="text-[9.5px] neon-ui opacity-70">
            Load a built-in or custom PMX/PMD model to inspect and tune individual material slots.
          </p>
        </div>
      );
    }

    const def = createDefaultMaterialSlotOverride(current.materialIndex, current.name, current.role);
    const roughManual = current.roughnessOverride >= 0;

    return (
      <div className="space-y-2 bg-[#090b0f]/80 p-2 rounded-lg border border-white/25">
        <div className="flex items-center justify-between gap-1.5">
          <span className="metallic-title-plate text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Layers className="w-3 h-3" /> Per-Material Inspector ({slots.length})
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onAutoDetect}
              title="Re-classify all materials into Skin/Hair/Face/Cloth/Metal roles"
              className="min-h-[22px] px-1.5 rounded border border-white/35 bg-[#0d1016] neon-cyan text-[9px] font-semibold flex items-center gap-0.5"
            >
              <Wand2 className="w-2.5 h-2.5" /> Auto-Role
            </button>
            <button
              onClick={onResetAll}
              title="Clear overrides across all materials"
              className="min-h-[22px] px-1.5 rounded border border-white/30 bg-[#0d1016] neon-ui text-[9px] font-semibold flex items-center gap-0.5"
            >
              <RotateCcw className="w-2.5 h-2.5" /> Reset All
            </button>
          </div>
        </div>

        {/* Material Selector Dropdown + Quick Horizontal Strip */}
        <select
          value={current.materialIndex}
          onChange={(e) => setSelectedIdx(Number(e.target.value))}
          className="w-full min-h-[28px] px-2 rounded border border-white/30 bg-[#0d1016] text-[10.5px] font-semibold neon-ui focus:outline-none focus:border-white"
        >
          {slots.map((s) => (
            <option key={s.materialIndex} value={s.materialIndex}>
              #{s.materialIndex + 1} · {s.name} [{s.role.toUpperCase()}]
              {s.overrideEnabled ? ' ★' : ''}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 overflow-x-auto studio-hscroll pb-0.5">
          {slots.map((s) => {
            const active = s.materialIndex === current.materialIndex;
            return (
              <button
                key={`ms-${s.materialIndex}`}
                onClick={() => setSelectedIdx(s.materialIndex)}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                  active
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : s.overrideEnabled
                      ? 'border-pink-400/70 bg-[#0d1016] neon-pink'
                      : 'border-white/25 bg-[#0d1016] neon-ui opacity-80'
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>

        {/* Role Classifier */}
        <div className="space-y-1 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between text-[9px] neon-ui opacity-75">
            <span>
              Material Role:{' '}
              <strong className="neon-cyan uppercase">{current.role}</strong>
            </span>
            <span>
              {current.hasTexture ? 'TEX ' : ''}
              {current.hasSphereMap ? 'SPH ' : ''}
              Edge {current.edgeSize.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
            {ROLE_OPTIONS.map((r) => (
              <button
                key={r.id}
                onClick={() => onOverrideChange(current.materialIndex, { role: r.id })}
                className={`shrink-0 whitespace-nowrap min-h-[22px] px-2 rounded text-[9.5px] font-semibold border ${
                  current.role === r.id
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Override Switch & Per-Material 10 Sliders (12 Total Props) */}
        <div className="space-y-1.5 pt-1 border-t border-white/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold neon-ui">
              Slot Override <span className="opacity-65">({current.name})</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() =>
                  onOverrideChange(current.materialIndex, {
                    ...def,
                    role: current.role,
                    overrideEnabled: false,
                  })
                }
                className="min-h-[22px] px-1.5 rounded border border-white/30 bg-[#0d1016] neon-ui text-[9px] font-semibold flex items-center gap-0.5"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Reset Slot
              </button>
              <button
                onClick={() =>
                  onOverrideChange(current.materialIndex, {
                    overrideEnabled: !current.overrideEnabled,
                  })
                }
                className={`min-h-[22px] px-2.5 rounded text-[9.5px] font-bold border ${
                  current.overrideEnabled
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                {current.overrideEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div
            className={`flex flex-col gap-1.5 ${
              !current.overrideEnabled || locked ? 'opacity-65' : ''
            } ${locked ? 'pointer-events-none' : ''}`}
          >
            <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded border border-white/20 bg-[#0d1016]">
              <span className="text-[9.5px] neon-ui">
                Roughness Mode:{' '}
                <strong className="neon-cyan">
                  {roughManual ? current.roughnessOverride.toFixed(2) : 'Auto'}
                </strong>
              </span>
              <button
                onClick={() =>
                  onOverrideChange(current.materialIndex, {
                    overrideEnabled: true,
                    roughnessOverride: roughManual ? -1 : 0.38,
                  })
                }
                className="min-h-[20px] px-2 rounded border border-white/30 bg-zinc-800/80 text-[9px] font-semibold neon-cyan"
              >
                {roughManual ? 'Use Auto' : 'Set Manual'}
              </button>
            </div>

            {roughManual && (
              <SliderRow
                label="Manual Roughness"
                value={current.roughnessOverride}
                defaultValue={0.38}
                min={0.04}
                max={1.0}
                step={0.02}
                locked={locked}
                onChange={(v) =>
                  onOverrideChange(current.materialIndex, {
                    overrideEnabled: true,
                    roughnessOverride: v,
                  })
                }
              />
            )}

            <SliderRow
              label="Specular Multiplier"
              value={current.specularOverride}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  specularOverride: v,
                })
              }
            />
            <SliderRow
              label="Clearcoat Multiplier"
              value={current.clearcoatOverride}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  clearcoatOverride: v,
                })
              }
            />
            <SliderRow
              label="SSS Skin Bleed Weight"
              value={current.sssWeight}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              rose
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  sssWeight: v,
                })
              }
            />
            <SliderRow
              label="Hair Anisotropy Weight"
              value={current.hairAnisoWeight}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  hairAnisoWeight: v,
                })
              }
            />
            <SliderRow
              label="Wetness Mask Weight"
              value={current.wetnessWeight}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  wetnessWeight: v,
                })
              }
            />
            <SliderRow
              label="Anime Toon Weight"
              value={current.toonWeight}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  toonWeight: v,
                })
              }
            />
            <SliderRow
              label="Rim Light Weight"
              value={current.rimWeight}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  rimWeight: v,
                })
              }
            />
            <SliderRow
              label="Micro-Normal Strength"
              value={current.normalStrength}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  normalStrength: v,
                })
              }
            />
            <SliderRow
              label="Ink Outline Thickness"
              value={current.outlineWeight}
              defaultValue={1.0}
              min={0}
              max={2.5}
              step={0.05}
              rose
              locked={locked}
              onChange={(v) =>
                onOverrideChange(current.materialIndex, {
                  overrideEnabled: true,
                  outlineWeight: v,
                })
              }
            />
          </div>
        </div>
      </div>
    );
  }
);
