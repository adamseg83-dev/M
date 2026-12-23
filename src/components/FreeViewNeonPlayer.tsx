import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { FreeViewPlayerConfig } from '../types';

export function formatFreePlayerTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return fallback;
}

export interface FreeViewNeonPlayerProps {
  config: FreeViewPlayerConfig;
  isPlaying: boolean;
  loopPlayback?: boolean;
  playbackSpeed?: number;
  onTogglePlay: () => void;
  onStepFrame?: (deltaFrames: number) => void;
  onToggleLoop?: () => void;
  onSpeedChange?: (speed: number) => void;
  onSeek: (time: number) => void;
  onUpdatePosition: (posX: number, posY: number) => void;
  timeRef: React.RefObject<HTMLSpanElement | null>;
  durationRef: React.RefObject<HTMLSpanElement | null>;
  fillRef: React.RefObject<HTMLDivElement | null>;
  glowFillRef: React.RefObject<HTMLDivElement | null>;
  dotWrapperRef: React.RefObject<HTMLDivElement | null>;
  durationSecRef: React.RefObject<number>;
  initialTime?: number;
  initialDuration?: number;
}

/**
 * Clean Minimal Free-View Timeline: `0:50 -----•------ 3:20`
 * Zero card boxes, zero sharp rectangular glow clip edges, and GPU-only animated neon light beams.
 */
