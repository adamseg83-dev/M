import React from 'react';

export interface NeonOutlineOrbitProps {
  soft?: boolean;
  hideCorners?: boolean;
}

/**
 * Hardware-accelerated orbiting neon laser beam and cyber corner brackets.
 * Renders glowing photon tracers that travel around the perimeter of UI frames.
 */
export const NeonOutlineOrbit: React.FC<NeonOutlineOrbitProps> = React.memo(
  ({ soft = false, hideCorners = false }) => (
    <>
      <span className={`neon-orbit-ring ${soft ? 'neon-orbit-soft' : ''}`} aria-hidden="true">
        <span className="neon-orbit-spinner" />
      </span>
      <span className="neon-orbit-halo" aria-hidden="true">
        <span className="neon-orbit-spinner" />
      </span>
      {!hideCorners && (
        <span className="neon-corner-brackets" aria-hidden="true">
          <span className="neon-corner-tl" />
          <span className="neon-corner-tr" />
          <span className="neon-corner-br" />
          <span className="neon-corner-bl" />
        </span>
      )}
    </>
  )
);
