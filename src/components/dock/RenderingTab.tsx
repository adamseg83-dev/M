import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  Gauge,
  Monitor,
  RotateCcw,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  HelioFastPathConfig,
  MobileEngineOptimizerConfig,
  ResolutionPreset,
  StageRenderStats,
} from '../../types';
import {
  DEFAULT_HELIO_FAST_PATH_CONFIG,
  DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG,
} from '../../mmd/SettingsVault';
import { SliderRow } from './SliderRow';

export interface RenderingTabProps {
  resolutionPreset: ResolutionPreset;
  onResolutionPresetChange: (preset: ResolutionPreset) => void;
  customResolutionScale: number;
  customTargetFps: number;
  onCustomResolutionChange: (scale: number, fps: number) => void;
  engineOptimizer: MobileEngineOptimizerConfig;
  onEngineOptimizerChange: (next: MobileEngineOptimizerConfig) => void;
  onResetEngineOptimizer: () => void;
  helioFastPath: HelioFastPathConfig;
  onHelioFastPathChange: (next: HelioFastPathConfig) => void;
  onResetHelioFastPath: () => void;
  initialStats: StageRenderStats;
  latestStatsRef?: React.RefObject<StageRenderStats>;
  subscribeStats?: (cb: (s: StageRenderStats) => void) => () => void;
}

const FPS_QUICK_OPTIONS = [24, 30, 45, 60, 120] as const;
const MAX_TEX_DIM_OPTIONS = [256, 512, 768, 1024, 1536, 2048] as const;
const SCALE_QUICK_OPTIONS = [
  { label: '50% Fast', scale: 0.5 },
  { label: '75% HD', scale: 0.75 },
  { label: '85% Crisp', scale: 0.85 },
  { label: '100% Native', scale: 1.0 },
] as const;

function readViewportMetrics() {
  if (typeof window === 'undefined') {
    return { cssW: 360, cssH: 640, nativeDpr: 2 };
  }
  const canvas = document.querySelector('canvas');
  const cssW = Math.max(1, canvas?.clientWidth || window.innerWidth);
  const cssH = Math.max(1, canvas?.clientHeight || window.innerHeight);
  const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
  return { cssW, cssH, nativeDpr };
}

function getEffectiveFps(preset: ResolutionPreset, customFps: number): number {
  switch (preset) {
    case 'true_native_25':
      return 25;
    case 'true_native_30':
      return 30;
    case 'true_native_35':
      return 35;
    case 'true_native_40':
      return 40;
    case 'true_native_45':
      return 45;
    case 'true_native_60':
      return 60;
    default:
      return Math.max(15, Math.min(120, Math.round(customFps)));
  }
}

interface OptimizerToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  rose?: boolean;
  onToggle: () => void;
}

const OptimizerToggleRow: React.FC<OptimizerToggleRowProps> = ({
  label,
  description,
  checked,
  rose,
  onToggle,
}) => (
  <button
    type="button"
    onClick={onToggle}
    className={`w-full px-2 py-1.5 rounded-md border text-left flex items-center justify-between gap-2 transition-colors active:scale-[0.99] ${
      checked
        ? 'border-white/55 bg-zinc-900/85'
        : 'border-white/20 bg-[#0d1016]/85 opacity-80 hover:opacity-100'
    }`}
  >
    <div className="min-w-0 flex-1">
      <div className="text-[10.5px] font-semibold neon-ui leading-tight">{label}</div>
      <div className="text-[9.5px] neon-ui/70 leading-snug">{description}</div>
    </div>
    <span
      className={`shrink-0 px-1.5 py-0.5 rounded border font-mono-tabular text-[9.5px] font-bold ${
        checked
          ? rose
            ? 'border-white bg-zinc-800 neon-pink'
            : 'border-white bg-zinc-800 neon-cyan'
          : 'border-white/25 bg-[#090b0f] neon-ui opacity-65'
      }`}
    >
      {checked ? 'ON' : 'OFF'}
    </span>
  </button>
);

