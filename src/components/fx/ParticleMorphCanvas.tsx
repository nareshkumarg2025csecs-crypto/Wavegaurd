import React, { useEffect, useRef } from 'react';

export type MorphShape = 'WAVE' | 'BUOY' | 'COIL' | 'RADAR' | 'SPHERE';

interface ParticleMorphCanvasProps {
  shape: MorphShape;
  waveHeightCm?: number;
  powerW?: number;
  isAlert?: boolean;
  active?: boolean;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  size: number;
  hue: 'emerald' | 'cyan' | 'amber' | 'red';
  seed: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

const COUNT = 220;

export const ParticleMorphCanvas: React.FC<ParticleMorphCanvasProps> = ({
  shape,
  waveHeightCm = 3.5,
  powerW = 0.5,
  isAlert = false,
  active = true,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({
    shape,
    waveHeightCm,
    powerW,
    isAlert,
    active,
  });
  stateRef.current = { shape, waveHeightCm, powerW, isAlert, active };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let t = 0;
    let pointer = { x: -9999, y: -9999, inside: false };
    const ripples: Ripple[] = [];

    const particles: Particle[] = Array.from({ length: COUNT }, (_, i) => {
      const r = Math.random();
      return {
        x: Math.random() * 800,
        y: Math.random() * 340,
        z: (i / COUNT) * 2 - 1,
        vx: 0,
        vy: 0,
        tx: 400,
        ty: 170,
        size: 1.15 + Math.random() * 1.45,
        hue: r < 0.58 ? 'emerald' : r < 0.9 ? 'cyan' : 'amber',
        seed: i * 1.6180339,
      };
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // Pointer listeners on parent container so overlays remain clickable
    const parent = canvas.parentElement;
    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.inside = true;
    };
    const onLeave = () => {
      pointer.inside = false;
      pointer.x = -9999;
      pointer.y = -9999;
    };
    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      ripples.push({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        r: 8,
        alpha: 0.75,
      });
    };
    parent?.addEventListener('mousemove', onMove);
    parent?.addEventListener('mouseleave', onLeave);
    parent?.addEventListener('click', onClick);

    const computeTarget = (i: number, curShape: MorphShape, time: number) => {
      const cx = width * 0.51;
      const cy = height * 0.51;
      const s = stateRef.current;
      const waveAmp = Math.max(14, Math.min(54, s.waveHeightCm * 8.5));

      if (curShape === 'WAVE') {
        const cols = 22;
        const rows = Math.ceil(COUNT / cols);
        const col = i % cols;
        const row = Math.floor(i / cols);
        const nx = col / (cols - 1);
        const nz = row / Math.max(1, rows - 1);
        const x = width * (0.06 + nx * 0.88);
        const depthOffset = (nz - 0.5) * height * 0.56;
        const y =
          cy +
          depthOffset * 0.78 +
          Math.sin(nx * 9.5 - time * 1.9 + nz * 2.4) * waveAmp * (0.45 + nz * 0.55) +
          Math.cos(nx * 4.5 + time * 1.1) * waveAmp * 0.25;
        return { x, y };
      }

      if (curShape === 'BUOY') {
        // White rectangular box outline + vertical rod + submerged coil ring
        const bob = Math.sin(time * 1.8) * Math.min(18, s.waveHeightCm * 2.4);
        const rot = time * 0.45;
        let lx = 0;
        let ly = 0;
        let lz = 0;
        if (i < 110) {
          // Rectangular floating buoy prism
          const edge = i % 12;
          const u = ((Math.floor(i / 12) % 10) / 9) * 2 - 1;
          const bx = 76;
          const by = 24;
          const bz = 52;
          if (edge === 0) { lx = u * bx; ly = -by; lz = -bz; }
          else if (edge === 1) { lx = u * bx; ly = -by; lz = bz; }
          else if (edge === 2) { lx = u * bx; ly = by; lz = -bz; }
          else if (edge === 3) { lx = u * bx; ly = by; lz = bz; }
          else if (edge === 4) { lx = -bx; ly = -by; lz = u * bz; }
          else if (edge === 5) { lx = bx; ly = -by; lz = u * bz; }
          else if (edge === 6) { lx = -bx; ly = by; lz = u * bz; }
          else if (edge === 7) { lx = bx; ly = by; lz = u * bz; }
          else if (edge === 8) { lx = -bx; ly = u * by; lz = -bz; }
          else if (edge === 9) { lx = bx; ly = u * by; lz = -bz; }
          else if (edge === 10) { lx = -bx; ly = u * by; lz = bz; }
          else { lx = bx; ly = u * by; lz = bz; }
          ly -= 28;
        } else if (i < 145) {
          // Central vertical rod
          const u = (i - 110) / 35;
          lx = 0;
          ly = -4 + u * 105;
          lz = 0;
        } else {
          // Submerged circular induction coil stack
          const u = (i - 145) / (COUNT - 145);
          const ang = u * Math.PI * 10 + time * 1.4;
          const rad = 34 + Math.sin(u * Math.PI) * 10;
          lx = Math.cos(ang) * rad;
          lz = Math.sin(ang) * rad;
          ly = 36 + u * 56 - bob * 0.65;
        }
        const rx = lx * Math.cos(rot) - lz * Math.sin(rot);
        const rz = lx * Math.sin(rot) + lz * Math.cos(rot);
        const persp = 360 / (360 + rz);
        return { x: cx + rx * persp, y: cy + (ly + bob) * persp };
      }

      if (curShape === 'COIL') {
        // Double-helix linear electromagnetic induction coil + oscillating flux
        const u = i / COUNT;
        const strand = i % 2 === 0 ? 1 : -1;
        const turns = 7.5;
        const ang = u * Math.PI * 2 * turns + time * (1.2 + Math.min(2, s.powerW * 0.14)) * strand;
        const radiusX = Math.min(width * 0.22, 130) * (0.78 + 0.22 * Math.sin(u * Math.PI));
        const pulse = 1 + Math.sin(time * 3.5 + u * 6) * 0.08;
        const x = cx + (u - 0.5) * width * 0.72;
        const y = cy + Math.sin(ang) * radiusX * 0.52 * pulse * strand;
        return { x, y };
      }

      if (curShape === 'RADAR') {
        const rings = 5;
        const ring = i % rings;
        const rad = 28 + ring * Math.min(width, height) * 0.095;
        const ang = (i / COUNT) * Math.PI * 2 * rings + time * (0.28 + ring * 0.06) * (ring % 2 === 0 ? 1 : -1);
        return { x: cx + Math.cos(ang) * rad * 1.15, y: cy + Math.sin(ang) * rad * 0.88 };
      }

      // SPHERE: rotating Fibonacci ocean globe
      const golden = Math.PI * (3 - Math.sqrt(5));
      const yUnit = 1 - (i / (COUNT - 1)) * 2;
      const rRing = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const theta = golden * i + time * 0.35;
      const rGlobe = Math.min(width, height) * 0.39;
      const x3 = Math.cos(theta) * rRing * rGlobe;
      const z3 = Math.sin(theta) * rRing * rGlobe;
      const y3 = yUnit * rGlobe;
      const persp = 420 / (420 + z3);
      return { x: cx + x3 * persp, y: cy + y3 * persp };
    };

    const getColor = (hue: Particle['hue'], alert: boolean, alpha: number) => {
      if (alert && hue === 'amber') return `rgba(239, 68, 68, ${alpha})`;
      if (hue === 'emerald') return `rgba(34, 197, 94, ${alpha})`;
      if (hue === 'cyan') return `rgba(56, 189, 248, ${alpha})`;
      return `rgba(245, 158, 11, ${alpha})`;
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden || !stateRef.current.active) return;

      t += prefersReduced ? 0.005 : 0.018;
      ctx.clearRect(0, 0, width, height);

      const curShape = stateRef.current.shape;
      const alert = stateRef.current.isAlert;

      // Update particle spring physics
      for (let i = 0; i < COUNT; i++) {
        const p = particles[i];
        const target = computeTarget(i, curShape, t);
        p.tx = target.x;
        p.ty = target.y;

        // Smooth morphing spring
        p.vx += (p.tx - p.x) * 0.068;
        p.vy += (p.ty - p.y) * 0.068;

        // Cursor magnetic repulsion
        if (pointer.inside) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 4 && d2 < 9500) {
            const d = Math.sqrt(d2);
            const force = (1 - d / 97.5) * 3.8;
            p.vx += (dx / d) * force;
            p.vy += (dy / d) * force;
          }
        }

        // Click sonar ripple push
        for (let rIdx = 0; rIdx < ripples.length; rIdx++) {
          const rp = ripples[rIdx];
          const dx = p.x - rp.x;
          const dy = p.y - rp.y;
          const dist = Math.hypot(dx, dy);
          if (Math.abs(dist - rp.r) < 18 && dist > 1) {
            p.vx += (dx / dist) * 1.4;
            p.vy += (dy / dist) * 1.4;
          }
        }

        p.vx *= 0.82;
        p.vy *= 0.82;
        p.x += p.vx;
        p.y += p.vy;
      }

