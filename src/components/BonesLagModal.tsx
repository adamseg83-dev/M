import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Bone, Cpu, ShieldAlert, Sparkles, X, Zap } from 'lucide-react';
import { ShaderId, StageRenderStats } from '../types';

export interface BonesLagModalProps {
  open: boolean;
  onClose: () => void;
  initialStats: StageRenderStats;
  latestStatsRef?: React.RefObject<StageRenderStats>;
  subscribeStats?: (cb: (s: StageRenderStats) => void) => () => void;
  onEnablePerfModeG96: () => void;
  onToggleShadows: () => void;
  onSwitchFastShader: (shader: ShaderId) => void;
  onToggleSkeleton: () => void;
  onTogglePhysicsFrozen: () => void;
  showFreeViewHud: boolean;
  onToggleFreeViewHud: () => void;
}

interface LagCard {
  id: string;
  title: string;
  severity: 'ok' | 'warn' | 'hot';
  metricText: string;
  explanation: string;
  tip: string;
}

export const BonesLagModal: React.FC<BonesLagModalProps> = React.memo((props) => {
  const {
    open,
    onClose,
    initialStats,
    latestStatsRef,
    subscribeStats,
    onEnablePerfModeG96,
    onToggleShadows,
    onSwitchFastShader,
    onToggleSkeleton,
    onTogglePhysicsFrozen,
    showFreeViewHud,
    onToggleFreeViewHud,
  } = props;

  const [stats, setStats] = useState<StageRenderStats>(() => latestStatsRef?.current ?? initialStats);

  useEffect(() => {
    if (!open) return;
    if (latestStatsRef?.current) {
      setStats(latestStatsRef.current);
    }
    if (!subscribeStats) return;
    return subscribeStats(setStats);
  }, [open, subscribeStats, latestStatsRef]);

  if (!open) return null;

  const polySeverity: LagCard['severity'] =
    stats.sceneTriangles > 140000 ? 'hot' : stats.sceneTriangles > 65000 ? 'warn' : 'ok';
  const boneSeverity: LagCard['severity'] =
    stats.totalCastBones > 320 || stats.springBones > 75 || stats.ikIterations > 90
      ? 'hot'
      : stats.totalCastBones > 160 || stats.springBones > 36
        ? 'warn'
        : 'ok';
  const drawSeverity: LagCard['severity'] =
    stats.drawCalls > 65 ? 'hot' : stats.drawCalls > 32 ? 'warn' : 'ok';
  const shaderHeavy = false;

  const lagReasons: LagCard[] = [
    {
      id: 'polygons',
      title: '1. Polygon / Triangle Count & Multi-Model Load',
      severity: polySeverity,
      metricText: `${stats.sceneTriangles.toLocaleString()} model tris · ${stats.renderedTriangles.toLocaleString()} frame tris`,
      explanation:
        'Every triangle vertex must be transformed by up to 4 skinning bone weights every frame. High-poly PMX models (80k–200k+ tris) or spawning multiple characters in the scene multiplies vertex shader work.',
      tip: 'Keep 1–2 visible models active or hide unused models in the Cast/Save tab if FPS drops.',
    },
    {
      id: 'bones',
      title: '2. Bones, Spring Physics Chains & IK Solvers',
      severity: boneSeverity,
      metricText: `${stats.totalCastBones} total bones · ${stats.springBones} spring · ${stats.ikChains} IK (${stats.ikIterations} iter steps)`,
      explanation:
        'Before drawing anything, the CPU solves VMD keyframes, CCD IK leg/ankle chains, append/grant bones, and multi-substep cloth physics on every hair, skirt, and tail chain. Many custom PMX rigs have 150–400+ bones.',
      tip: 'Use Physics Freeze when posing still shots, or lower Solver Substeps to 1–2 in Bullet Physics for complex rigs.',
    },
    {
      id: 'shadows',
      title: '3. Shadow Map Double Render Pass',
      severity: stats.shadowsEnabled && stats.sceneTriangles > 50000 ? 'warn' : stats.shadowsEnabled ? 'ok' : 'ok',
      metricText: stats.shadowsEnabled ? 'Shadows ON (2x geometry pass)' : 'Shadows OFF (Single pass)',
      explanation:
        'Real-time PCF shadows render every visible character into a shadow texture first, then shade the screen again. That roughly doubles drawn frame triangles during movement.',
      tip: 'Turn Shadows OFF in Shaders tab (or click quick fix below) to immediately cut GPU load.',
    },
    {
      id: 'drawcalls',
      title: '4. Material Splits & High Draw Calls',
      severity: drawSeverity,
      metricText: `${stats.drawCalls} draw calls · ${stats.materialCount} materials`,
      explanation:
        'Each separate material group on a PMX model (hair strand, ribbon, zipper, eyes, skin, stockings) issues its own WebGL draw command. Above 40–60 draw calls per frame, mobile drivers stall waiting on CPU submission.',
      tip: 'Hiding small unnecessary clothing/accessory materials in Parts Editor skips their draw calls completely.',
    },
    {
      id: 'fillrate',
      title: '5. Pixel Resolution (DPR) & Complex Shaders',
      severity: stats.perfMode === 'native_max' || shaderHeavy ? 'warn' : 'ok',
      metricText: `DPR ${stats.pixelRatio}x · Shader: ${stats.shaderId}`,
      explanation:
        'High-DPI mobile screens (Native Max) push up to 4x as many fragments per frame. Heavy multi-pass lighting or full-res bloom scales fragment load.',
      tip: 'Use G96 60FPS mode so DPR adapts automatically alongside the fast Anime Glow shader.',
    },
    {
      id: 'browser',
      title: '6. Software WebGL, 4K Textures & Battery Saver',
      severity: stats.isSoftwareGl ? 'hot' : 'ok',
      metricText: stats.isSoftwareGl ? 'Software WebGL Fallback Detected' : 'Hardware GPU WebGL Active',
      explanation:
        'Large uncompressed 4K PNG/TGA textures saturate mobile VRAM bandwidth. Battery Saver mode, background thermal throttling, or browser Software WebGL (SwiftShader) forces CPU rendering and caps FPS.',
      tip: 'Turn off device Battery Saver, keep hardware acceleration enabled in browser settings, and avoid huge unoptimized textures.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/82"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-xl border border-white/45 bg-[#08090c]/95 overflow-hidden neon-ui"
      >
        <div className="h-[2px] w-full neon-laser-bar shrink-0" />

        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-white/20 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 neon-cyan shrink-0" />
            <div className="min-w-0">
              <div className="metallic-title-plate font-display text-xs sm:text-sm font-bold truncate">
                Polygon Count, Bones &amp; Why It Lags
              </div>
              <div className="text-[10.5px] neon-ui/75 truncate mt-0.5">
                Live WebGL geometry, skeleton rig breakdown &amp; lag guide for {stats.activeModelName}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close diagnostics"
            className="w-7 h-7 rounded-md border border-white/45 bg-[#0d1016] neon-cyan flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3 sm:p-4 overflow-y-auto studio-scroll space-y-3">
          {/* Live Telemetry Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2 rounded-lg border border-white/30 bg-[#0b0d12]">
              <div className="text-[9.5px] neon-ui/75">Active Model Polygons</div>
              <div className="font-mono-tabular text-sm font-bold neon-cyan">
                {stats.activeTriangles.toLocaleString()} tris
              </div>
              <div className="text-[9px] font-mono-tabular neon-ui/70">
                {stats.activeVertices.toLocaleString()} verts
              </div>
            </div>

            <div className="p-2 rounded-lg border border-zinc-400/35 bg-[#0b0d12]">
              <div className="text-[9.5px] neon-ui/75">Frame Rendered / Draws</div>
              <div className="font-mono-tabular text-sm font-bold neon-pink">
                {stats.renderedTriangles.toLocaleString()} tris
              </div>
              <div className="text-[9px] font-mono-tabular neon-ui/70">
                {stats.drawCalls} draw calls · {stats.visibleModelCount}/{stats.totalModelCount} visible
              </div>
            </div>

            <div className="p-2 rounded-lg border border-zinc-400/35 bg-[#0b0d12]">
              <div className="text-[9.5px] neon-ui/75">Skeleton &amp; Physics Bones</div>
              <div className="font-mono-tabular text-sm font-bold neon-cyan">
                {stats.activeBones} bones
              </div>
              <div className="text-[9px] font-mono-tabular neon-ui/70">
                {stats.springBones} spring · {stats.ikChains} IK · {stats.grantBones} grant
              </div>
            </div>

            <div className="p-2 rounded-lg border border-white/35 bg-[#0b0d12]">
              <div className="text-[9.5px] neon-ui/75">Performance &amp; DPR</div>
              <div className="font-mono-tabular text-sm font-bold neon-cyan">
                {stats.fps} FPS · {stats.pixelRatio}x
              </div>
              <div className="text-[9px] font-mono-tabular neon-ui/70">
                {stats.isIdleSleeping
                  ? 'Idle Sleep Active'
                  : stats.perfMode === 'helio_60fps'
                    ? 'G96 60FPS Adaptive'
                    : 'Native Max DPR'}
              </div>
            </div>
          </div>

          {/* Extended CPU / GPU / VRAM / Heap Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-tabular">
            <div className="p-2 rounded-lg border border-white/25 bg-[#0a0c10]">
              <div className="text-[9px] neon-ui/70">CPU / P95 Frame</div>
              <div className="text-xs font-bold neon-cyan">
                {(stats.cpuFrameMs ?? 0).toFixed(1)}ms · P95 {(stats.frameP95Ms ?? 0).toFixed(1)}ms
              </div>
              <div className="text-[8.5px] neon-ui/65">
                GPU: {stats.gpuFrameMs != null ? `${stats.gpuFrameMs.toFixed(1)} ms` : 'Timer N/A'}
              </div>
            </div>
            <div className="p-2 rounded-lg border border-white/25 bg-[#0a0c10]">
              <div className="text-[9px] neon-ui/70">GPU VRAM Assets</div>
              <div className="text-xs font-bold neon-pink">
                {stats.gpuTextures ?? 0} tex · {stats.gpuGeometries ?? 0} geo
              </div>
              <div className="text-[8.5px] neon-ui/65">{stats.shaderPrograms ?? 0} shader programs</div>
            </div>
            <div className="p-2 rounded-lg border border-white/25 bg-[#0a0c10]">
              <div className="text-[9px] neon-ui/70">JS Heap &amp; Sleep</div>
              <div className="text-xs font-bold neon-ui">
                {stats.jsHeapMb != null ? `${stats.jsHeapMb.toFixed(0)} MB` : 'N/A'}
              </div>
              <div className="text-[8.5px] neon-ui/65">
                {stats.isIdleSleeping ? 'Loop Sleeping (0% GPU)' : 'Loop Awake'}
              </div>
            </div>
            <div className="p-2 rounded-lg border border-white/25 bg-[#0a0c10]">
              <div className="text-[9px] neon-ui/70">Floor Mirror</div>
              <div className={`text-xs font-bold ${stats.reflectorActive ? 'neon-pink' : 'neon-cyan'}`}>
                {stats.reflectorActive ? 'Reflector ON' : 'Reflector Idle'}
              </div>
              <div className="text-[8.5px] neon-ui/65">
                {stats.reflectorActive ? 'Planar reflection pass active' : 'Zero mirror render cost'}
              </div>
            </div>
          </div>

          {/* Bone & Rig Breakdown */}
          <div className="p-2.5 rounded-lg border border-white/30 bg-[#0a0c10] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="metallic-title-plate min-w-0">
                <Bone className="w-3.5 h-3.5 neon-cyan shrink-0" />
                <span className="text-[11px] font-bold truncate">
                  Bones &amp; Rig Breakdown ({stats.activeModelName})
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={onToggleSkeleton}
                  className={`min-h-[24px] px-2 rounded border text-[10px] font-semibold ${
                    stats.showSkeleton ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/30 bg-[#090b0f] neon-ui'
                  }`}
                >
                  {stats.showSkeleton ? 'Hide Skeleton' : 'Show Skeleton'}
                </button>
                <button
                  onClick={onTogglePhysicsFrozen}
                  className={`min-h-[24px] px-2 rounded border text-[10px] font-semibold ${
                    stats.physicsFrozen ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/30 bg-[#090b0f] neon-ui'
                  }`}
                >
                  {stats.physicsFrozen ? 'Unfreeze Physics' : 'Freeze Physics'}
                </button>
                <button
                  onClick={onToggleFreeViewHud}
                  className={`min-h-[24px] px-2 rounded border text-[10px] font-semibold ${
                    showFreeViewHud ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/30 bg-[#090b0f] neon-ui opacity-70'
                  }`}
                >
                  Poly HUD {showFreeViewHud ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center font-mono-tabular">
              <div className="p-1.5 rounded border border-white/20 bg-[#0d1016]">
                <div className="text-[9px] neon-ui/70">Total Bones</div>
                <div className="text-[11.5px] font-bold neon-cyan">{stats.activeBones}</div>
              </div>
              <div className="p-1.5 rounded border border-white/20 bg-[#0d1016]">
                <div className="text-[9px] neon-ui/70">Physics Nodes</div>
                <div className="text-[11.5px] font-bold neon-pink">{stats.springBones}</div>
              </div>
              <div className="p-1.5 rounded border border-white/20 bg-[#0d1016]">
                <div className="text-[9px] neon-ui/70">IK Chains</div>
                <div className="text-[11.5px] font-bold neon-cyan">{stats.ikChains}</div>
              </div>
              <div className="p-1.5 rounded border border-white/20 bg-[#0d1016]">
                <div className="text-[9px] neon-ui/70">Grant Links</div>
                <div className="text-[11.5px] font-bold neon-pink">{stats.grantBones}</div>
              </div>
              <div className="p-1.5 rounded border border-white/20 bg-[#0d1016]">
                <div className="text-[9px] neon-ui/70">Movable</div>
                <div className="text-[11.5px] font-bold neon-ui">{stats.movableBones}</div>
              </div>
              <div className="p-1.5 rounded border border-white/20 bg-[#0d1016]">
                <div className="text-[9px] neon-ui/70">Morphs / Mats</div>
                <div className="text-[11.5px] font-bold neon-ui">
                  {stats.morphCount}/{stats.materialCount}
                </div>
              </div>
            </div>
          </div>

          {/* 1-Click Quick Boost Bar */}
          <div className="p-2.5 rounded-lg border border-white/30 bg-[#0a0c10] space-y-1.5">
            <div className="metallic-title-plate text-[11px] font-bold">
              <Zap className="w-3.5 h-3.5" />
              <span>1-Click Speed Optimizations</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {stats.perfMode !== 'helio_60fps' && (
                <button
                  onClick={onEnablePerfModeG96}
                  className="min-h-[26px] px-2.5 rounded border border-white bg-zinc-800/85 neon-cyan text-[10px] font-semibold"
                >
                  Enable G96 60FPS Mode
                </button>
              )}
              <button
                onClick={onToggleShadows}
                className={`min-h-[26px] px-2.5 rounded border text-[10px] font-semibold ${
                  stats.shadowsEnabled ? 'border-white bg-zinc-800/85 neon-cyan' : 'border-white/30 bg-[#090b0f] neon-ui'
                }`}
              >
                {stats.shadowsEnabled ? 'Turn Shadows OFF (Fast)' : 'Shadows Already OFF'}
              </button>
              <button
                onClick={() => onSwitchFastShader('unified_mmd')}
                className={`min-h-[26px] px-2.5 rounded border text-[10px] font-semibold flex items-center gap-1 ${
                  stats.shaderId === 'unified_mmd'
                    ? 'border-white bg-zinc-800/85 neon-cyan'
                    : 'border-white/40 bg-[#090b0f] neon-ui'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Studio Unified Shader Active</span>
              </button>
            </div>
          </div>

          {/* Important Things To Know About Why It Sometimes Lags */}
          <div className="space-y-2">
            <div className="metallic-title-plate">
              <ShieldAlert className="w-3.5 h-3.5 neon-cyan" />
              <span className="text-[11.5px] font-bold">
                Important Things to Know About Why It Sometimes Lags
              </span>
            </div>

            <div className="space-y-2">
              {lagReasons.map((card) => {
                const border =
                  card.severity === 'hot'
                    ? 'border-white/65'
                    : card.severity === 'warn'
                      ? 'border-zinc-300/45'
                      : 'border-white/25';
                const badgeCls =
                  card.severity === 'hot'
                    ? 'border-white bg-zinc-800 neon-cyan'
                    : card.severity === 'warn'
                      ? 'border-zinc-300/75 bg-[#0d1016] neon-pink'
                      : 'border-white/40 bg-[#0d1016] neon-ui';
                const badgeText =
                  card.severity === 'hot' ? 'HIGH LOAD' : card.severity === 'warn' ? 'MODERATE' : 'HEALTHY';

                return (
                  <div key={card.id} className={`p-2.5 rounded-lg border ${border} bg-[#0a0c10] space-y-1`}>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold neon-cyan flex items-center gap-1.5">
                        {card.severity !== 'ok' ? (
                          <AlertTriangle className="w-3 h-3 neon-pink shrink-0" />
                        ) : (
                          <Cpu className="w-3 h-3 neon-cyan shrink-0" />
                        )}
                        {card.title}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-tabular font-bold ${badgeCls}`}>
                        {badgeText}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-tabular neon-pink">{card.metricText}</div>
                    <p className="text-[10.5px] neon-ui/90 leading-snug">{card.explanation}</p>
                    <div className="text-[10px] neon-ui/80 leading-snug">
                      <span className="font-semibold text-white">Fix: </span>
                      {card.tip}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
