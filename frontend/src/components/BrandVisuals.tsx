import React, { useEffect, useRef } from 'react';

export function VeloraLogo({ size = 24, showWordmark = true }: { size?: number; showWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="10.5" height="10.5" rx="3" fill="#059669" />
        <rect x="15.5" y="2" width="10.5" height="10.5" rx="3" fill="#10b981" fillOpacity="0.35" />
        <rect x="15.5" y="15.5" width="10.5" height="10.5" rx="3" fill="#161616" />
      </svg>
      {showWordmark && (
        <span className="text-[20px] font-semibold tracking-[-0.03em] text-[#0b0b0b]">
          velora
        </span>
      )}
    </span>
  );
}

/**
 * Exact Explee-style symmetrical flanking funnel <canvas> anchored directly to the
 * LEFT (right-full) and RIGHT (left-full rotate-180) of the 480px hero search bar.
 * Draws 12 smooth curved funnel lines fanning vertically from the outer viewport edge
 * into the 58px-tall search bar edge, with animated gray & emerald square particles.
 */
export function HeroFunnelCanvas({ side }: { side: 'left' | 'right' }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 480;
    const H = 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const numLines = 12;
    const lines = Array.from({ length: numLines }, (_, i) => {
      const frac = i / (numLines - 1); // 0..1
      const yStart = 20 + frac * (H - 40); // outer edge spread
      const yEnd = H / 2 - 22 + frac * 44; // converged into 58px search bar edge
      return {
        x0: 0,
        y0: yStart,
        cp1x: W * 0.42,
        cp1y: yStart,
        cp2x: W * 0.64,
        cp2y: yEnd,
        x1: W,
        y1: yEnd,
      };
    });

    const particles = Array.from({ length: 28 }, (_, i) => ({
      lineIdx: i % numLines,
      t: (i * 0.17) % 1,
      speed: 0.0022 + (i % 5) * 0.00045,
      emerald: i % 3 === 0,
      size: i % 3 === 0 ? 4.5 : 3.5,
    }));

    const evalCubic = (
      p0: number,
      p1: number,
      p2: number,
      p3: number,
      t: number
    ) => {
      const mt = 1 - t;
      return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
    };

    let animId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, W, H);

      // Draw smooth funnel curves fading from outer edge (x=0) to search bar (x=W)
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.28, 'rgba(0, 0, 0, 0.065)');
      grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.095)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.04)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1;

      for (const l of lines) {
        ctx.beginPath();
        ctx.moveTo(l.x0, l.y0);
        ctx.bezierCurveTo(l.cp1x, l.cp1y, l.cp2x, l.cp2y, l.x1, l.y1);
        ctx.stroke();
      }

      // Animated square particles flowing inward toward the search bar
      for (const p of particles) {
        p.t += p.speed;
        if (p.t > 1) p.t = 0;
        const l = lines[p.lineIdx];
        const x = evalCubic(l.x0, l.cp1x, l.cp2x, l.x1, p.t);
        const y = evalCubic(l.y0, l.cp1y, l.cp2y, l.y1, p.t);
        const edgeFade = Math.sin(p.t * Math.PI);
        const alpha = Math.max(0, Math.min(1, edgeFade * 0.95));

        ctx.fillStyle = p.emerald
          ? `rgba(16, 185, 129, ${alpha})`
          : `rgba(140, 140, 140, ${alpha * 0.65})`;
        ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div
      className={`pointer-events-none hidden md:block absolute top-1/2 -translate-y-1/2 ${
        side === 'left' ? 'right-full' : 'left-full rotate-180'
      }`}
      style={{
        width: 'calc(50vw - 240px)',
        height: 'calc((50vw - 240px) * 500 / 400)',
        maxWidth: '520px',
        maxHeight: '650px',
      }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}

/**
 * Inverted upward-flowing radial network particle canvas for Bottom CTA banner.
 */
export function NetworkCanvas({ inverted = false }: { inverted?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const numLines = 20;
    const particles = Array.from({ length: 30 }, (_, i) => ({
      lineIdx: i % numLines,
      t: Math.random(),
      speed: 0.0018 + Math.random() * 0.0025,
      emerald: i % 3 === 0,
      size: i % 3 === 0 ? 4.5 : 3.5,
    }));

    const draw = () => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = inverted ? h * 0.22 : h * 0.56;

      for (let i = 0; i < numLines; i++) {
        const angle = (i / (numLines - 1)) * Math.PI;
        const radius = Math.max(w, h) * 0.72;
        const sx = cx + Math.cos(angle) * radius * (i % 2 === 0 ? 1 : -1);
        const sy = inverted ? h + 40 : cy + Math.sin(angle) * radius * 0.7 - h * 0.12;
        const cpx = (sx + cx) / 2;
        const cpy = inverted ? cy + h * 0.45 : sy * 0.45 + cy * 0.55;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cpx, cpy, cx, cy);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.045)';
        ctx.lineWidth = 1;
        ctx.stroke();

        for (const p of particles) {
          if (p.lineIdx !== i) continue;
          p.t += p.speed;
          if (p.t > 1) p.t = 0;
          const t = p.t;
          const inv = 1 - t;
          const px = inv * inv * sx + 2 * inv * t * cpx + t * t * cx;
          const py = inv * inv * sy + 2 * inv * t * cpy + t * t * cy;
          const alpha = Math.sin(t * Math.PI) * 0.85;

          ctx.fillStyle = p.emerald
            ? `rgba(16, 185, 129, ${alpha})`
            : `rgba(115, 115, 115, ${alpha * 0.55})`;
          ctx.fillRect(px - p.size / 2, py - p.size / 2, p.size, p.size);
        }
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [inverted]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}
