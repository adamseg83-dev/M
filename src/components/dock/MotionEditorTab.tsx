import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Clipboard, Copy, Download, Layers, Plus, RotateCcw, Scissors } from 'lucide-react';
import { ParsedVMD } from '../../types';
import {
  combineVMDClips,
  MotionTrackFilter,
  serializeVMDToBinary,
  sliceVMDRange,
} from '../../mmd/VMDParser';
import { SliderRow } from './SliderRow';

export interface MotionEditorTabProps {
  activeVMD: ParsedVMD | null;
  onApplyEditedVMD: (vmd: ParsedVMD) => void;
  onClearVMD: () => void;
  smoothMotionEnabled: boolean;
  smoothMotionStrength: number;
  onSmoothMotionChange: (enabled: boolean, strength: number) => void;
}

const TRACK_FILTERS: { id: MotionTrackFilter; label: string }[] = [
  { id: 'all', label: 'All Tracks' },
  { id: 'upper_body', label: 'Upper Body' },
  { id: 'lower_body', label: 'Lower Body' },
  { id: 'arms', label: 'Arms Only' },
  { id: 'legs', label: 'Legs Only' },
  { id: 'head_morphs', label: 'Head & Face' },
];

export const MotionEditorTab: React.FC<MotionEditorTabProps> = React.memo(
  ({
    activeVMD,
    onApplyEditedVMD,
    onClearVMD,
    smoothMotionEnabled,
    smoothMotionStrength,
    onSmoothMotionChange,
  }) => {
    const duration = Math.max(0.5, activeVMD?.duration || 8.0);
    const [trimStart, setTrimStart] = useState(0);
    const [trimEnd, setTrimEnd] = useState(duration);
    const [insertAt, setInsertAt] = useState(0);
    const [trackFilter, setTrackFilter] = useState<MotionTrackFilter>('all');
    const [clipClipboard, setClipClipboard] = useState<ParsedVMD | null>(null);
    const [originalSnapshot, setOriginalSnapshot] = useState<ParsedVMD | null>(null);
    const [statusMsg, setStatusMsg] = useState('');
    const [guideOpen, setGuideOpen] = useState(true);

    useEffect(() => {
      if (activeVMD) {
        setTrimStart(0);
        setTrimEnd(Number(activeVMD.duration.toFixed(2)));
        setInsertAt(0);
        if (!activeVMD.id.startsWith('vmd_slice_') && !activeVMD.id.startsWith('vmd_mix_')) {
          setOriginalSnapshot(activeVMD);
        }
      }
    }, [activeVMD]);

    const handleCopyClipToBuffer = () => {
      if (!activeVMD) return;
      const sliced = sliceVMDRange(activeVMD, trimStart, trimEnd, trackFilter);
      setClipClipboard(sliced);
      setStatusMsg(
        `Copied "${sliced.name}" (${sliced.boneFrames.size} bones, ${sliced.duration.toFixed(2)}s) into clipboard!`
      );
    };

    const handleApplyTrimLive = () => {
      if (!activeVMD) return;
      const sliced = sliceVMDRange(activeVMD, trimStart, trimEnd, trackFilter);
      onApplyEditedVMD(sliced);
      setStatusMsg(`Trimmed live timeline to ${sliced.duration.toFixed(2)}s (${trackFilter}).`);
    };

    const handlePasteCombine = (mode: 'append' | 'layer' | 'insert_at') => {
      if (!activeVMD || !clipClipboard) return;
      const mixed = combineVMDClips(activeVMD, clipClipboard, mode, insertAt);
      onApplyEditedVMD(mixed);
      setStatusMsg(
        mode === 'append'
          ? `Appended clipboard clip after end -> total ${mixed.duration.toFixed(2)}s.`
          : mode === 'layer'
            ? `Layered clipboard tracks over active motion cleanly.`
            : `Inserted clipboard clip at ${insertAt.toFixed(2)}s -> total ${mixed.duration.toFixed(2)}s.`
      );
    };

    const handleRevertOriginal = () => {
      if (!originalSnapshot) return;
      onApplyEditedVMD(originalSnapshot);
      setStatusMsg(`Restored original motion "${originalSnapshot.name}".`);
    };

    const handleExportBinaryVMD = () => {
      const target = activeVMD || clipClipboard;
      if (!target) return;
      const binaryBuffer = serializeVMDToBinary(target);
      const blob = new Blob([binaryBuffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const safeName = (target.name || 'custom_motion').replace(/[^a-z0-9_\-.]+/gi, '_');
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName.endsWith('.vmd') ? safeName : `${safeName}.vmd`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatusMsg(
        `Exported binary VMD (${(binaryBuffer.byteLength / 1024).toFixed(1)} KB): ${a.download}`
      );
    };

    return (
      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between pb-1.5 border-b border-white/20 gap-1">
          <div className="min-w-0">
            <h3 className="metallic-title-plate font-bold neon-cyan uppercase tracking-wider text-[10.5px]">
              VMD Motion Editor
            </h3>
            <p className="text-[9.5px] neon-ui opacity-75 mt-1">
              Cut time ranges or body parts, paste/combine clips, and export real .vmd binary files
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setGuideOpen((v) => !v)}
              className={`min-h-[22px] px-2 rounded border text-[9.5px] font-semibold flex items-center gap-1 transition-colors ${
                guideOpen
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/35 bg-[#0d1016] neon-ui hover:border-white'
              }`}
            >
              <BookOpen className="w-2.5 h-2.5" />
              <span>Guide</span>
              {guideOpen ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
            </button>
            {activeVMD && (
              <button
                onClick={onClearVMD}
                className="min-h-[22px] px-2 rounded border border-white/45 bg-[#0d1016] hover:border-white neon-cyan text-[9.5px] font-semibold"
              >
                Unload
              </button>
            )}
          </div>
        </div>

        {/* Fake 60fps 3D Spline Interpolation (Zero AI Frame-Gen Lag!) */}
        <div className="bw-metallic rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold text-white">
                Lancar 60fps (Anime Fake 60fps)
              </div>
              <div className="text-[9.5px] text-zinc-400 leading-snug">
                Licinkan tarian VMD 30fps terus pada lengkung tulang 3D — rasa macam edit anime 60fps (Twixtor) tanpa berat atau kabur di telefon.
              </div>
            </div>
            <button
              onClick={() => onSmoothMotionChange(!smoothMotionEnabled, smoothMotionStrength)}
              className={`shrink-0 min-h-[26px] px-2.5 rounded-lg text-[10px] font-bold border transition-colors ${
                smoothMotionEnabled
                  ? 'bg-white text-black border-white'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-700'
              }`}
            >
              {smoothMotionEnabled ? 'AKTIF' : 'MATI'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {[
              { label: 'Asal 30fps', enabled: false, val: 0 },
              { label: 'Lancar 60fps', enabled: true, val: 1.0 },
              { label: 'Cair Twixtor', enabled: true, val: 1.65 },
            ].map((preset) => {
              const active =
                preset.enabled === smoothMotionEnabled &&
                (!preset.enabled || Math.abs(smoothMotionStrength - preset.val) < 0.08);
              return (
                <button
                  key={preset.label}
                  onClick={() => onSmoothMotionChange(preset.enabled, preset.val || 1.0)}
                  className={`min-h-[24px] px-1 rounded-lg border text-[9.5px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-black border-white'
                      : 'bg-zinc-950 text-zinc-200 border-white/20 hover:border-white/50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {smoothMotionEnabled && (
            <SliderRow
              label="Tahap Kelicinan"
              description="Contoh: 0.6x = tajam & sedikit licin, 1.0x = gaya anime 60fps, 1.7x–2.0x = sangat cair macam Twixtor."
              value={smoothMotionStrength}
              defaultValue={1.0}
              min={0.1}
              max={2.0}
              step={0.05}
              unit="x"
              onChange={(v) => onSmoothMotionChange(true, v)}
            />
          )}
        </div>

        {/* Step-by-Step Descriptive How-To Guide */}
        {guideOpen && (
          <div className="bg-[#090b0f]/90 p-2.5 rounded-lg border border-white/30 space-y-1.5 text-[10px] leading-relaxed neon-ui">
            <div className="flex items-center justify-between">
              <span className="metallic-title-plate text-[9.5px] font-bold uppercase tracking-wider">
                <BookOpen className="w-2.5 h-2.5" /> How To Edit &amp; Remix Motions
              </span>
              <button
                onClick={() => setGuideOpen(false)}
                className="text-[9px] neon-cyan underline bg-transparent"
              >
                Hide
              </button>
            </div>
            <div className="space-y-1 text-[9.5px]">
              <div>
                <span className="font-bold text-white">1. Load a Dance First:</span> Open the{' '}
                <span className="font-semibold text-white">Import</span> section and upload a{' '}
                <span className="font-mono">.vmd</span> file or choose a built-in motion like{' '}
                <span className="font-semibold text-white">Model Walk</span>.
              </div>
              <div>
                <span className="font-bold text-white">2. Pick Which Body Parts to Edit:</span> Tap a track button (
                <span className="font-semibold text-white">All Tracks</span>,{' '}
                <span className="font-semibold text-white">Upper Body</span>,{' '}
                <span className="font-semibold text-white">Lower Body</span>,{' '}
                <span className="font-semibold text-white">Arms Only</span>,{' '}
                <span className="font-semibold text-white">Legs Only</span>, or{' '}
                <span className="font-semibold text-white">Head &amp; Face</span>) so only those bones get copied or trimmed.
              </div>
              <div>
                <span className="font-bold text-white">3. Cut or Trim a Time Window:</span> Slide{' '}
                <span className="font-semibold text-white">Cut Start Time</span> and{' '}
                <span className="font-semibold text-white">Cut End Time</span> to frame the move you want. Tap{' '}
                <span className="font-semibold text-white">Cut to Clipboard</span> to copy it without changing the dance, or tap{' '}
                <span className="font-semibold text-white">Trim Active Live</span> to shorten the playing dance right away.
              </div>
              <div>
                <span className="font-bold text-white">4. Combine or Mix Clips:</span> After copying to Clipboard, adjust{' '}
                <span className="font-semibold text-white">Insert / Overlay Time</span> then tap:{' '}
                <span className="font-semibold text-white">Append</span> (adds it onto the end),{' '}
                <span className="font-semibold text-white">Mix Layer</span> (blends e.g. copied arms over current legs), or{' '}
                <span className="font-semibold text-white">Insert @ Time</span> (places the clip at that exact second).
              </div>
              <div>
                <span className="font-bold text-white">5. Undo or Save Your Work:</span> Tap{' '}
                <span className="font-semibold text-white">Revert Original</span> anytime to restore the unmodified dance, or{' '}
                <span className="font-semibold text-white">Export Binary .VMD</span> to download your finished motion file.
              </div>
            </div>
          </div>
        )}

        {!activeVMD ? (
          <div className="p-3 text-center bg-[#090b0f]/80 rounded-lg border border-white/25 neon-ui text-[10.5px]">
            No VMD motion loaded. Load a VMD dance or &quot;Model Walk&quot; in the Import tab first.
          </div>
        ) : (
          <div className="space-y-2">
            {/* Loaded Clip Info & Track Filter */}
            <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="metallic-title-plate font-semibold neon-cyan truncate">{activeVMD.name}</span>
                <span className="font-mono-tabular text-[10px] neon-cyan shrink-0">
                  {activeVMD.duration.toFixed(2)}s · {activeVMD.boneFrames.size}b
                </span>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto studio-hscroll">
                {TRACK_FILTERS.map((tf) => (
                  <button
                    key={tf.id}
                    onClick={() => setTrackFilter(tf.id)}
                    className={`shrink-0 min-h-[22px] px-2 rounded text-[9.5px] font-semibold border transition-colors ${
                      trackFilter === tf.id
                        ? 'border-white bg-zinc-800/90 neon-cyan'
                        : 'border-white/25 bg-[#0d1016] neon-ui'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Cut Range Sliders */}
            <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-2">
              <SliderRow
                label="Cut Start Time"
                description="Metaphor: Left scissor mark — chooses the exact second where your clip starts."
                value={trimStart}
                defaultValue={0}
                min={0}
                max={Math.max(0.25, duration - 0.25)}
                step={0.05}
                unit="s"
                onChange={(v) => setTrimStart(Math.min(v, trimEnd - 0.2))}
              />
              <SliderRow
                label="Cut End Time"
                description="Metaphor: Right scissor mark — chooses where your copied or trimmed clip stops."
                value={trimEnd}
                defaultValue={Number(duration.toFixed(2))}
                min={0.25}
                max={duration}
                step={0.05}
                unit="s"
                rose
                onChange={(v) => setTrimEnd(Math.max(v, trimStart + 0.2))}
              />

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  onClick={handleCopyClipToBuffer}
                  className="min-h-[26px] px-2 rounded bg-[#0d1016] border border-white/55 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Cut to Clipboard
                </button>
                <button
                  onClick={handleApplyTrimLive}
                  className="min-h-[26px] px-2 rounded bg-zinc-800/90 border border-white/65 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1"
                >
                  <Scissors className="w-3 h-3" /> Trim Active Live
                </button>
              </div>
            </div>

            {/* Paste / Combine Clipboard */}
            <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-2">
              <div className="flex items-center justify-between gap-1">
                <span className="metallic-title-plate font-semibold neon-cyan text-[10px] truncate">
                  <Clipboard className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {clipClipboard
                      ? `Clipboard: ${clipClipboard.name} (${clipClipboard.duration.toFixed(1)}s)`
                      : 'Clipboard Empty (Tap "Cut to Clipboard" above)'}
                  </span>
                </span>
              </div>

              {clipClipboard && (
                <>
                  <SliderRow
                    label="Insert / Overlay Time"
                    description="Metaphor: Places the copied dance move at this exact second inside the current timeline."
                    value={insertAt}
                    defaultValue={0}
                    min={0}
                    max={duration}
                    step={0.1}
                    unit="s"
                    onChange={setInsertAt}
                  />
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      onClick={() => handlePasteCombine('append')}
                      className="min-h-[24px] px-1.5 rounded border border-white/50 bg-[#0d1016] hover:border-white neon-cyan text-[9.5px] font-semibold flex items-center justify-center gap-0.5"
                    >
                      <Plus className="w-2.5 h-2.5" /> Append
                    </button>
                    <button
                      onClick={() => handlePasteCombine('layer')}
                      className="min-h-[24px] px-1.5 rounded border border-white/50 bg-[#0d1016] hover:border-white neon-cyan text-[9.5px] font-semibold flex items-center justify-center gap-0.5"
                      title="Mix upper/lower body tracks on top of active dance"
                    >
                      <Layers className="w-2.5 h-2.5" /> Mix Layer
                    </button>
                    <button
                      onClick={() => handlePasteCombine('insert_at')}
                      className="min-h-[24px] px-1.5 rounded border border-white/50 bg-[#0d1016] hover:border-white neon-cyan text-[9.5px] font-semibold"
                    >
                      Insert @{insertAt.toFixed(1)}s
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Export Real Binary VMD & Revert */}
            <div className="grid grid-cols-2 gap-1.5">
              {originalSnapshot && (
                <button
                  onClick={handleRevertOriginal}
                  className="min-h-[28px] px-2 rounded bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Revert Original
                </button>
              )}
              <button
                onClick={handleExportBinaryVMD}
                className={`min-h-[28px] px-2 rounded bg-zinc-800/90 border border-white/65 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1 ${
                  originalSnapshot ? '' : 'col-span-2'
                }`}
              >
                <Download className="w-3 h-3" /> Export Binary .VMD
              </button>
            </div>

            {statusMsg && (
              <div className="text-[9.5px] neon-cyan bg-[#090b0f]/90 border border-white/45 rounded px-2 py-1 break-words">
                {statusMsg}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
