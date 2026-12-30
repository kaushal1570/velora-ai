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
 * Radial converging network particle canvas inspired by Explee's hero & bottom CTA.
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

    const numLines = 22;
    const particles = Array.from({ length: 34 }, (_, i) => ({
      lineIdx: i % numLines,
      t: Math.random(),
      speed: 0.0018 + Math.random() * 0.0028,
      emerald: i % 3 === 0,
      size: i % 3 === 0 ? 5 : 4,
    }));

    const draw = () => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = inverted ? h * 0.22 : h * 0.56;

      for (let i = 0; i < numLines; i++) {
        const angle = (i / (numLines - 1)) * Math.PI * (inverted ? 1 : 1.15) - (inverted ? 0 : Math.PI * 0.075);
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

        // Draw particles on this line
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
          ctx.beginPath();
          ctx.roundRect(px - p.size / 2, py - p.size / 2, p.size, p.size, 1.5);
          ctx.fill();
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