export const FreeViewNeonPlayer: React.FC<FreeViewNeonPlayerProps> = React.memo(
  ({
    config,
    isPlaying,
    onTogglePlay,
    onSeek,
    onUpdatePosition,
    timeRef,
    durationRef,
    fillRef,
    glowFillRef,
    dotWrapperRef,
    durationSecRef,
    initialTime = 0,
    initialDuration = 8,
  }) => {
    const rootRef = useRef<HTMLDivElement>(null);
    const trackHitRef = useRef<HTMLDivElement>(null);
    const [scrubTooltip, setScrubTooltip] = useState<{ pct: number; timeSec: number } | null>(null);

    const dragSessionRef = useRef<{
      pointerId: number;
      startClientX: number;
      startClientY: number;
      originPctX: number;
      originPctY: number;
      lastPctX: number;
      lastPctY: number;
      moved: boolean;
    } | null>(null);

    const seekSessionRef = useRef<{ pointerId: number } | null>(null);

    const onUpdatePosRef = useRef(onUpdatePosition);
    onUpdatePosRef.current = onUpdatePosition;
    const onSeekRef = useRef(onSeek);
    onSeekRef.current = onSeek;

    // Sync initial ratio cleanly on mount using translate3d (never scaleX, preventing flattened pill edges)
    useEffect(() => {
      const dur = Math.max(0.1, durationSecRef.current || initialDuration || 8);
      const ratio = Math.max(0, Math.min(1, initialTime / dur));
      const fillShift = `translate3d(${((ratio - 1) * 100).toFixed(3)}%, 0, 0)`;
      const dotShift = `translate3d(${(ratio * 100).toFixed(3)}%, 0, 0)`;
      if (fillRef.current) fillRef.current.style.transform = fillShift;
      if (glowFillRef.current) glowFillRef.current.style.transform = fillShift;
      if (dotWrapperRef.current) dotWrapperRef.current.style.transform = dotShift;
    }, [dotWrapperRef, durationSecRef, fillRef, glowFillRef, initialDuration, initialTime]);

    const handleMoveStart = useCallback(
      (e: React.PointerEvent<HTMLElement>) => {
        if (!config.draggable) return;
        const target = e.target as HTMLElement | null;
        if (target && target.closest('[data-player-seek="true"], button')) return;

        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }

        dragSessionRef.current = {
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          originPctX: config.posX,
          originPctY: config.posY,
          lastPctX: config.posX,
          lastPctY: config.posY,
          moved: false,
        };
      },
      [config.draggable, config.posX, config.posY]
    );

    const handleMoveDrag = useCallback((e: React.PointerEvent<HTMLElement>) => {
      const s = dragSessionRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      const dx = e.clientX - s.startClientX;
      const dy = e.clientY - s.startClientY;
      if (!s.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      s.moved = true;

      const vw = Math.max(240, window.innerWidth || 412);
      const vh = Math.max(320, window.innerHeight || 915);
      const nextX = Math.max(8, Math.min(92, s.originPctX + (dx / vw) * 100));
      const nextY = Math.max(6, Math.min(94, s.originPctY + (dy / vh) * 100));
      s.lastPctX = nextX;
      s.lastPctY = nextY;

      if (rootRef.current) {
        rootRef.current.style.left = `${nextX.toFixed(2)}%`;
        rootRef.current.style.top = `${nextY.toFixed(2)}%`;
      }
    }, []);

    const handleMoveEnd = useCallback((e: React.PointerEvent<HTMLElement>) => {
      const s = dragSessionRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      dragSessionRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      if (s.moved) {
        onUpdatePosRef.current(
          Number(s.lastPctX.toFixed(1)),
          Number(s.lastPctY.toFixed(1))
        );
      }
    }, []);

    const scrubFromClientX = useCallback(
      (clientX: number) => {
        const track = trackHitRef.current;
        if (!track) return;
        const rect = track.getBoundingClientRect();
        if (rect.width <= 1) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const dur = Math.max(0.1, durationSecRef.current || 8);
        const nextTime = ratio * dur;
        const fillShift = `translate3d(${((ratio - 1) * 100).toFixed(3)}%, 0, 0)`;
        const dotShift = `translate3d(${(ratio * 100).toFixed(3)}%, 0, 0)`;
        if (fillRef.current) fillRef.current.style.transform = fillShift;
        if (glowFillRef.current) glowFillRef.current.style.transform = fillShift;
        if (dotWrapperRef.current) dotWrapperRef.current.style.transform = dotShift;
        if (timeRef.current) timeRef.current.textContent = formatFreePlayerTime(nextTime);
        setScrubTooltip({ pct: ratio * 100, timeSec: nextTime });
        onSeekRef.current(nextTime);
      },
      [dotWrapperRef, durationSecRef, fillRef, glowFillRef, timeRef]
    );

    const handleSeekDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!config.interactiveSeek) return;
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        seekSessionRef.current = { pointerId: e.pointerId };
        scrubFromClientX(e.clientX);
      },
      [config.interactiveSeek, scrubFromClientX]
    );

    const handleSeekMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const s = seekSessionRef.current;
        if (!s || s.pointerId !== e.pointerId) return;
        scrubFromClientX(e.clientX);
      },
      [scrubFromClientX]
    );

    const handleSeekEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      const s = seekSessionRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      seekSessionRef.current = null;
      setScrubTooltip(null);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }, []);

    const neonAnimEnabled = config.neonAnimEnabled !== false;
    const neonAnimSpeed = Math.max(0.25, Math.min(3.5, config.neonAnimSpeed ?? 1.0));
    const animDurationSec = (2.2 / neonAnimSpeed).toFixed(2);

    const styles = useMemo(() => {
      const [lr, lg, lb] = hexToRgbTuple(config.lineColor, [0, 240, 255]);
      const [tr, tg, tb] = hexToRgbTuple(config.trackBgColor, [22, 50, 66]);
      const [dr, dg, db] = hexToRgbTuple(config.dotColor, [255, 46, 147]);
      const [nr, ng, nb] = hexToRgbTuple(config.numberColor, [0, 240, 255]);

      const glowStrength = Math.max(0, config.lineGlowStrength);
      const glowAlpha = Math.min(0.88, 0.14 + glowStrength * 0.24);
      const glowBandHeightPx = Math.max(
        config.lineHeightPx + 10,
        Math.round(config.lineHeightPx * 3 + glowStrength * 8)
      );
      const trackAuraHeightPx = Math.max(10, Math.round(glowBandHeightPx * 0.65));
      const bloomOpacity = Math.min(1.0, config.dotBloomIntensity * 0.56);
      const numberGlowRadius = Math.round(4 + glowStrength * 4.5);
      const numberShadow =
        glowStrength > 0.05
          ? `0 1px 2px rgba(0,0,0,0.95), 0 0 ${numberGlowRadius}px rgba(${nr},${ng},${nb},${Math.min(
              0.85,
              0.28 + glowStrength * 0.22
            ).toFixed(2)})`
          : '0 1px 2px rgba(0,0,0,0.95)';

      // Smooth repeating light-wave gradients (used inside 200% seamless loop strips)
      const activeBeamGradient = `linear-gradient(90deg,
        rgba(${lr},${lg},${lb},0.92) 0%,
        rgba(255,255,255,0.98) 12%,
        rgba(${dr},${dg},${db},0.96) 24%,
        rgba(${lr},${lg},${lb},0.94) 38%,
        rgba(255,255,255,0.98) 50%,
        rgba(${dr},${dg},${db},0.96) 62%,
        rgba(${lr},${lg},${lb},0.94) 76%,
        rgba(255,255,255,0.98) 88%,
        rgba(${lr},${lg},${lb},0.92) 100%)`;

      const staticCoreBg = `linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(${lr},${lg},${lb},1) 52%, rgba(${lr},${lg},${lb},0.92) 100%)`;

      const glowWaveGradient = `linear-gradient(90deg,
        rgba(${lr},${lg},${lb},${(glowAlpha * 0.55).toFixed(2)}) 0%,
        rgba(${lr},${lg},${lb},${glowAlpha.toFixed(2)}) 14%,
        rgba(${dr},${dg},${db},${(glowAlpha * 0.85).toFixed(2)}) 26%,
        rgba(${lr},${lg},${lb},${(glowAlpha * 0.45).toFixed(2)}) 38%,
        rgba(${lr},${lg},${lb},${glowAlpha.toFixed(2)}) 50%,
        rgba(${dr},${dg},${db},${(glowAlpha * 0.85).toFixed(2)}) 64%,
        rgba(${lr},${lg},${lb},${(glowAlpha * 0.45).toFixed(2)}) 78%,
        rgba(${lr},${lg},${lb},${glowAlpha.toFixed(2)}) 90%,
        rgba(${lr},${lg},${lb},${(glowAlpha * 0.55).toFixed(2)}) 100%)`;

      const trackShimmerGradient = `linear-gradient(90deg,
        rgba(${lr},${lg},${lb},0.06) 0%,
        rgba(${lr},${lg},${lb},0.28) 18%,
        rgba(${dr},${dg},${db},0.18) 32%,
        rgba(${lr},${lg},${lb},0.05) 50%,
        rgba(${lr},${lg},${lb},0.28) 68%,
        rgba(${dr},${dg},${db},0.18) 82%,
        rgba(${lr},${lg},${lb},0.06) 100%)`;

      // Combined feathered X & Y masks eliminate ALL rectangular box cut-offs!
      const horizEdgeMask =
        'linear-gradient(90deg, transparent 0%, #000 7%, #000 93%, transparent 100%)';
      const verticalSoftMask =
        'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.45) 32%, #000 50%, rgba(0,0,0,0.45) 68%, transparent 100%)';
      const activeTipMask =
        'linear-gradient(90deg, transparent 0%, #000 5%, #000 88%, transparent 100%)';

      return {
        glowBandHeightPx,
        trackAuraHeightPx,
        activeBeamGradient,
        staticCoreBg,
        glowWaveGradient,
        trackShimmerGradient,
        horizEdgeMask,
        verticalSoftMask,
        activeTipMask,
        trackBaseBg: `rgba(${tr},${tg},${tb},0.82)`,
        trackAuraBg: `rgba(${lr},${lg},${lb},${Math.min(0.24, 0.05 + glowStrength * 0.07).toFixed(2)})`,
        dotBloomBg: `radial-gradient(circle, rgba(255,255,255,${Math.min(0.95, bloomOpacity).toFixed(2)}) 0%, rgba(${dr},${dg},${db},${Math.min(0.9, bloomOpacity).toFixed(2)}) 26%, rgba(${dr},${dg},${db},${(bloomOpacity * 0.42).toFixed(2)}) 54%, rgba(${dr},${dg},${db},0.08) 76%, transparent 92%)`,
        dotCoreBg: `radial-gradient(circle, #ffffff 0%, #ffffff 34%, rgba(${dr},${dg},${db},1) 76%, rgba(${dr},${dg},${db},0.92) 100%)`,
        numberStyle: {
          color: config.numberColor,
          fontSize: `${config.numberSizePx}px`,
          textShadow: numberShadow,
        } as React.CSSProperties,
      };
    }, [
      config.dotBloomIntensity,
      config.dotColor,
      config.lineColor,
      config.lineGlowStrength,
      config.lineHeightPx,
      config.numberColor,
      config.numberSizePx,
      config.trackBgColor,
    ]);

    if (!config.enabled) return null;

    const clampedPosX = Math.max(8, Math.min(92, config.posX));
    const clampedPosY = Math.max(6, Math.min(94, config.posY));

    return (
      <div
        ref={rootRef}
        onPointerDown={handleMoveStart}
        onPointerMove={handleMoveDrag}
        onPointerUp={handleMoveEnd}
        onPointerCancel={handleMoveEnd}
        style={
          {
            left: `${clampedPosX}%`,
            top: `${clampedPosY}%`,
            width: `${config.widthPct}vw`,
            maxWidth: 'min(94vw, 480px)',
            opacity: config.opacity,
            transform: `translate3d(-50%, -50%, 0) scale(${config.scale})`,
            transformOrigin: 'center center',
            '--fvp-anim-duration': `${animDurationSec}s`,
          } as React.CSSProperties
        }
        className={`fixed z-20 select-none pointer-events-auto flex items-center gap-2 ${
          config.draggable ? 'touch-none' : ''
        }`}
      >
        {config.showPlayPauseBtn && (
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            style={{ color: config.numberColor, textShadow: styles.numberStyle.textShadow }}
            className="min-w-[32px] min-h-[36px] flex items-center justify-center shrink-0 active:scale-90 transition-transform"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
        )}

        {/* Left Timestamp (e.g. 0:50) */}
        <span
          ref={timeRef}
          style={styles.numberStyle}
          className={`font-mono-tabular font-bold leading-none tracking-tight shrink-0 min-w-[3.4ch] text-right ${
            config.draggable ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {formatFreePlayerTime(initialTime)}
        </span>

        {/* Clean Neon Line + Dot "•" Interactive Track */}
        <div
          ref={trackHitRef}
          data-player-seek="true"
          role="slider"
          aria-label="Free view playback seek bar"
          onPointerDown={handleSeekDown}
          onPointerMove={handleSeekMove}
          onPointerUp={handleSeekEnd}
          onPointerCancel={handleSeekEnd}
          className={`relative flex-1 min-w-[72px] h-[38px] flex items-center touch-none ${
            config.interactiveSeek ? 'cursor-pointer' : 'pointer-events-none'
          }`}
        >
          {scrubTooltip && (
            <div
              style={{
                left: `${scrubTooltip.pct.toFixed(2)}%`,
                transform: 'translate3d(-50%, -100%, 0)',
                color: config.numberColor,
              }}
              className="absolute -top-0.5 px-2 py-0.5 rounded-full bg-[#090d16]/95 border border-white/25 text-[11px] font-mono-tabular font-bold leading-none whitespace-nowrap pointer-events-none"
            >
              {formatFreePlayerTime(scrubTooltip.timeSec)} · F{Math.round(scrubTooltip.timeSec * 30)}
            </div>
          )}

          {/* Layer 1: Feathered Ambient Aura Along Full Line (Zero Rectangular Ends) */}
          <div
            style={{
              height: `${styles.trackAuraHeightPx}px`,
              maskImage: styles.horizEdgeMask,
              WebkitMaskImage: styles.horizEdgeMask,
            }}
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden pointer-events-none"
          >
            <div
              style={{
                background: styles.trackAuraBg,
                maskImage: styles.verticalSoftMask,
                WebkitMaskImage: styles.verticalSoftMask,
              }}
              className="w-full h-full"
            />
          </div>

          {/* Layer 2: Unfilled Base Track + Subtle Animated Neon Shimmer */}
          <div
            style={{
              height: `${config.lineHeightPx}px`,
              backgroundColor: styles.trackBaseBg,
            }}
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full overflow-hidden pointer-events-none"
          >
            {neonAnimEnabled && (
              <div
                style={{ background: styles.trackShimmerGradient }}
                className="w-[200%] h-full fvp-track-flow"
              />
            )}
          </div>

          {/* Layer 3: Feathered Active Neon Glow Aura (Clamped + Soft Masked at Both Ends & Vert Edges) */}
          {config.lineGlowStrength > 0.02 && (
            <div
              style={{
                height: `${styles.glowBandHeightPx}px`,
                maskImage: styles.horizEdgeMask,
                WebkitMaskImage: styles.horizEdgeMask,
              }}
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden pointer-events-none"
            >
              <div
                style={{
                  maskImage: styles.verticalSoftMask,
                  WebkitMaskImage: styles.verticalSoftMask,
                }}
                className="w-full h-full"
              >
                <div
                  ref={glowFillRef}
                  style={{
                    transform: 'translate3d(-100%, 0, 0)',
                    willChange: 'transform',
                    maskImage: styles.activeTipMask,
                    WebkitMaskImage: styles.activeTipMask,
                  }}
                  className="w-full h-full overflow-hidden"
                >
                  <div
                    style={{
                      background: styles.glowWaveGradient,
                    }}
                    className={neonAnimEnabled ? 'w-[200%] h-full fvp-beam-flow' : 'w-full h-full'}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Layer 4: Crisp Rounded Active Neon Tube Core with Animated Flowing Light Beams */}
          <div
            style={{ height: `${config.lineHeightPx}px` }}
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full overflow-hidden pointer-events-none"
          >
            <div
              ref={fillRef}
              style={{
                transform: 'translate3d(-100%, 0, 0)',
                willChange: 'transform',
              }}
              className="w-full h-full rounded-full overflow-hidden"
            >
              <div
                style={{
                  background: neonAnimEnabled ? styles.activeBeamGradient : styles.staticCoreBg,
                }}
                className={neonAnimEnabled ? 'w-[200%] h-full fvp-beam-flow' : 'w-full h-full'}
              />
            </div>
          </div>

          {/* Layer 5: Glowing Neon Dot "•" with Breathing Radial Halo */}
          <div
            ref={dotWrapperRef}
            style={{
              transform: 'translate3d(0%, 0, 0)',
              willChange: 'transform',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {config.dotBloomIntensity > 0.02 && (
              <div
                style={{
                  left: 0,
                  top: '50%',
                  width: `${config.dotBloomSizePx}px`,
                  height: `${config.dotBloomSizePx}px`,
                  background: styles.dotBloomBg,
                  transform: 'translate3d(-50%, -50%, 0)',
                }}
                className={`absolute rounded-full pointer-events-none ${
                  neonAnimEnabled ? 'fvp-dot-pulse' : ''
                }`}
              />
            )}
            <div
              style={{
                left: 0,
                top: '50%',
                width: `${config.dotSizePx}px`,
                height: `${config.dotSizePx}px`,
                background: styles.dotCoreBg,
                transform: 'translate3d(-50%, -50%, 0)',
              }}
              className="absolute rounded-full pointer-events-none"
            />
          </div>
        </div>

        {/* Right Total Duration (e.g. 3:20) */}
        <span
          ref={durationRef}
          style={styles.numberStyle}
          className={`font-mono-tabular font-bold leading-none tracking-tight shrink-0 min-w-[3.4ch] text-left ${
            config.draggable ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {formatFreePlayerTime(initialDuration)}
        </span>
      </div>
    );
  }
);
