import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Zap } from 'lucide-react';

interface WalkModePadProps {
  side?: 'left' | 'right';
  hudScale?: number;
  bottomOffset?: number;
  onMove: (strafeX: number, moveZ: number, vertY: number, sprint: boolean) => void;
  onAdjustHeight: (delta: number) => void;
  onResetPosition: () => void;
}

const PAD_RADIUS = 34;

export const WalkModePad: React.FC<WalkModePadProps> = ({
  side = 'right',
  hudScale = 1,
  bottomOffset = 0,
  onMove,
  onAdjustHeight,
  onResetPosition,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const vecRef = useRef({ x: 0, z: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprint, setSprint] = useState(false);

  const emit = useCallback(
    (x: number, z: number, nextSprint: boolean) => {
      vecRef.current = { x, z };
      onMove(x, z, 0, nextSprint);
    },
    [onMove]
  );

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = (clientX - cx) / Math.max(0.5, rect.width / 84);
      let dy = (clientY - cy) / Math.max(0.5, rect.height / 84);
      const dist = Math.hypot(dx, dy);
      if (dist > PAD_RADIUS) {
        dx = (dx / dist) * PAD_RADIUS;
        dy = (dy / dist) * PAD_RADIUS;
      }
      setKnob({ x: dx, y: dy });
      emit(dx / PAD_RADIUS, -dy / PAD_RADIUS, sprint);
    },
    [emit, sprint]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    activePointerRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer
    }
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer
    }
    setKnob({ x: 0, y: 0 });
    emit(0, 0, sprint);
  };

  const handleToggleSprint = () => {
    setSprint((prev) => {
      const next = !prev;
      onMove(vecRef.current.x, vecRef.current.z, 0, next);
      return next;
    });
  };

  useEffect(() => {
    return () => {
      onMove(0, 0, 0, false);
    };
  }, [onMove]);

  return (
    <div
      style={{
        transform: `scale(${hudScale})`,
        ...(side === 'right'
          ? { right: 'max(10px, env(safe-area-inset-right, 10px))' }
          : { left: 'max(10px, env(safe-area-inset-left, 10px))' }),
        bottom: `calc(max(12px, env(safe-area-inset-bottom, 12px)) + ${bottomOffset}px)`,
      }}
      className={`fixed z-20 flex items-end gap-2 pointer-events-none select-none ${
        side === 'right' ? 'origin-bottom-right' : 'origin-bottom-left flex-row-reverse'
      }`}
    >
      <div className="flex flex-col gap-1 pointer-events-auto">
        <button
          type="button"
          onClick={handleToggleSprint}
          title="Walk / Run Speed (Shift)"
          className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors active:scale-90 ${
            sprint
              ? 'border-cyan-300 bg-cyan-950/75 text-cyan-200 shadow-[0_0_8px_rgba(102,247,255,0.45)]'
              : 'border-white/35 bg-[#0a0d14]/70 text-white/80'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAdjustHeight(0.18)}
          title="Raise Eye Height (E)"
          className="w-7 h-7 rounded-full border border-white/35 bg-[#0a0d14]/70 text-white/85 flex items-center justify-center active:scale-90"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onAdjustHeight(-0.18)}
          title="Lower Eye Height (Q)"
          className="w-7 h-7 rounded-full border border-white/35 bg-[#0a0d14]/70 text-white/85 flex items-center justify-center active:scale-90"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onResetPosition}
          title="Reset Walk Position in Front of Model"
          className="w-7 h-7 rounded-full border border-white/35 bg-[#0a0d14]/70 text-cyan-200 flex items-center justify-center active:scale-90"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      <div className="flex flex-col items-center gap-1 pointer-events-auto">
        <div
          ref={padRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ touchAction: 'none' }}
          className="relative w-[84px] h-[84px] rounded-full border border-cyan-300/55 bg-[#080b12]/55 backdrop-blur-sm shadow-[0_0_16px_rgba(102,247,255,0.18)] flex items-center justify-center"
        >
          <div className="w-12 h-12 rounded-full border border-white/15 pointer-events-none" />
          <div
            style={{
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
            className="absolute w-9 h-9 rounded-full border border-cyan-200/85 bg-cyan-400/25 shadow-[0_0_10px_rgba(102,247,255,0.45)] pointer-events-none flex items-center justify-center"
          >
            <span className="text-[9px] font-bold tracking-wider text-cyan-100">W</span>
          </div>
        </div>
        <span className="text-[8.5px] font-semibold tracking-wide text-white/65 bg-black/45 px-1.5 py-0.5 rounded">
          WALK · DRAG LOOK
        </span>
      </div>
    </div>
  );
};
