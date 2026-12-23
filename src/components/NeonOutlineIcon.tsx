import React from 'react';

export interface NeonOutlineIconProps {
  /** Base size classes for the icon layers (e.g. "w-5 h-5" or "w-3.5 h-3.5"). */
  sizeClass?: string;
  /** Adjustable core line stroke thickness (outer glow rings scale proportionally). */
  strokeWidth?: number;
  /** Render callback receiving exact className and strokeWidth for each concentric neon outline layer. */
  renderIcon: (className: string, strokeWidth: number) => React.ReactNode;
}

/**
 * Zero-bloom, zero-Gaussian-blur glowing neon outline icon.
 * Stacks 3 concentric pure-vector stroke layers and animates ONLY GPU opacity/scale
 * so mobile WebGL viewports stay locked at full FPS with razor-sharp neon outlines.
 */
export const NeonOutlineIcon: React.FC<NeonOutlineIconProps> = React.memo(
  ({ sizeClass = 'w-5 h-5', strokeWidth = 1.35, renderIcon }) => {
    const coreSw = Math.max(0.75, Math.min(2.6, strokeWidth));
    const midSw = Number((coreSw * 1.78).toFixed(2));
    const outerSw = Number((coreSw * 2.96).toFixed(2));
    return (
      <span className={`relative inline-flex items-center justify-center ${sizeClass} pointer-events-none`}>
        <span className="absolute inset-0 flex items-center justify-center hud-neon-outline-outer" aria-hidden="true">
          {renderIcon(`${sizeClass} block overflow-visible`, outerSw)}
        </span>
        <span className="absolute inset-0 flex items-center justify-center hud-neon-outline-mid" aria-hidden="true">
          {renderIcon(`${sizeClass} block overflow-visible`, midSw)}
        </span>
        <span className="relative z-10 flex items-center justify-center hud-neon-outline-core">
          {renderIcon(`${sizeClass} block overflow-visible`, coreSw)}
        </span>
      </span>
    );
  }
);
