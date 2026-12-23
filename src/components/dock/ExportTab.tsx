import React, { useCallback, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileArchive,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Upload,
  Video,
} from 'lucide-react';
import { VideoExportQuality, ZipArchivePrefix, ZipExportConfig } from '../../types';
import { DEFAULT_ZIP_EXPORT_CONFIG } from '../../mmd/SettingsVault';
import { SliderRow } from './SliderRow';

export interface ExportTabProps {
  exportQuality: VideoExportQuality;
  isRecording: boolean;
  recordingSeconds: number;
  transparentSnapshot: boolean;
  exportStatus: string;
  zipExportConfig: ZipExportConfig;
  onZipExportConfigChange: (next: ZipExportConfig) => void;
  onResetZipExportConfig: () => void;
  onExportQualityChange: (q: VideoExportQuality) => void;
  onToggleRecording: () => void;
  onToggleTransparentSnapshot: () => void;
  onCapturePNG: () => void;
  onDownloadAPKBundle: () => void;
  onDownloadSourceZip: () => void;
  onDownloadShadersPack: () => void;
  onDownloadStagesPack: () => void;
  onSaveAllSettingsNow: () => void;
  onExportSettingsBackup: () => void;
  onImportSettingsBackup: (file: File) => Promise<void>;
}

const VIDEO_PRESETS: { id: VideoExportQuality; label: string }[] = [
  { id: 'hd_1080p_60', label: '1080p 60' },
  { id: 'hd_1080p_30', label: '1080p 30' },
  { id: 'mobile_720p_60', label: '720p 60' },
  { id: 'hd_720p_30', label: '720p 30' },
  { id: 'native_60', label: 'Native 60' },
  { id: 'native_30', label: 'Native 30' },
  { id: 'lite_30', label: 'Lite 30' },
];

