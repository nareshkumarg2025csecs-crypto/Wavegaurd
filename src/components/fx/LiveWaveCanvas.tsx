import React, { useEffect, useRef } from 'react';

interface LiveWaveCanvasProps {
  amplitude?: number; // e.g., wave height cm
  color?: string;
  secondaryColor?: string;
  height?: number;
}

/**
 * Compact live dual-harmonic oscilloscope ribbon canvas synced to telemetry.
 */
export const LiveWaveCanvas: React.FC<LiveWaveCanvasProps> = ({
  amplitude = 3.5,
  color = '#38BDF8',
  secondaryColor = '#22C55E',
  height = 36,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const ampRef = useRef(amplitude);
  ampRef.current = amplitude;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let phase = 0;
    let w = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = Math.max(1, canvas.clientWidth);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const drawRibbon = (freq: number, speed: number, scale: number, stroke: string, alpha: number) => {
      const mid = height / 2;
      const a = Math.min(height * 0.38, Math.max(4, ampRef.current * scale));
      ctx.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const y = mid + Math.sin((x / w) * Math.PI * freq - phase * speed) * a;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = stroke;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      phase += 0.055;
      ctx.clearRect(0, 0, w, height);
      drawRibbon(4.2, 1.0, 2.3, color, 0.9);
      drawRibbon(6.0, 1.35, 1.4, secondaryColor, 0.55);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [color, secondaryColor, height]);

  return (
    <canvas
      ref={ref}
      className="block w-full"
      style={{ height }}
      aria-hidden="true"
    />
  );
};
