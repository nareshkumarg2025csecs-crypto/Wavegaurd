import React, { useEffect, useRef } from 'react';

interface EnergyFlowCanvasProps {
  powerW?: number;
  active?: boolean;
}

/**
 * Compact animated energy & signal flow bus (BUOY -> COIL -> RECT -> ESP32).
 */
export const EnergyFlowCanvas: React.FC<EnergyFlowCanvasProps> = ({
  powerW = 5,
  active = true,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ powerW, active });
  stateRef.current = { powerW, active };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    let w = 0;
    const h = 44;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nodes = ['BUOY', 'COIL', 'RECT', 'ESP32'];
    const colors = ['#00E5FF', '#F59E0B', '#2DD4BF', '#A78BFA'];

    const resize = () => {
      w = Math.max(1, canvas.clientWidth);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const spd = stateRef.current.active ? 0.008 + Math.min(0.015, stateRef.current.powerW * 0.001) : 0;
      t = (t + spd) % 1;
      ctx.clearRect(0, 0, w, h);

      const pad = 22;
      const span = w - pad * 2;
      const y = 16;

      // Base glowing track
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();

      // Traveling energy pulses
      for (let p = 0; p < 3; p++) {
        const u = (t + p / 3) % 1;
        const px = pad + u * span;
        ctx.fillStyle = stateRef.current.active ? '#00E5FF' : '#EF4444';
        ctx.shadowColor = stateRef.current.active ? '#00E5FF' : '#EF4444';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(px, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Nodes & crisp high-contrast labels
      ctx.font = '600 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      nodes.forEach((lbl, i) => {
        const nx = pad + (i / (nodes.length - 1)) * span;
        ctx.fillStyle = '#0A0E14';
        ctx.strokeStyle = colors[i];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(nx, y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(lbl, nx, 36);
      });
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="block w-full" style={{ height: 44 }} aria-hidden="true" />;
};