const ARCHIVE_PREFIXES: { id: ZipArchivePrefix; label: string }[] = [
  { id: 'mmd-studio', label: 'mmd-studio' },
  { id: 'mmd-mobile', label: 'mmd-mobile' },
  { id: 'mmd-release', label: 'mmd-release' },
  { id: 'mmd-backup', label: 'mmd-backup' },
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const ExportTab: React.FC<ExportTabProps> = React.memo((props) => {
  const {
    exportQuality,
    isRecording,
    recordingSeconds,
    transparentSnapshot,
    exportStatus,
    zipExportConfig,
    onZipExportConfigChange,
    onResetZipExportConfig,
    onExportQualityChange,
    onToggleRecording,
    onToggleTransparentSnapshot,
    onCapturePNG,
    onDownloadAPKBundle,
    onDownloadSourceZip,
    onDownloadShadersPack,
    onDownloadStagesPack,
    onSaveAllSettingsNow,
    onExportSettingsBackup,
    onImportSettingsBackup,
  } = props;

  const settingsInputRef = useRef<HTMLInputElement>(null);
  const [settingsNotice, setSettingsNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [zipOptionsOpen, setZipOptionsOpen] = useState(false);

  const zipRef = useRef(zipExportConfig);
  zipRef.current = zipExportConfig;

  const updateZipField = useCallback(
    <K extends keyof ZipExportConfig>(key: K, val: ZipExportConfig[K]) => {
      onZipExportConfigChange({ ...zipRef.current, [key]: val });
    },
    [onZipExportConfigChange]
  );

  const onCompressionChange = useCallback(
    (v: number) => updateZipField('compressionLevel', Math.round(v)),
    [updateZipField]
  );

  return (
    <div className="flex flex-col gap-2">
      {/* Reworked Video Recorder with All Resolution + 30fps/60fps Presets */}
      <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="metallic-title-plate text-[10.5px] font-semibold neon-cyan">
            <Video className="w-3.5 h-3.5" />
            <span>Video Recorder Presets</span>
          </div>
          <span className="text-[9.5px] font-mono-tabular neon-cyan">
            {VIDEO_PRESETS.find((v) => v.id === exportQuality)?.label ?? '1080p 60'}
          </span>
        </div>
        <p className="text-[9.5px] neon-ui opacity-75 leading-snug">
          Pick video crispness and framerate (30fps for light files, 60fps for ultra-smooth dance capture).
        </p>
        <div className="grid grid-cols-3 gap-1">
          {VIDEO_PRESETS.map((q) => (
            <button
              key={q.id}
              disabled={isRecording}
              onClick={() => onExportQualityChange(q.id)}
              className={`min-h-[24px] px-1 rounded text-[10px] font-semibold border whitespace-nowrap transition-colors ${
                exportQuality === q.id
                  ? 'border-white bg-zinc-800/90 neon-cyan'
                  : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/60'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <button
          onClick={onToggleRecording}
          className={`min-h-[30px] w-full rounded-lg text-[11px] font-semibold border flex items-center justify-center transition-colors ${
            isRecording
              ? 'border-white bg-zinc-800/95 neon-cyan neon-frame-anim'
              : 'border-white/60 bg-[#0d1016] hover:border-white neon-cyan'
          }`}
        >
          {isRecording ? `Stop Recording (${formatTime(recordingSeconds)})` : 'Start Video Record'}
        </button>
      </div>

      {/* PNG Snapshot */}
      <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="metallic-title-plate text-[10.5px] font-semibold neon-cyan">
            <ImageIcon className="w-3.5 h-3.5" />
            <span>High-Res PNG Snapshot</span>
          </div>
          <label className="flex items-center gap-1 text-[10.5px] neon-ui cursor-pointer">
            <input
              type="checkbox"
              checked={transparentSnapshot}
              onChange={onToggleTransparentSnapshot}
              className="accent-white w-3.5 h-3.5"
            />
            <span>Transparent BG</span>
          </label>
        </div>
        <button
          onClick={onCapturePNG}
          className="min-h-[30px] w-full rounded-lg bg-[#0d1016] border border-white/60 hover:border-white neon-cyan text-[11px] font-semibold transition-colors"
        >
          Save PNG Snapshot
        </button>
      </div>

      {/* Save, Export & Import All Studio Settings to Device Storage */}
      <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
        <div className="metallic-title-plate text-[10.5px] font-semibold neon-cyan">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Settings Save &amp; Backup (.json)</span>
        </div>
        <button
          onClick={() => {
            onSaveAllSettingsNow();
            setSettingsNotice({
              text: `Saved all physics, shaders, stage & render settings (${new Date().toLocaleTimeString()}).`,
              ok: true,
            });
          }}
          className="min-h-[28px] w-full px-2 rounded-md bg-zinc-800/90 border border-white/65 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors"
        >
          <Save className="w-3 h-3 shrink-0" />
          <span>Save Changes Now</span>
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => {
              onExportSettingsBackup();
              setSettingsNotice({ text: 'Exported full settings .json to device.', ok: true });
            }}
            className="min-h-[28px] px-1.5 rounded-md bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
          >
            <Download className="w-3 h-3 shrink-0" />
            <span>Export JSON</span>
          </button>
          <button
            onClick={() => settingsInputRef.current?.click()}
            className="min-h-[28px] px-1.5 rounded-md bg-[#0d1016] border border-white/45 hover:border-white neon-cyan text-[10px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
          >
            <Upload className="w-3 h-3 shrink-0" />
            <span>Import JSON</span>
          </button>
          <input
            ref={settingsInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                await onImportSettingsBackup(file);
                setSettingsNotice({ text: `Imported & applied settings from ${file.name}!`, ok: true });
              } catch (err) {
                setSettingsNotice({
                  text: err instanceof Error ? err.message : 'Failed to import settings file.',
                  ok: false,
                });
              }
            }}
          />
        </div>
        {settingsNotice && (
          <div
            className={`text-[9.5px] px-2 py-1 rounded border bg-[#0d1016] leading-snug ${
              settingsNotice.ok ? 'border-white/55 neon-cyan' : 'border-zinc-400 neon-ui'
            }`}
          >
            {settingsNotice.text}
          </div>
        )}
      </div>

      {/* App & Source Bundles + 12 Extractor Options */}
      <div className="bg-[#090b0f]/80 p-2 rounded-lg border border-white/25 space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="metallic-title-plate text-[10.5px] font-semibold neon-cyan">
            <FileArchive className="w-3.5 h-3.5" />
            <span>APK Bundle &amp; Source Code</span>
          </div>
          <button
            onClick={() => setZipOptionsOpen((o) => !o)}
            className="min-h-[24px] px-2 rounded bg-[#0d1016] border border-white/35 hover:border-white text-[9.5px] font-semibold neon-cyan flex items-center gap-1 whitespace-nowrap"
          >
            <Settings2 className="w-3 h-3" />
            <span>Options (12)</span>
            {zipOptionsOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onDownloadAPKBundle}
            className="min-h-[28px] rounded-lg bg-[#0d1016] border border-white/50 hover:border-white neon-cyan text-[10px] font-semibold px-2 transition-colors whitespace-nowrap"
          >
            FreeWebToAPK .ZIP
          </button>
          <button
            onClick={onDownloadSourceZip}
            className="min-h-[28px] rounded-lg bg-[#0d1016] border border-white/50 hover:border-white neon-cyan text-[10px] font-semibold px-2 transition-colors whitespace-nowrap"
          >
            Full Source .ZIP
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onDownloadShadersPack}
            className="min-h-[28px] rounded-lg bg-zinc-800/85 border border-white/55 hover:border-white neon-cyan text-[10px] font-semibold px-1.5 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
          >
            <Download className="w-3 h-3 shrink-0" />
            <span>Shaders Pack .ZIP</span>
          </button>
          <button
            onClick={onDownloadStagesPack}
            className="min-h-[28px] rounded-lg bg-zinc-800/85 border border-white/55 hover:border-white neon-cyan text-[10px] font-semibold px-1.5 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
          >
            <Download className="w-3 h-3 shrink-0" />
            <span>Stages Pack .ZIP</span>
          </button>
        </div>

        {/* 12 Adjustable Source Code & ZIP Extractor Properties */}
        {zipOptionsOpen && (
          <div className="pt-1.5 mt-1 border-t border-white/20 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[9.5px] font-bold neon-ui uppercase tracking-wide">
                ZIP Extractor Settings (12)
              </span>
              <button
                onClick={onResetZipExportConfig}
                className="min-h-[22px] px-2 rounded bg-[#0d1016] border border-white/35 text-[9px] font-semibold neon-cyan flex items-center gap-1 hover:border-white"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Reset</span>
              </button>
            </div>

            <SliderRow
              label="ZIP Compression Level"
              value={zipExportConfig.compressionLevel}
              defaultValue={DEFAULT_ZIP_EXPORT_CONFIG.compressionLevel}
              min={0}
              max={9}
              step={1}
              onChange={onCompressionChange}
            />

            <div className="space-y-1">
              <div className="text-[9.5px] font-semibold neon-ui opacity-85">Archive Filename Prefix</div>
              <div className="grid grid-cols-2 gap-1">
                {ARCHIVE_PREFIXES.map((p) => {
                  const active = zipExportConfig.customArchivePrefix === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => updateZipField('customArchivePrefix', p.id)}
                      className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-mono-tabular whitespace-nowrap ${
                        active
                          ? 'border-white bg-zinc-800/95 neon-cyan'
                          : 'border-white/20 bg-[#0d1016] neon-ui opacity-80'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={() =>
                  updateZipField(
                    'platformMode',
                    zipExportConfig.platformMode === 'UNIX' ? 'DOS' : 'UNIX'
                  )
                }
                className="min-h-[24px] px-1.5 rounded border border-white/40 bg-[#0d1016] text-[9.5px] font-semibold neon-cyan whitespace-nowrap"
              >
                Platform: {zipExportConfig.platformMode}
              </button>
              <button
                onClick={() =>
                  updateZipField('timestampFilenames', !zipExportConfig.timestampFilenames)
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.timestampFilenames
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                Timestamp: {zipExportConfig.timestampFilenames ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  updateZipField('preferLiveServerSource', !zipExportConfig.preferLiveServerSource)
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.preferLiveServerSource
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                Live Dev Src: {zipExportConfig.preferLiveServerSource ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  updateZipField(
                    'autoExportCurrentSettings',
                    !zipExportConfig.autoExportCurrentSettings
                  )
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.autoExportCurrentSettings
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                Settings JSON: {zipExportConfig.autoExportCurrentSettings ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  updateZipField('includeCompiledApkRoot', !zipExportConfig.includeCompiledApkRoot)
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.includeCompiledApkRoot
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                APK Root: {zipExportConfig.includeCompiledApkRoot ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  updateZipField('includeSourceFolder', !zipExportConfig.includeSourceFolder)
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.includeSourceFolder
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                source/ Dir: {zipExportConfig.includeSourceFolder ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() => updateZipField('includeAssets', !zipExportConfig.includeAssets)}
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.includeAssets
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                Assets: {zipExportConfig.includeAssets ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() => updateZipField('includeDocs', !zipExportConfig.includeDocs)}
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.includeDocs
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                Docs/MD: {zipExportConfig.includeDocs ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  updateZipField('includeServerFiles', !zipExportConfig.includeServerFiles)
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.includeServerFiles
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                Server/Cfg: {zipExportConfig.includeServerFiles ? 'ON' : 'OFF'}
              </button>
              <button
                onClick={() =>
                  updateZipField('includeStageShaders', !zipExportConfig.includeStageShaders)
                }
                className={`min-h-[24px] px-1.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                  zipExportConfig.includeStageShaders
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/20 bg-[#0d1016] neon-ui opacity-70'
                }`}
              >
                PostFX/Shd: {zipExportConfig.includeStageShaders ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        )}
      </div>

      {exportStatus && (
        <div className="text-[10.5px] neon-cyan bg-[#090b0f]/90 border border-white/50 rounded px-2 py-1 break-words leading-snug">
          {exportStatus}
        </div>
      )}
    </div>
  );
});
