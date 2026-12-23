import React, { useCallback, useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Code2,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  Zap,
} from 'lucide-react';
import {
  BhhUnifiedCustomPreset,
  BhhUnifiedJiggleConfig,
  BhhUnifiedPresetId,
  TapJiggleZone,
  ZZZPartKey,
} from '../../types';
import {
  BHH_UNIFIED_PRESET_ORDER,
  BHH_UNIFIED_PRESETS,
  cloneBhhPartOverrides,
  createBhhUnifiedPresetConfig,
  DEFAULT_BHH_JIGGLE_CONFIG,
  DEFAULT_BHH_PART_OVERRIDES,
  exportBhhUnifiedPresetCode,
  parseBhhUnifiedPresetCode,
} from '../../mmd/bhh/BhhUnifiedJiggleEngine';
import {
  applyBhhBodyZoneValueChange,
  applyBhhMergedPropertyChange,
  BHH_BODY_ZONE_CONTROLS,
  BHH_UNIFIED_PROPERTY_GROUPS,
  BhhBodyZoneControlDef,
  BhhUnifiedPropertyDef,
} from './bhhUnifiedPhysicsProps';
import { SliderRow } from './SliderRow';

const BHH_PROPERTY_MAP: Record<string, BhhUnifiedPropertyDef> = {};
for (const grp of BHH_UNIFIED_PROPERTY_GROUPS) {
  for (const item of grp.items) {
    BHH_PROPERTY_MAP[item.key] = item;
  }
}

const BHH_ZONE_MAP: Record<string, BhhBodyZoneControlDef> = {};
for (const zone of BHH_BODY_ZONE_CONTROLS) {
  BHH_ZONE_MAP[zone.partKey] = zone;
}

export interface PhysicsTabProps {
  bhhPhysics: BhhUnifiedJiggleConfig;
  onBhhPhysicsChange: (cfg: BhhUnifiedJiggleConfig) => void;
  bhhCustomPresets: BhhUnifiedCustomPreset[];
  onBhhCustomPresetsChange: (list: BhhUnifiedCustomPreset[]) => void;
  physicsFrozen: boolean;
  onTogglePhysicsFrozen: () => void;
  locked: boolean;
  onToggleLock: () => void;
  onTriggerImpulse: (target: TapJiggleZone) => void;
  onExportVaultBackup: () => void;
  onImportVaultBackup: (file: File) => Promise<void>;
  onDownloadOpenSourcePhysicsZip?: () => void;
  vaultUpdatedAt: number;
}

