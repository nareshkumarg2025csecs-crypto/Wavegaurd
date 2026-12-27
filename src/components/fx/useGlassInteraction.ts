import { useCallback } from 'react';
import type React from 'react';

/**
 * Updates CSS vars (--mx, --my, --rx, --ry) on hover for liquid-glass
 * specular spotlight tracking and subtle clamped 3D card tilt.
 */
export function useGlassInteraction(maxTiltDeg = 3.2) {
  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const nx = (x / rect.width) * 2 - 1; // -1..1
      const ny = (y / rect.height) * 2 - 1; // -1..1

      el.style.setProperty('--mx', `${x.toFixed(1)}px`);
      el.style.setProperty('--my', `${y.toFixed(1)}px`);
      el.style.setProperty('--rx', `${(-ny * maxTiltDeg).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(nx * maxTiltDeg).toFixed(2)}deg`);
    },
    [maxTiltDeg]
  );

  const onMouseLeave = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }, []);

  return { onMouseMove, onMouseLeave };
}