export const RenderingTab: React.FC<RenderingTabProps> = React.memo((props) => {
  const {
    resolutionPreset,
    onResolutionPresetChange,
    customResolutionScale,
    customTargetFps,
    onCustomResolutionChange,
    engineOptimizer,
    onEngineOptimizerChange,
    onResetEngineOptimizer,
    helioFastPath,
    onHelioFastPathChange,
    onResetHelioFastPath,
    initialStats,
    latestStatsRef,
    subscribeStats,
  } = props;

  const [metrics, setMetrics] = useState(readViewportMetrics);
  const [liveStats, setLiveStats] = useState<StageRenderStats>(
    () => latestStatsRef?.current ?? initialStats
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advSection, setAdvSection] = useState<'engine' | 'gpu'>('engine');

  useEffect(() => {
    const sync = () => setMetrics(readViewportMetrics());
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    let ro: ResizeObserver | null = null;
    const canvas = document.querySelector('canvas');
    if (canvas && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(sync);
      ro.observe(canvas);
    }
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
      ro?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (latestStatsRef?.current) {
      setLiveStats(latestStatsRef.current);
    }
    if (!subscribeStats) return;
    return subscribeStats(setLiveStats);
  }, [subscribeStats, latestStatsRef]);

  const nativeW = Math.max(64, Math.round(metrics.cssW * metrics.nativeDpr));
  const nativeH = Math.max(64, Math.round(metrics.cssH * metrics.nativeDpr));
  const isTrueNativePreset = resolutionPreset.startsWith('true_native_');
  const activeScale = isTrueNativePreset ? 1.0 : customResolutionScale;
  const activeFps = getEffectiveFps(resolutionPreset, customTargetFps);

  // Portrait-safe WebGL max width clamp so 100% of slider track produces real pixel changes
  const maxSafeW = Math.min(4096, Math.floor(4096 * (nativeW / Math.max(1, nativeH))));
  const minSliderW = Math.min(160, Math.max(64, Math.round(nativeW * 0.25)));
  const maxSliderW = Math.max(minSliderW + 40, maxSafeW);

  const currentW = Math.max(64, Math.min(maxSafeW, Math.round(nativeW * activeScale)));
  const currentH = Math.max(64, Math.min(4096, Math.round(nativeH * activeScale)));
  const scalePct = Math.round(activeScale * 100);
  const isAtNative = Math.abs(activeScale - 1.0) < 0.015;

  const [editingField, setEditingField] = useState<'width' | 'height' | 'fps' | null>(null);
  const lastEditedDimRef = useRef<'width' | 'height'>('width');
  const [widthDraft, setWidthDraft] = useState(String(currentW));
  const [heightDraft, setHeightDraft] = useState(String(currentH));
  const [fpsDraft, setFpsDraft] = useState(String(activeFps));

  useEffect(() => {
    if (editingField !== 'width' && editingField !== 'height') {
      setWidthDraft(String(currentW));
      setHeightDraft(String(currentH));
    }
  }, [currentW, currentH, editingField]);

  useEffect(() => {
    if (editingField !== 'fps') {
      setFpsDraft(String(activeFps));
    }
  }, [activeFps, editingField]);

  const applyScaleAndFps = (nextScale: number, nextFps = activeFps) => {
    const clampedScale = Math.max(0.08, Math.min(3.0, Number(nextScale.toFixed(4))));
    const clampedFps = Math.max(15, Math.min(120, Math.round(nextFps)));
    if (resolutionPreset !== 'custom') {
      onResolutionPresetChange('custom');
    }
    onCustomResolutionChange(clampedScale, clampedFps);
  };

  const applyWidthPx = (rawW: number) => {
    const targetW = Math.max(64, Math.min(maxSafeW, Math.round(rawW)));
    applyScaleAndFps(targetW / Math.max(1, nativeW));
  };

  const applyHeightPx = (rawH: number) => {
    const targetH = Math.max(64, Math.min(4096, Math.round(rawH)));
    applyScaleAndFps(targetH / Math.max(1, nativeH));
  };

  const commitTypedResolution = (overrideDim?: 'width' | 'height') => {
    const dim = overrideDim ?? (editingField === 'height' ? 'height' : lastEditedDimRef.current);
    setEditingField(null);
    if (dim === 'height') {
      const parsedH = Number.parseInt(heightDraft.trim(), 10);
      if (Number.isFinite(parsedH) && parsedH >= 64) {
        applyHeightPx(parsedH);
        return;
      }
    } else {
      const parsedW = Number.parseInt(widthDraft.trim(), 10);
      if (Number.isFinite(parsedW) && parsedW >= 64) {
        applyWidthPx(parsedW);
        return;
      }
    }
    setWidthDraft(String(currentW));
    setHeightDraft(String(currentH));
  };

  const applyFps = (rawFps: number) => {
    const clamped = Math.max(15, Math.min(120, Math.round(rawFps)));
    applyScaleAndFps(activeScale, clamped);
  };

  const commitTypedFps = () => {
    const parsed = Number.parseInt(fpsDraft.trim(), 10);
    setEditingField(null);
    if (Number.isFinite(parsed) && parsed > 0) {
      applyFps(parsed);
    } else {
      setFpsDraft(String(activeFps));
    }
  };

  const patchOpt = <K extends keyof MobileEngineOptimizerConfig>(
    key: K,
    value: MobileEngineOptimizerConfig[K]
  ) => {
    onEngineOptimizerChange({ ...engineOptimizer, [key]: value });
  };

  const patchHelio = <K extends keyof HelioFastPathConfig>(
    key: K,
    value: HelioFastPathConfig[K]
  ) => {
    onHelioFastPathChange({ ...helioFastPath, [key]: value });
  };

  const applyQuickMode = (mode: 'smooth60' | 'balanced' | 'sharpNative' | 'battery30') => {
    if (mode === 'smooth60') {
      applyScaleAndFps(0.75, 60);
      onEngineOptimizerChange({
        ...engineOptimizer,
        idleSleepEnabled: true,
        visibilitySleepEnabled: true,
        reflectorStrictThrottle: true,
        reflectorFrameSkip: 2,
        physicsFrameBudgetHz: 60,
        frustumCullingSmart: true,
      });
      onHelioFastPathChange({
        ...helioFastPath,
        enabled: true,
        characterFastShader: true,
        stageFastLighting: true,
        bloomFast3MipChain: true,
        mirrorFastShaderPass: true,
        mirrorHideParticlesAndFx: true,
        mirrorSingleTapBlur: true,
      });
    } else if (mode === 'balanced') {
      applyScaleAndFps(0.85, 60);
      onEngineOptimizerChange({
        ...engineOptimizer,
        reflectorStrictThrottle: true,
        reflectorFrameSkip: 2,
        frustumCullingSmart: true,
      });
      onHelioFastPathChange({
        ...helioFastPath,
        enabled: true,
        characterFastShader: true,
        mirrorFastShaderPass: true,
      });
    } else if (mode === 'sharpNative') {
      applyScaleAndFps(1.0, 45);
      onHelioFastPathChange({
        ...helioFastPath,
        enabled: true,
        characterFastShader: false,
        bloomMipScale: 0.34,
        bloomFast3MipChain: false,
        mirrorSingleTapBlur: false,
      });
    } else {
      applyScaleAndFps(0.65, 30);
      onEngineOptimizerChange({
        ...engineOptimizer,
        idleSleepEnabled: true,
        visibilitySleepEnabled: true,
        reflectorStrictThrottle: true,
        reflectorFrameSkip: 3,
        physicsFrameBudgetHz: 45,
        frustumCullingSmart: true,
      });
      onHelioFastPathChange({
        ...helioFastPath,
        enabled: true,
        characterFastShader: true,
        stageFastLighting: true,
        bloomMipScale: 0.22,
        bloomFast3MipChain: true,
        mirrorFastShaderPass: true,
        mirrorSingleTapBlur: true,
      });
    }
  };

  const activeQuickMode =
    activeFps <= 32 && activeScale <= 0.68
      ? 'battery30'
      : isAtNative && activeFps <= 50
        ? 'sharpNative'
        : Math.abs(activeScale - 0.85) < 0.04 && activeFps >= 55
          ? 'balanced'
          : Math.abs(activeScale - 0.75) < 0.04 && activeFps >= 55
            ? 'smooth60'
            : null;

  const actualRenderW =
    liveStats.pixelRatio > 0
      ? Math.max(64, Math.round(metrics.cssW * liveStats.pixelRatio))
      : currentW;
  const actualRenderH =
    liveStats.pixelRatio > 0
      ? Math.max(64, Math.round(metrics.cssH * liveStats.pixelRatio))
      : currentH;

  return (
    <div className="space-y-2.5 text-xs">
      {/* Live Status Bar (Plain-English Summary) */}
      <div className="p-2.5 rounded-lg border border-white/30 bg-[#090b0f]/85 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="metallic-title-plate font-bold text-[10.5px] neon-cyan flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Live Performance
          </span>
          <span
            className={`px-1.5 py-0.5 rounded border font-mono-tabular text-[9.5px] font-bold ${
              liveStats.isIdleSleeping
                ? 'border-cyan-400/70 bg-cyan-950/60 neon-cyan'
                : 'border-white/40 bg-zinc-900/90 neon-pink'
            }`}
          >
            {liveStats.isIdleSleeping
              ? 'COOLING (IDLE)'
              : `${liveStats.fps} FPS · ${actualRenderW}×${actualRenderH}`}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 font-mono-tabular">
          <div className="p-1.5 rounded border border-white/15 bg-[#0d1016]">
            <div className="text-[8.5px] neon-ui/65">Frame Time</div>
            <div className="text-[10px] font-bold neon-cyan">
              {(liveStats.cpuFrameMs ?? 0).toFixed(1)} ms
            </div>
          </div>
          <div className="p-1.5 rounded border border-white/15 bg-[#0d1016]">
            <div className="text-[8.5px] neon-ui/65">GPU Load</div>
            <div className="text-[10px] font-bold neon-pink">
              {liveStats.gpuFrameMs != null ? `${liveStats.gpuFrameMs.toFixed(1)} ms` : `${liveStats.drawCalls} draws`}
            </div>
          </div>
          <div className="p-1.5 rounded border border-white/15 bg-[#0d1016]">
            <div className="text-[8.5px] neon-ui/65">Memory</div>
            <div className="text-[10px] font-bold neon-ui">
              {liveStats.jsHeapMb != null ? `${liveStats.jsHeapMb.toFixed(0)} MB` : `${liveStats.gpuTextures ?? 0} tex`}
            </div>
          </div>
        </div>
      </div>

      {/* 1-Tap Phone Mode Presets */}
      <div className="p-2.5 rounded-lg border border-white/30 bg-[#090b0f]/85 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="metallic-title-plate font-bold text-[10.5px] neon-cyan flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> 1-Tap Phone Modes
          </span>
          <span className="text-[9.5px] neon-ui/65">Pick speed vs sharpness</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => applyQuickMode('smooth60')}
            className={`p-2 rounded-lg border text-left transition-colors active:scale-[0.98] ${
              activeQuickMode === 'smooth60'
                ? 'border-white bg-zinc-800/90'
                : 'border-white/25 bg-[#0d1016] hover:border-white/55'
            }`}
          >
            <div className="text-[10.5px] font-bold neon-cyan">Smooth 60 FPS</div>
            <div className="text-[9px] neon-ui/75 leading-snug">75% sharpness · Best for Helio G96</div>
          </button>

          <button
            type="button"
            onClick={() => applyQuickMode('balanced')}
            className={`p-2 rounded-lg border text-left transition-colors active:scale-[0.98] ${
              activeQuickMode === 'balanced'
                ? 'border-white bg-zinc-800/90'
                : 'border-white/25 bg-[#0d1016] hover:border-white/55'
            }`}
          >
            <div className="text-[10.5px] font-bold neon-ui">Balanced HD</div>
            <div className="text-[9px] neon-ui/75 leading-snug">85% sharpness · 60 FPS target</div>
          </button>

          <button
            type="button"
            onClick={() => applyQuickMode('sharpNative')}
            className={`p-2 rounded-lg border text-left transition-colors active:scale-[0.98] ${
              activeQuickMode === 'sharpNative'
                ? 'border-white bg-zinc-800/90'
                : 'border-white/25 bg-[#0d1016] hover:border-white/55'
            }`}
          >
            <div className="text-[10.5px] font-bold neon-pink">Ultra Sharp</div>
            <div className="text-[9px] neon-ui/75 leading-snug">100% Native · 45 FPS photo quality</div>
          </button>

          <button
            type="button"
            onClick={() => applyQuickMode('battery30')}
            className={`p-2 rounded-lg border text-left transition-colors active:scale-[0.98] ${
              activeQuickMode === 'battery30'
                ? 'border-white bg-zinc-800/90'
                : 'border-white/25 bg-[#0d1016] hover:border-white/55'
            }`}
          >
            <div className="text-[10.5px] font-bold neon-ui">Cool &amp; Battery</div>
            <div className="text-[9px] neon-ui/75 leading-snug">65% sharpness · 30 FPS cool phone</div>
          </button>
        </div>
      </div>

      {/* Screen Resolution Changer (Bug-Free) */}
      <div className="p-2.5 rounded-lg border border-white/30 bg-[#090b0f]/85 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="metallic-title-plate font-bold text-[10.5px] neon-cyan flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5" /> Screen Sharpness &amp; Size
          </span>
          <div className="flex items-center gap-1">
            <span className="px-2 py-0.5 rounded border border-white/60 bg-zinc-900/90 font-mono-tabular text-[10.5px] font-bold neon-cyan">
              {currentW}×{currentH}
            </span>
            <span className="px-1.5 py-0.5 rounded border border-white/25 bg-[#0d1016] font-mono-tabular text-[9.5px] neon-ui">
              {isAtNative ? '100%' : `${scalePct}%`}
            </span>
          </div>
        </div>

        {/* 1-Tap Scale Buttons */}
        <div className="grid grid-cols-4 gap-1">
          {SCALE_QUICK_OPTIONS.map((opt) => {
            const active = Math.abs(activeScale - opt.scale) < 0.025;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => applyScaleAndFps(opt.scale)}
                className={`min-h-[26px] px-1 rounded border text-[9.5px] font-semibold transition-colors active:scale-95 ${
                  active
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/60'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <SliderRow
          label="Render Width"
          description={`Phone Native: ${nativeW}×${nativeH} (Actual output: ${actualRenderW}×${actualRenderH})`}
          value={Math.max(minSliderW, Math.min(maxSliderW, currentW))}
          defaultValue={Math.max(minSliderW, Math.min(maxSliderW, Math.round(nativeW * 0.75)))}
          min={minSliderW}
          max={maxSliderW}
          step={10}
          unit=" px"
          onChange={(nextW) => applyWidthPx(nextW)}
        />

        {/* Custom W×H Form: No blur/click race */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitTypedResolution();
          }}
          className="flex items-center gap-1.5 pt-1 border-t border-white/15"
        >
          <input
            type="text"
            inputMode="numeric"
            aria-label="Custom Width (px)"
            value={widthDraft}
            onFocus={() => {
              lastEditedDimRef.current = 'width';
              setEditingField('width');
            }}
            onChange={(e) => {
              lastEditedDimRef.current = 'width';
              const digits = e.target.value.replace(/[^\d]/g, '');
              setWidthDraft(digits);
              const parsedW = Number.parseInt(digits, 10);
              if (Number.isFinite(parsedW) && parsedW > 0) {
                const syncH = Math.max(64, Math.min(4096, Math.round((parsedW * nativeH) / Math.max(1, nativeW))));
                setHeightDraft(String(syncH));
              }
            }}
            onBlur={() => commitTypedResolution('width')}
            className="w-16 min-h-[28px] px-2 rounded border border-white/30 focus:border-white bg-[#0d1016] text-center font-mono-tabular text-[11px] neon-cyan outline-none"
          />
          <span className="text-[11px] font-bold neon-ui opacity-70">×</span>
          <input
            type="text"
            inputMode="numeric"
            aria-label="Custom Height (px)"
            value={heightDraft}
            onFocus={() => {
              lastEditedDimRef.current = 'height';
              setEditingField('height');
            }}
            onChange={(e) => {
              lastEditedDimRef.current = 'height';
              const digits = e.target.value.replace(/[^\d]/g, '');
              setHeightDraft(digits);
              const parsedH = Number.parseInt(digits, 10);
              if (Number.isFinite(parsedH) && parsedH > 0) {
                const syncW = Math.max(64, Math.min(maxSafeW, Math.round((parsedH * nativeW) / Math.max(1, nativeH))));
                setWidthDraft(String(syncW));
              }
            }}
            onBlur={() => commitTypedResolution('height')}
            className="w-16 min-h-[28px] px-2 rounded border border-white/30 focus:border-white bg-[#0d1016] text-center font-mono-tabular text-[11px] neon-cyan outline-none"
          />
          <button
            type="submit"
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            className="min-h-[28px] px-2.5 rounded border border-white/50 bg-zinc-800/80 hover:border-white text-[10px] font-semibold neon-cyan active:scale-95"
          >
            Set
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setEditingField(null);
              applyScaleAndFps(1.0);
            }}
            title={`Reset to Phone Native (${nativeW}×${nativeH})`}
            className={`ml-auto min-h-[28px] px-2 rounded border text-[9.5px] font-semibold flex items-center gap-1 active:scale-95 ${
              isAtNative
                ? 'border-white bg-zinc-800/90 neon-cyan'
                : 'border-white/30 bg-[#0d1016] neon-ui hover:border-white/60'
            }`}
          >
            <RotateCcw className="w-3 h-3" /> Native
          </button>
        </form>
      </div>

      {/* Frame Rate (FPS) Control */}
      <div className="p-2.5 rounded-lg border border-white/30 bg-[#090b0f]/85 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="metallic-title-plate font-bold text-[10.5px] neon-pink flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5" /> Frame Rate Limit (FPS)
          </span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitTypedFps();
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              inputMode="numeric"
              aria-label="Custom FPS"
              value={fpsDraft}
              onFocus={() => setEditingField('fps')}
              onChange={(e) => setFpsDraft(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={commitTypedFps}
              className="w-12 min-h-[24px] px-1.5 rounded border border-white/35 focus:border-white bg-[#0d1016] text-center font-mono-tabular text-[10.5px] font-bold neon-pink outline-none"
            />
            <span className="text-[10px] font-mono-tabular neon-ui opacity-75">FPS</span>
          </form>
        </div>

        <SliderRow
          label="Max FPS"
          description="Lower FPS (30 or 45) keeps the phone cooler on long sessions."
          value={activeFps}
          defaultValue={60}
          min={15}
          max={120}
          step={5}
          unit=" FPS"
          rose
          onChange={(fps) => applyFps(fps)}
        />

        <div className="grid grid-cols-5 gap-1">
          {FPS_QUICK_OPTIONS.map((fps) => {
            const active = activeFps === fps;
            return (
              <button
                key={fps}
                type="button"
                onClick={() => applyFps(fps)}
                className={`min-h-[26px] rounded border text-[10px] font-semibold font-mono-tabular transition-colors active:scale-95 ${
                  active
                    ? 'border-white bg-zinc-800/90 neon-pink'
                    : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/60'
                }`}
              >
                {fps}
              </button>
            );
          })}
        </div>
      </div>

      {/* Essential Plain-English Phone Switches */}
      <div className="p-2.5 rounded-lg border border-white/30 bg-[#090b0f]/85 space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider neon-ui/80 mb-1">
          Phone Heat &amp; Lag Protection
        </div>
        <OptimizerToggleRow
          label="Cool Phone When Paused"
          description="Automatically pauses GPU rendering when animation is paused and still"
          checked={engineOptimizer.idleSleepEnabled}
          onToggle={() => patchOpt('idleSleepEnabled', !engineOptimizer.idleSleepEnabled)}
        />
        <OptimizerToggleRow
          label="Stop Rendering When Tab Hidden"
          description="Saves battery and heat immediately when switching to another app"
          checked={engineOptimizer.visibilitySleepEnabled}
          onToggle={() => patchOpt('visibilitySleepEnabled', !engineOptimizer.visibilitySleepEnabled)}
        />
        <OptimizerToggleRow
          label="Half-Rate Mirror Reflections"
          description="Updates floor mirror reflections every 2 frames to double FPS"
          checked={engineOptimizer.reflectorStrictThrottle}
          rose
          onToggle={() => patchOpt('reflectorStrictThrottle', !engineOptimizer.reflectorStrictThrottle)}
        />
        <OptimizerToggleRow
          label="Hide Off-Screen Stage Props"
          description="Skips drawing lights, benches & stage props outside the camera view"
          checked={engineOptimizer.frustumCullingSmart}
          onToggle={() => patchOpt('frustumCullingSmart', !engineOptimizer.frustumCullingSmart)}
        />
      </div>

      {/* Collapsible Advanced Tuning (All 29 Pro Properties Preserved Cleanly) */}
      <div className="rounded-lg border border-white/30 bg-[#090b0f]/85 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full p-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
        >
          <div className="flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 neon-cyan" />
            <div>
              <div className="text-[10.5px] font-bold neon-ui">Advanced Engine &amp; GPU Tuning</div>
              <div className="text-[9px] neon-ui/65">
                29 pro properties for cadence, memory, bloom &amp; mirror optimization
              </div>
            </div>
          </div>
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4 neon-cyan shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 neon-ui/70 shrink-0" />
          )}
        </button>

        {showAdvanced && (
          <div className="p-2.5 pt-0 space-y-2.5 border-t border-white/15">
            <div className="grid grid-cols-2 gap-1.5 pt-2">
              <button
                type="button"
                onClick={() => setAdvSection('engine')}
                className={`min-h-[28px] px-2 rounded border text-[10px] font-bold flex items-center justify-center gap-1 ${
                  advSection === 'engine'
                    ? 'border-white bg-zinc-800/90 neon-cyan'
                    : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                <Cpu className="w-3 h-3" /> Engine &amp; RAM (14)
              </button>
              <button
                type="button"
                onClick={() => setAdvSection('gpu')}
                className={`min-h-[28px] px-2 rounded border text-[10px] font-bold flex items-center justify-center gap-1 ${
                  advSection === 'gpu'
                    ? 'border-white bg-zinc-800/90 neon-pink'
                    : 'border-white/25 bg-[#0d1016] neon-ui'
                }`}
              >
                <Flame className="w-3 h-3" /> Mali GPU &amp; Mirror (15)
              </button>
            </div>

            {advSection === 'engine' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold neon-cyan flex items-center gap-1">
                    <Zap className="w-3 h-3" /> Engine Cadence &amp; Memory (14)
                  </span>
                  <button
                    type="button"
                    onClick={onResetEngineOptimizer}
                    className="min-h-[24px] px-2 rounded border border-white/35 bg-[#0d1016] hover:border-white/75 text-[9.5px] font-semibold neon-ui flex items-center gap-1 active:scale-95"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> Reset (14)
                  </button>
                </div>

                <OptimizerToggleRow
                  label="Tab Visibility Sleep"
                  description="Pause rendering immediately when browser tab goes to background"
                  checked={engineOptimizer.visibilitySleepEnabled}
                  onToggle={() => patchOpt('visibilitySleepEnabled', !engineOptimizer.visibilitySleepEnabled)}
                />
                <OptimizerToggleRow
                  label="Idle Thermal Sleep"
                  description="Stop drawing frames after pausing & releasing camera gestures"
                  checked={engineOptimizer.idleSleepEnabled}
                  onToggle={() => patchOpt('idleSleepEnabled', !engineOptimizer.idleSleepEnabled)}
                />
                <SliderRow
                  label="Idle Settle Delay"
                  description="Wait time after last gesture before entering cool idle sleep"
                  value={engineOptimizer.idleSleepDelayMs}
                  defaultValue={DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG.idleSleepDelayMs}
                  min={150}
                  max={3000}
                  step={50}
                  unit=" ms"
                  onChange={(val) => patchOpt('idleSleepDelayMs', Math.round(val))}
                />
                <SliderRow
                  label="Idle Background Refresh"
                  description="0 = full GPU sleep when paused; higher = slow trickle frames"
                  value={engineOptimizer.idleWakeFps}
                  defaultValue={DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG.idleWakeFps}
                  min={0}
                  max={15}
                  step={1}
                  unit=" FPS"
                  onChange={(val) => patchOpt('idleWakeFps', Math.round(val))}
                />
                <OptimizerToggleRow
                  label="Scale Effects With Low Resolution"
                  description="Allow Bloom & Blur buffers to scale below 96px on low resolution modes"
                  checked={engineOptimizer.postFxMinClampBypass}
                  rose
                  onToggle={() => patchOpt('postFxMinClampBypass', !engineOptimizer.postFxMinClampBypass)}
                />
                <OptimizerToggleRow
                  label="Half-Rate Effect Mask"
                  description="Update body/model isolation mask every 2nd frame"
                  checked={engineOptimizer.scopeMaskHalfRate}
                  onToggle={() => patchOpt('scopeMaskHalfRate', !engineOptimizer.scopeMaskHalfRate)}
                />
                <OptimizerToggleRow
                  label="Enforce Mirror Frame Skip"
                  description="Keep floor reflection throttled even while orbiting camera"
                  checked={engineOptimizer.reflectorStrictThrottle}
                  rose
                  onToggle={() => patchOpt('reflectorStrictThrottle', !engineOptimizer.reflectorStrictThrottle)}
                />
                <SliderRow
                  label="Mirror Update Interval"
                  description="Re-render floor mirror once every N frames (higher = faster FPS)"
                  value={engineOptimizer.reflectorFrameSkip}
                  defaultValue={DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG.reflectorFrameSkip}
                  min={1}
                  max={6}
                  step={1}
                  unit=" f"
                  rose
                  onChange={(val) => patchOpt('reflectorFrameSkip', Math.round(val))}
                />
                <SliderRow
                  label="Stage Collision Ray Interval"
                  description="Check custom stage stair/wall rays every N frames"
                  value={engineOptimizer.stageRaycastSkipFrames}
                  defaultValue={DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG.stageRaycastSkipFrames}
                  min={1}
                  max={4}
                  step={1}
                  unit=" f"
                  onChange={(val) => patchOpt('stageRaycastSkipFrames', Math.round(val))}
                />
                <SliderRow
                  label="Physics Update Budget"
                  description="Simulation frequency for skirt & hair cloth physics"
                  value={engineOptimizer.physicsFrameBudgetHz}
                  defaultValue={DEFAULT_MOBILE_ENGINE_OPTIMIZER_CONFIG.physicsFrameBudgetHz}
                  min={30}
                  max={120}
                  step={15}
                  unit=" Hz"
                  rose
                  onChange={(val) => patchOpt('physicsFrameBudgetHz', Math.round(val))}
                />
                <OptimizerToggleRow
                  label="Smart Frustum Culling"
                  description="Skip stage props and meshes outside camera field of view"
                  checked={engineOptimizer.frustumCullingSmart}
                  onToggle={() => patchOpt('frustumCullingSmart', !engineOptimizer.frustumCullingSmart)}
                />
                <OptimizerToggleRow
                  label="Free Texture Scratch RAM"
                  description="Release CPU staging image memory right after GPU texture upload"
                  checked={engineOptimizer.releaseTextureCanvasBacking}
                  onToggle={() =>
                    patchOpt('releaseTextureCanvasBacking', !engineOptimizer.releaseTextureCanvasBacking)
                  }
                />
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="neon-ui font-semibold">Max Texture Size on Phone</span>
                    <span className="font-mono-tabular neon-cyan">{engineOptimizer.maxTextureDimMobile} px</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {MAX_TEX_DIM_OPTIONS.map((dim) => {
                      const active = engineOptimizer.maxTextureDimMobile === dim;
                      return (
                        <button
                          key={dim}
                          type="button"
                          onClick={() => patchOpt('maxTextureDimMobile', dim)}
                          className={`min-h-[24px] rounded border text-[9.5px] font-semibold font-mono-tabular transition-colors active:scale-95 ${
                            active
                              ? 'border-white bg-zinc-800/90 neon-cyan'
                              : 'border-white/25 bg-[#0d1016] neon-ui hover:border-white/60'
                          }`}
                        >
                          {dim}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <OptimizerToggleRow
                  label="Pre-Compile Shaders on Load"
                  description="Compile WebGL shaders right after loading to avoid stutter during dance"
                  checked={engineOptimizer.shaderPrewarmOnLoad}
                  onToggle={() => patchOpt('shaderPrewarmOnLoad', !engineOptimizer.shaderPrewarmOnLoad)}
                />
              </div>
            )}

            {advSection === 'gpu' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold neon-pink flex items-center gap-1">
                    <Flame className="w-3 h-3" /> Mali GPU &amp; Mirror Fast-Path (15)
                  </span>
                  <button
                    type="button"
                    onClick={onResetHelioFastPath}
                    className="min-h-[24px] px-2 rounded border border-white/35 bg-[#0d1016] hover:border-white/75 text-[9.5px] font-semibold neon-ui flex items-center gap-1 active:scale-95"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> Reset (15)
                  </button>
                </div>

                <OptimizerToggleRow
                  label="Master GPU Fast-Path"
                  description="Enable Mali-G57 tile-GPU optimized shader, bloom & mirror pipeline"
                  checked={helioFastPath.enabled}
                  rose
                  onToggle={() => patchHelio('enabled', !helioFastPath.enabled)}
                />
                <OptimizerToggleRow
                  label="Fast Mobile Shader Math"
                  description="Streamlines heavy PBR & skin pore taps on phones while keeping all effects active"
                  checked={helioFastPath.characterFastShader}
                  onToggle={() => patchHelio('characterFastShader', !helioFastPath.characterFastShader)}
                />
                <OptimizerToggleRow
                  label="CPU Stage Color Preconvert"
                  description="Convert stage material colors to linear once on CPU instead of per-pixel"
                  checked={helioFastPath.stageCpuSrgbPreconvert}
                  onToggle={() => patchHelio('stageCpuSrgbPreconvert', !helioFastPath.stageCpuSrgbPreconvert)}
                />
                <OptimizerToggleRow
                  label="Fast Stage Lighting"
                  description="Use lightweight diffuse + AutoLuminous shader for imported stages"
                  checked={helioFastPath.stageFastLighting}
                  onToggle={() => patchHelio('stageFastLighting', !helioFastPath.stageFastLighting)}
                />
                <OptimizerToggleRow
                  label="Direct Stage Neon Glow"
                  description="Render stage neon directly in-shader when post-process Bloom is off"
                  checked={helioFastPath.autoLuminousDirectBypass}
                  rose
                  onToggle={() =>
                    patchHelio('autoLuminousDirectBypass', !helioFastPath.autoLuminousDirectBypass)
                  }
                />
                <SliderRow
                  label="Bloom Buffer Scale"
                  description="Lower scale (0.25x) cuts bloom memory bandwidth dramatically"
                  value={helioFastPath.bloomMipScale}
                  defaultValue={DEFAULT_HELIO_FAST_PATH_CONFIG.bloomMipScale}
                  min={0.18}
                  max={0.5}
                  step={0.02}
                  unit="x"
                  rose
                  onChange={(val) => patchHelio('bloomMipScale', Number(val.toFixed(2)))}
                />
                <OptimizerToggleRow
                  label="Fast 3-Mip Bloom Chain"
                  description="Use 5-pass bloom pyramid instead of 7-pass desktop chain"
                  checked={helioFastPath.bloomFast3MipChain}
                  onToggle={() => patchHelio('bloomFast3MipChain', !helioFastPath.bloomFast3MipChain)}
                />
                <OptimizerToggleRow
                  label="Lightweight Mirror Render Pass"
                  description="Simplify character & stage shading inside the floor reflection pass"
                  checked={helioFastPath.mirrorFastShaderPass}
                  rose
                  onToggle={() => patchHelio('mirrorFastShaderPass', !helioFastPath.mirrorFastShaderPass)}
                />
                <OptimizerToggleRow
                  label="Hide Particles Inside Floor Mirror"
                  description="Skip additive groove fog & floating particles during mirror pass"
                  checked={helioFastPath.mirrorHideParticlesAndFx}
                  onToggle={() =>
                    patchHelio('mirrorHideParticlesAndFx', !helioFastPath.mirrorHideParticlesAndFx)
                  }
                />
                <OptimizerToggleRow
                  label="Single-Tap Floor Reflection Blur"
                  description="Use fast hardware bilinear sample instead of 4-tap floor blur"
                  checked={helioFastPath.mirrorSingleTapBlur}
                  onToggle={() => patchHelio('mirrorSingleTapBlur', !helioFastPath.mirrorSingleTapBlur)}
                />
                <OptimizerToggleRow
                  label="Suppress Back-Face Outlines"
                  description="Force-hide extra outline geometry meshes to halve vertex load"
                  checked={helioFastPath.suppressDuplicateOutlineMeshes}
                  rose
                  onToggle={() =>
                    patchHelio('suppressDuplicateOutlineMeshes', !helioFastPath.suppressDuplicateOutlineMeshes)
                  }
                />
                <OptimizerToggleRow
                  label="Trim Kawaii Overdraw"
                  description="Remove duplicate additive glow halos on Kawaii 360 stages"
                  checked={helioFastPath.kawaiiOverdrawReduction}
                  onToggle={() =>
                    patchHelio('kawaiiOverdrawReduction', !helioFastPath.kawaiiOverdrawReduction)
                  }
                />
                <OptimizerToggleRow
                  label="Auto-Trim Custom Scale on Drops"
                  description="Gently lower Custom resolution temporarily if FPS falls behind target"
                  checked={helioFastPath.allowDynamicResOnCustomScale}
                  onToggle={() =>
                    patchHelio('allowDynamicResOnCustomScale', !helioFastPath.allowDynamicResOnCustomScale)
                  }
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