export const PhysicsTab: React.FC<PhysicsTabProps> = React.memo(
  ({
    bhhPhysics,
    onBhhPhysicsChange,
    bhhCustomPresets,
    onBhhCustomPresetsChange,
    physicsFrozen,
    onTogglePhysicsFrozen,
    locked,
    onToggleLock,
    onTriggerImpulse,
    onExportVaultBackup,
    onImportVaultBackup,
    onDownloadOpenSourcePhysicsZip,
    vaultUpdatedAt,
  }) => {
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [bhhPresetName, setBhhPresetName] = useState("");
    const [bhhActiveCustomId, setBhhActiveCustomId] = useState<string | null>(null);
    const [bhhCodeText, setBhhCodeText] = useState("");
    const [bhhNotice, setBhhNotice] = useState<{ text: string; ok: boolean } | null>(null);
    const [bhhOpenGroups, setBhhOpenGroups] = useState<Record<string, boolean>>(() => {
      const init: Record<string, boolean> = {};
      for (const grp of BHH_UNIFIED_PROPERTY_GROUPS) {
        init[grp.id] = Boolean(grp.defaultOpen);
      }
      return init;
    });

    const backupInputRef = useRef<HTMLInputElement>(null);
    const bhhCodeTextareaRef = useRef<HTMLTextAreaElement>(null);

    const bhhCfgRef = useRef(bhhPhysics);
    bhhCfgRef.current = bhhPhysics;

    const showNotice = useCallback((text: string, ok: boolean) => {
      setBhhNotice({ text, ok });
    }, []);

    const copyTextToClipboard = useCallback(
      async (text: string, id: string) => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            throw new Error('clipboard unavailable');
          }
          setCopiedId(id);
          window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
          showNotice('Kod preset disalin ke clipboard.', true);
        } catch {
          setBhhCodeText(text);
          window.setTimeout(() => {
            bhhCodeTextareaRef.current?.select();
          }, 0);
          showNotice('Salin manual dari kotak kod di bawah.', false);
        }
      },
      [showNotice]
    );

    const triggerZoneByKey = useCallback(
      (zone: string) => {
        onTriggerImpulse(zone as TapJiggleZone);
      },
      [onTriggerImpulse]
    );

    // Soft Body Physics Callbacks
    const applyBhhBuiltInPreset = useCallback(
      (presetId: BhhUnifiedPresetId) => {
        setBhhActiveCustomId(null);
        const cur = bhhCfgRef.current;
        onBhhPhysicsChange(createBhhUnifiedPresetConfig(presetId, cur.parts, cur.enabled));
      },
      [onBhhPhysicsChange]
    );

    const handleResetBhh = useCallback(() => {
      setBhhActiveCustomId(null);
      const cur = bhhCfgRef.current;
      onBhhPhysicsChange({
        ...DEFAULT_BHH_JIGGLE_CONFIG,
        enabled: cur.enabled,
        parts: cloneBhhPartOverrides(DEFAULT_BHH_PART_OVERRIDES),
      });
      showNotice('Semua nilai Soft Body Physics & suis anggota dipulihkan ke tetapan asal.', true);
    }, [onBhhPhysicsChange, showNotice]);

    const updateBhhPropByKey = useCallback(
      (key: string, val: number) => {
        const def = BHH_PROPERTY_MAP[key];
        if (!def) return;
        onBhhPhysicsChange(applyBhhMergedPropertyChange(bhhCfgRef.current, def, val));
      },
      [onBhhPhysicsChange]
    );

    const updateBhhZoneByKey = useCallback(
      (partKey: string, val: number) => {
        const zone = BHH_ZONE_MAP[partKey];
        if (!zone) return;
        onBhhPhysicsChange(applyBhhBodyZoneValueChange(bhhCfgRef.current, zone, val));
      },
      [onBhhPhysicsChange]
    );

    const toggleBhhPartEnabled = useCallback(
      (partKey: ZZZPartKey) => {
        const parts = cloneBhhPartOverrides(bhhCfgRef.current.parts);
        parts[partKey] = {
          ...parts[partKey],
          enabled: !parts[partKey].enabled,
        };
        onBhhPhysicsChange({ ...bhhCfgRef.current, parts });
      },
      [onBhhPhysicsChange]
    );

    const setAllBhhPartsEnabled = useCallback(
      (enabled: boolean, bodyOnly = false) => {
        const parts = cloneBhhPartOverrides(bhhCfgRef.current.parts);
        (Object.keys(parts) as ZZZPartKey[]).forEach((k) => {
          const isBody = k === 'boobs' || k === 'ass' || k === 'thighs' || k === 'belly';
          parts[k] = {
            ...parts[k],
            enabled: bodyOnly ? isBody : enabled,
          };
        });
        onBhhPhysicsChange({ ...bhhCfgRef.current, parts });
      },
      [onBhhPhysicsChange]
    );

    const resetAllBhhParts = useCallback(() => {
      onBhhPhysicsChange({
        ...bhhCfgRef.current,
        parts: cloneBhhPartOverrides(DEFAULT_BHH_PART_OVERRIDES),
      });
    }, [onBhhPhysicsChange]);

    const handleSaveNewBhhCustomPreset = useCallback(
      (overrideBaseId?: BhhUnifiedPresetId) => {
        const cur = bhhCfgRef.current;
        const baseCfg = overrideBaseId
          ? createBhhUnifiedPresetConfig(overrideBaseId, cur.parts, true)
          : cur;
        const baseLabel = BHH_UNIFIED_PRESETS[baseCfg.presetId]?.label || 'Soft Body Physics';
        const cleanName =
          bhhPresetName.trim().slice(0, 48) ||
          `${baseLabel} #${bhhCustomPresets.length + 1}`;
        const id = `sbp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const entry: BhhUnifiedCustomPreset = {
          id,
          name: cleanName,
          basedOn: baseCfg.presetId,
          config: { ...baseCfg, parts: cloneBhhPartOverrides(baseCfg.parts) },
          createdAt: Date.now(),
        };
        onBhhCustomPresetsChange([entry, ...bhhCustomPresets]);
        setBhhActiveCustomId(id);
        setBhhPresetName('');
        showNotice(`Preset Soft Body "${cleanName}" berjaya disimpan!`, true);
      },
      [bhhCustomPresets, bhhPresetName, onBhhCustomPresetsChange, showNotice]
    );

    const handleApplyBhhCustom = useCallback(
      (item: BhhUnifiedCustomPreset) => {
        setBhhActiveCustomId(item.id);
        onBhhPhysicsChange({
          ...item.config,
          parts: cloneBhhPartOverrides(item.config.parts),
        });
        showNotice(`Preset Soft Body "${item.name}" sedang digunakan.`, true);
      },
      [onBhhPhysicsChange, showNotice]
    );

    const handleUpdateBhhCustom = useCallback(
      (id: string) => {
        const cur = bhhCfgRef.current;
        const next = bhhCustomPresets.map((item) =>
          item.id === id
            ? {
                ...item,
                basedOn: cur.presetId,
                config: { ...cur, parts: cloneBhhPartOverrides(cur.parts) },
              }
            : item
        );
        onBhhCustomPresetsChange(next);
        showNotice('Preset Soft Body dikemas kini dengan nilai terkini!', true);
      },
      [bhhCustomPresets, onBhhCustomPresetsChange, showNotice]
    );

    const handleDeleteBhhCustom = useCallback(
      (id: string) => {
        onBhhCustomPresetsChange(bhhCustomPresets.filter((item) => item.id !== id));
        if (bhhActiveCustomId === id) setBhhActiveCustomId(null);
      },
      [bhhActiveCustomId, bhhCustomPresets, onBhhCustomPresetsChange]
    );

    const handleCopyBhhCode = useCallback(async () => {
      const code = exportBhhUnifiedPresetCode(bhhCfgRef.current, bhhPresetName.trim() || undefined);
      setBhhCodeText(code);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(code);
          setCopiedId('sbp_current');
          setTimeout(() => setCopiedId((prev) => (prev === 'sbp_current' ? null : prev)), 1800);
          showNotice('Kod Soft Body Physics dah disalin!', true);
          return;
        }
      } catch {
        // Fallback
      }
      showNotice('Kod diletak dalam kotak di bawah — tekan & tahan untuk Salin.', true);
      setTimeout(() => bhhCodeTextareaRef.current?.select(), 50);
    }, [bhhPresetName, showNotice]);

    const handlePasteBhhFromClipboard = useCallback(async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const text = await navigator.clipboard.readText();
          if (text.trim()) {
            setBhhCodeText(text.trim());
            showNotice('Kod ditampal! Tekan "Guna Kod" untuk aktifkan.', true);
            return;
          }
        }
      } catch {
        // Fallback
      }
      bhhCodeTextareaRef.current?.focus();
      showNotice('Tekan dalam kotak & Tampal (Paste) kod preset Soft Body Physics.', true);
    }, [showNotice]);

    const handleApplyBhhCode = useCallback(
      (saveAlso: boolean) => {
        try {
          const { config, name } = parseBhhUnifiedPresetCode(bhhCodeText, bhhCfgRef.current);
          onBhhPhysicsChange(config);
          setBhhActiveCustomId(null);
          if (saveAlso) {
            const cleanName =
              name || bhhPresetName.trim() || `Soft Body Import #${bhhCustomPresets.length + 1}`;
            const id = `sbp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const entry: BhhUnifiedCustomPreset = {
              id,
              name: cleanName,
              basedOn: config.presetId,
              config: { ...config, parts: cloneBhhPartOverrides(config.parts) },
              createdAt: Date.now(),
            };
            onBhhCustomPresetsChange([entry, ...bhhCustomPresets]);
            setBhhActiveCustomId(id);
            showNotice(`Kod Soft Body digunakan & disimpan sebagai "${cleanName}"!`, true);
          } else {
            showNotice('Kod preset Soft Body Physics berjaya diterapkan!', true);
          }
        } catch (err) {
          showNotice(err instanceof Error ? err.message : 'Kod preset Soft Body tidak sah.', false);
        }
      },
      [bhhCodeText, bhhCustomPresets, bhhPresetName, onBhhCustomPresetsChange, onBhhPhysicsChange, showNotice]
    );

    const bhhActivePartCount = BHH_BODY_ZONE_CONTROLS.filter(
      (z) => bhhPhysics.parts?.[z.partKey]?.enabled ?? true
    ).length;
    const savedTimeStr = new Date(vaultUpdatedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    return (
      <div className="space-y-3">
        {/* Update-Proof Real-Time Vault Protection Banner */}
        <div className="bw-metallic rounded-xl p-2.5 space-y-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 text-white shrink-0" />
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold text-white truncate">
                Peti Simpanan Selamat Aktif
              </div>
              <div className="text-[9.5px] text-zinc-400 truncate">
                Disimpan dua lapis dalam Storage + IndexedDB (<span className="font-mono-tabular font-bold red-glow-text">{savedTimeStr}</span>) — selamat walaupun aplikasi dikemas kini
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onExportVaultBackup}
              className="min-h-[26px] px-2 rounded-lg border border-white/25 bg-zinc-950 text-zinc-100 hover:border-white/50 text-[9.5px] font-semibold flex items-center justify-center gap-1 transition-colors"
            >
              <Download className="w-2.5 h-2.5" />
              <span>Simpan Fail (.json)</span>
            </button>
            <button
              onClick={() => backupInputRef.current?.click()}
              className="min-h-[26px] px-2 rounded-lg border border-white/25 bg-zinc-950 text-zinc-100 hover:border-white/50 text-[9.5px] font-semibold flex items-center justify-center gap-1 transition-colors"
            >
              <Upload className="w-2.5 h-2.5" />
              <span>Muat Fail (.json)</span>
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  await onImportVaultBackup(file);
                  showNotice('Sandaran peti simpanan fizik berjaya dipulihkan!', true);
                } catch (err) {
                  showNotice(err instanceof Error ? err.message : 'Gagal memuat fail sandaran.', false);
                }
              }}
            />
          </div>
        </div>

        {/* Offline MIT Open-Source Source Code Extractor for Soft Body Physics */}
        {onDownloadOpenSourcePhysicsZip && (
          <div className="bw-metallic rounded-xl p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Code2 className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="text-[10.5px] font-bold text-white truncate">
                  Muat Turun Kod Sumber (Luar Talian)
                </span>
              </div>
              <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded border border-white/25 bg-black/60 text-zinc-200 shrink-0">
                MIT
              </span>
            </div>
            <div className="text-[9.5px] text-zinc-400 leading-snug">
              Simpan kod sumber penuh Soft Body Physics, semua kawalan UI &amp; preset anda dalam satu fail <span className="text-zinc-200 font-semibold">.ZIP</span>.
            </div>
            <button
              onClick={onDownloadOpenSourcePhysicsZip}
              className="min-h-[30px] w-full px-2.5 rounded-lg bg-white text-black border border-white hover:bg-zinc-200 active:scale-[0.99] text-[10px] font-bold flex items-center justify-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Muat Turun Kod Fizik (.ZIP)</span>
            </button>
          </div>
        )}

            {/* Soft Body Physics Master Control */}
            <div className="bw-metallic rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-white shrink-0" />
                    <span className="truncate">Soft Body Physics</span>
                  </div>
                  <div className="text-[10px] text-zinc-400 leading-snug">
                    Enjin tunggal dioptimumkan — 77 parameter, BodyColliderWorld anti-clipping, 4 preset &amp; 8 zon badan.
                  </div>
                </div>
                <button
                  onClick={() =>
                    onBhhPhysicsChange({
                      ...bhhPhysics,
                      enabled: !bhhPhysics.enabled,
                    })
                  }
                  className={`shrink-0 min-h-[28px] px-3 rounded-lg text-[11px] font-bold border transition-colors ${
                    bhhPhysics.enabled
                      ? 'bg-white text-black border-white shadow'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-700'
                  }`}
                >
                  {bhhPhysics.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={onTogglePhysicsFrozen}
                  className={`flex-1 min-h-[26px] px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                    physicsFrozen
                      ? 'border-white bg-white text-black'
                      : 'border-white/25 bg-zinc-950 text-zinc-200 hover:border-white/50'
                  }`}
                >
                  {physicsFrozen ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  <span>{physicsFrozen ? 'Beku Aktif' : 'Bekukan Fizik'}</span>
                </button>
                <button
                  onClick={onToggleLock}
                  className={`flex-1 min-h-[26px] px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                    locked
                      ? 'border-white/30 bg-zinc-950 text-zinc-300'
                      : 'border-white bg-zinc-800 text-white'
                  }`}
                >
                  {locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  <span>{locked ? 'Slider Dikunci' : 'Slider Terbuka'}</span>
                </button>
                <button
                  onClick={handleResetBhh}
                  className="shrink-0 min-h-[26px] px-2 rounded-lg border border-white/25 bg-zinc-950 text-zinc-200 hover:border-white/60 text-[10px] font-semibold flex items-center gap-1"
                  title="Pulihkan nilai asal Soft Body Physics"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => onTriggerImpulse('chest')}
                    className="min-h-[28px] px-1 rounded-lg bg-zinc-900 border border-white/25 text-zinc-100 hover:bg-white hover:text-black text-[9.5px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap active:scale-95 transition-colors"
                  >
                    <Zap className="w-2.5 h-2.5 shrink-0" />
                    <span>Uji Dada</span>
                  </button>
                  <button
                    onClick={() => onTriggerImpulse('hips')}
                    className="min-h-[28px] px-1 rounded-lg bg-zinc-900 border border-white/25 text-zinc-100 hover:bg-white hover:text-black text-[9.5px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap active:scale-95 transition-colors"
                  >
                    <Zap className="w-2.5 h-2.5 shrink-0" />
                    <span>Uji Punggung</span>
                  </button>
                  <button
                    onClick={() => onTriggerImpulse('all')}
                    className="min-h-[28px] px-1 rounded-lg bg-zinc-900 border border-white/25 text-zinc-100 hover:bg-white hover:text-black text-[9.5px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap active:scale-95 transition-colors"
                  >
                    <Zap className="w-2.5 h-2.5 shrink-0" />
                    <span>Uji Semua</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => onTriggerImpulse('hair')}
                    className="min-h-[26px] px-1 rounded-lg bg-zinc-950 border border-white/20 text-zinc-200 hover:bg-white hover:text-black text-[9px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap active:scale-95 transition-colors"
                  >
                    <Zap className="w-2.5 h-2.5 shrink-0" />
                    <span>Uji Rambut</span>
                  </button>
                  <button
                    onClick={() => onTriggerImpulse('thigh_l')}
                    className="min-h-[26px] px-1 rounded-lg bg-zinc-950 border border-white/20 text-zinc-200 hover:bg-white hover:text-black text-[9px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap active:scale-95 transition-colors"
                  >
                    <Zap className="w-2.5 h-2.5 shrink-0" />
                    <span>Uji Peha</span>
                  </button>
                  <button
                    onClick={() => onTriggerImpulse('skirt')}
                    className="min-h-[26px] px-1 rounded-lg bg-zinc-950 border border-white/20 text-zinc-200 hover:bg-white hover:text-black text-[9px] font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap active:scale-95 transition-colors"
                  >
                    <Zap className="w-2.5 h-2.5 shrink-0" />
                    <span>Uji Skirt</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Built-In Soft Body Presets */}
            <div className="bw-metallic rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-[11.5px] font-bold text-white">
                    Preset Soft Body Physics (<span className="font-mono-tabular red-glow-text">{BHH_UNIFIED_PRESET_ORDER.length}</span> Gaya Asal)
                  </span>
                  <div className="text-[10px] text-zinc-400 leading-snug">
                    Preset rasmi Soft Body Physics dengan penalaan anti-clipping.
                  </div>
                </div>
                <button
                  onClick={() => applyBhhBuiltInPreset(bhhPhysics.presetId || 'natural_balance')}
                  className="shrink-0 min-h-[24px] px-2 rounded-lg bg-zinc-950 border border-white/25 text-zinc-200 hover:border-white/60 text-[10px] font-semibold flex items-center gap-1"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Asal</span>
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                {BHH_UNIFIED_PRESET_ORDER.map((id) => {
                  const active = !bhhActiveCustomId && bhhPhysics.presetId === id;
                  const info = BHH_UNIFIED_PRESETS[id];
                  return (
                    <div
                      key={id}
                      className={`w-full rounded-lg border px-2.5 py-2 transition-colors space-y-1 ${
                        active
                          ? 'border-white bg-white/10'
                          : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => applyBhhBuiltInPreset(id)}
                          className="flex-1 text-left min-w-0 bg-transparent"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`text-[11px] font-bold ${active ? 'text-white' : 'text-zinc-200'}`}>
                              {info.label}
                            </span>
                            <span className="text-[8.5px] font-mono-tabular px-1.5 py-0.5 rounded border border-white/20 text-zinc-300 bg-black/40">
                              {info.tag}
                            </span>
                            {active && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white text-black">
                                Aktif
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-zinc-400 leading-snug mt-0.5">{info.summary}</div>
                        </button>
                        <button
                          onClick={() => handleSaveNewBhhCustomPreset(id)}
                          title={`Salin ${info.label} ke preset saya`}
                          className="shrink-0 min-h-[24px] px-2 rounded-lg border border-white/30 bg-zinc-900 text-zinc-100 hover:bg-white hover:text-black text-[9.5px] font-semibold flex items-center gap-0.5 transition-colors"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          <span>Salin</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom Soft Body Presets */}
            <div className="bw-metallic rounded-xl p-2.5 space-y-2">
              <div>
                <div className="text-[11.5px] font-bold text-white">
                  Preset Simpanan (<span className="font-mono-tabular red-glow-text">{bhhCustomPresets.length}</span>)
                </div>
                <div className="text-[10px] text-zinc-400 leading-snug">
                  Simpan talaan khas Soft Body Physics anda di sini.
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={bhhPresetName}
                  onChange={(e) => setBhhPresetName(e.target.value)}
                  placeholder="Nama (contoh: Soft Studio)"
                  className="select-text flex-1 min-w-0 h-7 px-2 rounded-lg border border-zinc-700 bg-zinc-950 text-[10.5px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-white"
                />
                <button
                  onClick={() => handleSaveNewBhhCustomPreset()}
                  className="shrink-0 min-h-[28px] px-2.5 rounded-lg border border-white bg-white text-black hover:bg-zinc-200 text-[10.5px] font-semibold flex items-center gap-1"
                >
                  <Save className="w-3 h-3" />
                  <span>Simpan</span>
                </button>
              </div>

              {bhhCustomPresets.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  {bhhCustomPresets.map((item) => {
                    const isSelected = bhhActiveCustomId === item.id;
                    const baseLabel = BHH_UNIFIED_PRESETS[item.basedOn]?.label || 'Soft Body Physics';
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border px-2 py-1.5 space-y-1.5 ${
                          isSelected ? 'border-white bg-white/10' : 'border-zinc-800 bg-zinc-950/70'
                        }`}
                      >
                        <button
                          onClick={() => handleApplyBhhCustom(item)}
                          className="w-full text-left min-w-0 bg-transparent"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[11px] font-bold truncate ${isSelected ? 'text-white' : 'text-zinc-200'}`}>
                              {item.name}
                            </span>
                            {isSelected && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white text-black shrink-0">
                                Aktif
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] text-zinc-400">
                            {baseLabel} · Utama <span className="font-mono-tabular font-bold red-glow-text">{item.config.masterStrength.toFixed(2)}x</span> · Dada <span className="font-mono-tabular font-bold red-glow-text">{item.config.chestBounce.toFixed(2)}x</span> · Glute <span className="font-mono-tabular font-bold red-glow-text">{item.config.gluteBounce.toFixed(2)}x</span>
                          </div>
                        </button>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            onClick={() => handleUpdateBhhCustom(item.id)}
                            className="min-h-[24px] px-1.5 rounded-lg border border-white/25 bg-zinc-900 text-zinc-200 hover:border-white/60 text-[9.5px] font-semibold"
                          >
                            Ganti Nilai
                          </button>
                          <button
                            onClick={() => copyTextToClipboard(exportBhhUnifiedPresetCode(item.config, item.name), item.id)}
                            className="min-h-[24px] px-1.5 rounded-lg border border-white/25 bg-zinc-900 text-zinc-200 hover:border-white/60 text-[9.5px] font-semibold flex items-center justify-center gap-1"
                          >
                            {copiedId === item.id ? <Check className="w-2.5 h-2.5" /> : <ClipboardCopy className="w-2.5 h-2.5" />}
                            <span>{copiedId === item.id ? 'Disalin' : 'Salin Kod'}</span>
                          </button>
                          <button
                            onClick={() => handleDeleteBhhCustom(item.id)}
                            className="min-h-[24px] px-1.5 rounded-lg border border-white/20 bg-zinc-950 text-zinc-200 hover:border-red-500/70 text-[9.5px] font-semibold flex items-center justify-center gap-1"
                          >
                            <Trash2 className="w-2.5 h-2.5 red-glow-icon" />
                            <span>Padam</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Copy & Paste Preset Codes */}
            <div className="bw-metallic rounded-xl p-2.5 space-y-2">
              <div>
                <div className="text-[11.5px] font-bold text-white">Salin / Tampal Kod Preset Soft Body Physics</div>
                <div className="text-[10px] text-zinc-400 leading-snug">
                  Kongsi atau import semua 77 parameter Soft Body Physics dalam satu kod JSON.
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={handleCopyBhhCode}
                  className="min-h-[28px] px-2 rounded-lg border border-white/30 bg-zinc-900 text-white hover:bg-white hover:text-black text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors"
                >
                  {copiedId === 'sbp_current' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                  <span>{copiedId === 'sbp_current' ? 'Kod Disalin!' : 'Salin Kod Semasa'}</span>
                </button>
                <button
                  onClick={handlePasteBhhFromClipboard}
                  className="min-h-[28px] px-2 rounded-lg border border-white/25 bg-zinc-950 text-zinc-200 hover:border-white/60 text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  <span>Tampal Kod</span>
                </button>
              </div>

              <textarea
                ref={bhhCodeTextareaRef}
                rows={3}
                value={bhhCodeText}
                onChange={(e) => setBhhCodeText(e.target.value)}
                placeholder="Tampal kod JSON Soft Body Physics di sini..."
                className="select-text w-full p-2 rounded-lg border border-zinc-700 bg-zinc-950 font-mono-tabular text-[10px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white resize-y"
              />

              <div className="grid grid-cols-3 gap-1">
                <button
                  onClick={() => handleApplyBhhCode(false)}
                  className="min-h-[26px] px-1 rounded-lg border border-white/35 bg-zinc-900 text-white hover:bg-white hover:text-black text-[9.5px] font-semibold whitespace-nowrap transition-colors"
                >
                  Guna Kod
                </button>
                <button
                  onClick={() => handleApplyBhhCode(true)}
                  className="min-h-[26px] px-1 rounded-lg border border-white bg-white text-black hover:bg-zinc-200 text-[9.5px] font-semibold whitespace-nowrap transition-colors"
                >
                  Guna + Simpan
                </button>
                <button
                  onClick={() => {
                    setBhhCodeText('');
                    setBhhNotice(null);
                  }}
                  className="min-h-[26px] px-1 rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-white/40 text-[9.5px] font-semibold whitespace-nowrap transition-colors"
                >
                  Kosongkan
                </button>
              </div>

              {bhhNotice && (
                <div
                  className={`text-[10px] px-2 py-1 rounded-lg border leading-snug ${
                    bhhNotice.ok
                      ? 'border-white/45 bg-white/10 text-white'
                      : 'border-white/25 bg-zinc-950 text-zinc-300'
                  }`}
                >
                  {bhhNotice.text}
                </div>
              )}
            </div>

            {/* Engine 3 Grouped Properties (Collapsible Accordions) */}
            {BHH_UNIFIED_PROPERTY_GROUPS.map((grp) => {
              const isOpen = bhhOpenGroups[grp.id] ?? Boolean(grp.defaultOpen);
              return (
                <div
                  key={grp.id}
                  className={`bw-metallic rounded-xl p-2.5 space-y-2 ${locked ? 'opacity-85' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setBhhOpenGroups((prev) => ({ ...prev, [grp.id]: !isOpen }))
                    }
                    className="w-full flex items-center justify-between gap-2 text-left bg-transparent"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold text-white">{grp.title}</div>
                      <div className="text-[10px] text-zinc-400 leading-snug">{grp.subtitle}</div>
                    </div>
                    <span className="shrink-0 text-[9px] font-mono-tabular px-1.5 py-0.5 rounded border border-white/25 bg-zinc-950 text-zinc-200">
                      {isOpen ? 'TUTUP' : 'BUKA'}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="flex flex-col gap-3 pt-1">
                      {grp.items.map((prop) => {
                        const rawVal = bhhPhysics[prop.key];
                        const defaultVal = DEFAULT_BHH_JIGGLE_CONFIG[prop.key];
                        return (
                          <SliderRow
                            key={prop.key}
                            propKey={prop.key}
                            label={prop.label}
                            description={prop.description}
                            value={typeof rawVal === 'number' ? rawVal : defaultVal}
                            defaultValue={defaultVal}
                            min={prop.min}
                            max={prop.max}
                            step={prop.step}
                            unit={prop.unit}
                            locked={locked}
                            testLabel="Uji"
                            testZone={prop.testZone}
                            onTestZone={triggerZoneByKey}
                            onChangeKey={updateBhhPropByKey}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Per-Body-Zone Controls (8 Zones) */}
            <div className="bw-metallic rounded-xl p-2.5 space-y-2">
              <div>
                <div className="text-[11.5px] font-bold text-white">
                  Zon Anggota Badan (<span className="font-mono-tabular red-glow-text">{bhhActivePartCount}/{BHH_BODY_ZONE_CONTROLS.length}</span> Aktif)
                </div>
                <div className="text-[10px] text-zinc-400 leading-snug">
                  Kawal kekuatan dan suis ON/OFF setiap zon Soft Body Physics secara berasingan.
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setAllBhhPartsEnabled(true, false)}
                  className="min-h-[26px] px-2 rounded-lg border border-white/30 bg-zinc-900 text-zinc-100 hover:bg-white hover:text-black text-[10px] font-semibold transition-colors"
                >
                  Hidupkan Semua
                </button>
                <button
                  onClick={() => setAllBhhPartsEnabled(true, true)}
                  className="min-h-[26px] px-2 rounded-lg border border-white/30 bg-zinc-900 text-zinc-100 hover:bg-white hover:text-black text-[10px] font-semibold transition-colors"
                >
                  Badan Sahaja
                </button>
                <button
                  onClick={() => setAllBhhPartsEnabled(false, false)}
                  className="min-h-[26px] px-2 rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-white/40 text-[10px] font-semibold transition-colors"
                >
                  Matikan Semua
                </button>
                <button
                  onClick={resetAllBhhParts}
                  className="min-h-[26px] px-2 rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-white/40 text-[10px] font-semibold transition-colors"
                >
                  Set Semula Zon
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {BHH_BODY_ZONE_CONTROLS.map((zone) => {
                  const ov = bhhPhysics.parts?.[zone.partKey] ?? DEFAULT_BHH_PART_OVERRIDES[zone.partKey];
                  const val = bhhPhysics[zone.valueKey];
                  const defVal = DEFAULT_BHH_JIGGLE_CONFIG[zone.valueKey];
                  const bellyBreathingAlive =
                    zone.partKey === 'belly' && !ov.enabled && (bhhPhysics.bellyBreathDepth ?? 0) > 0.02;
                  return (
                    <div
                      key={zone.partKey}
                      className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                        ov.enabled
                          ? 'border-white/35 bg-zinc-900/70'
                          : 'border-zinc-800 bg-zinc-950/60 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-white">{zone.label}</div>
                          <div className="text-[10px] text-zinc-400 leading-snug">{zone.description}</div>
                          {bellyBreathingAlive && (
                            <div className="text-[9.5px] font-semibold text-zinc-200 mt-0.5">
                              Jiggle Perut: MATI · Efek Nafas Tetap Aktif
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => onTriggerImpulse(zone.testZone)}
                            className="min-h-[24px] px-2 rounded-md border border-white/25 bg-zinc-950 text-zinc-100 hover:bg-white hover:text-black text-[10px] font-semibold transition-colors"
                          >
                            Uji
                          </button>
                          <button
                            onClick={() => toggleBhhPartEnabled(zone.partKey)}
                            className={`min-h-[24px] px-2 rounded-md border text-[10px] font-semibold transition-colors ${
                              ov.enabled
                                ? 'bg-white text-black border-white'
                                : 'bg-zinc-950 text-zinc-400 border-zinc-700'
                            }`}
                          >
                            {ov.enabled ? 'AKTIF' : 'MATI'}
                          </button>
                        </div>
                      </div>

                      {ov.enabled && (
                        <SliderRow
                          propKey={zone.partKey}
                          label={zone.label}
                          description={zone.description}
                          value={typeof val === 'number' ? val : defVal}
                          defaultValue={defVal}
                          min={zone.min}
                          max={zone.max}
                          step={zone.step}
                          unit={zone.unit}
                          locked={locked}
                          testLabel="Uji"
                          testZone={zone.testZone}
                          onTestZone={triggerZoneByKey}
                          onChangeKey={updateBhhZoneByKey}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
      </div>
    );
  }
);