      // Faint constellation links between close neighbors (lightweight O(n) stride)
      ctx.lineWidth = 0.7;
      for (let i = 0; i < COUNT; i++) {
        const a = particles[i];
        for (let j = i + 1; j < Math.min(COUNT, i + 7); j++) {
          const b = particles[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 62) {
            const alpha = (1 - dist / 62) * (alert ? 0.24 : 0.16);
            ctx.strokeStyle = alert ? `rgba(239, 68, 68, ${alpha})` : `rgba(56, 189, 248, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw glowing particles
      for (let i = 0; i < COUNT; i++) {
        const p = particles[i];
        const glow = 0.45 + 0.35 * Math.sin(t * 2.6 + p.seed);
        ctx.fillStyle = getColor(p.hue, alert, glow);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw sonar click ripples
      for (let rIdx = ripples.length - 1; rIdx >= 0; rIdx--) {
        const rp = ripples[rIdx];
        rp.r += 4.2;
        rp.alpha -= 0.018;
        if (rp.alpha <= 0) {
          ripples.splice(rIdx, 1);
          continue;
        }
        ctx.strokeStyle = alert
          ? `rgba(239, 68, 68, ${rp.alpha})`
          : `rgba(34, 197, 94, ${rp.alpha})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      parent?.removeEventListener('mousemove', onMove);
      parent?.removeEventListener('mouseleave', onLeave);
      parent?.removeEventListener('click', onClick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none block w-full h-full ${className}`}
      aria-hidden="true"
    />
  );
};
