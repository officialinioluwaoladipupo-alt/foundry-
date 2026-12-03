import { useEffect, useRef } from 'react';

// Classic 4x4 Bayer ordered-dither threshold matrix normalized 0..1
const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

export function DitherBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReduced = reducedMotionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastRenderTime = 0;
    let time = 0;

    // Smoothly interpolated pointer coordinates (normalized in pixels)
    const pointer = {
      targetX: -9999,
      targetY: -9999,
      x: -9999,
      y: -9999,
      active: false,
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      const step = 6;
      const dotSize = 2;
      const cols = Math.ceil(width / step);
      const rows = Math.ceil(height / step);
      const scrollOffset = window.scrollY * 0.0022;

      // Batch paths by ink tone for ultra-fast drawing
      ctx.fillStyle = 'rgba(72, 77, 68, 0.36)';
      ctx.beginPath();

      const limeDots: Array<[number, number]> = [];

      for (let row = 0; row < rows; row++) {
        const py = row * step;
        const ny = py / Math.max(height, 1);
        const bayerRow = BAYER_4X4[row & 3];

        for (let col = 0; col < cols; col++) {
          const px = col * step;
          const nx = px / Math.max(width, 1);

          // Topographic interference waves reminiscent of contour drafting
          const waveA = Math.sin(nx * 5.2 + t * 0.45 + Math.cos(ny * 3.1 - t * 0.25));
          const waveB = Math.cos((nx - ny) * 4.4 - t * 0.3 + scrollOffset);
          const contour = (waveA + waveB) * 0.25 + 0.5;

          // Subtle ambient vignette weighting toward outer margins so center copy stays calm
          const edgeBias =
            Math.abs(nx - 0.5) * 0.34 + (ny < 0.35 ? (0.35 - ny) * 0.4 : 0);

          // Gentle pointer glow contour
          let pointerBoost = 0;
          if (pointer.active) {
            const dx = px - pointer.x;
            const dy = py - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 48400) {
              // radius 220px
              pointerBoost = (1 - Math.sqrt(distSq) / 220) * 0.38;
            }
          }

          const intensity = contour * 0.52 + edgeBias * 0.42 + pointerBoost - 0.14;
          const threshold = bayerRow[col & 3];

          if (intensity > threshold) {
            if (intensity > 0.78 || pointerBoost > 0.22) {
              limeDots.push([px, py]);
            } else {
              ctx.rect(px, py, dotSize, dotSize);
            }
          }
        }
      }

      ctx.fill();

      if (limeDots.length > 0) {
        ctx.fillStyle = 'rgba(212, 255, 58, 0.15)';
        ctx.beginPath();
        for (let i = 0; i < limeDots.length; i++) {
          const [lx, ly] = limeDots[i];
          ctx.rect(lx, ly, dotSize, dotSize);
        }
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) return;
      if (now - lastRenderTime < 42) return; // ~24fps architectural plotter cadence
      lastRenderTime = now;

      if (pointer.active) {
        pointer.x += (pointer.targetX - pointer.x) * 0.16;
        pointer.y += (pointer.targetY - pointer.y) * 0.16;
      }

      time += 0.028;
      drawFrame(time);
    };

    const handleMouseMove = (e: MouseEvent) => {
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      if (!pointer.active) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      }
    };

    const handleMouseLeave = () => {
      pointer.active = false;
    };

    const handleReducedChange = (e: MediaQueryListEvent) => {
      isReduced = e.matches;
      window.cancelAnimationFrame(rafId);
      drawFrame(0);
      if (!isReduced) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    drawFrame(0);

    if (!isReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    reducedMotionQuery.addEventListener('change', handleReducedChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      reducedMotionQuery.removeEventListener('change', handleReducedChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none opacity-90"
    />
  );
}

interface SurfaceDitherPatternProps {
  variant?: 'dark' | 'lime';
  className?: string;
}

export function SurfaceDitherPattern({
  variant = 'dark',
  className = '',
}: SurfaceDitherPatternProps) {
  const primaryFill =
    variant === 'lime' ? 'rgba(34, 35, 32, 0.14)' : 'rgba(212, 255, 58, 0.14)';
  const secondaryFill =
    variant === 'lime' ? 'rgba(34, 35, 32, 0.08)' : 'rgba(223, 226, 226, 0.08)';
  const patternId = `foundry-bayer-${variant}`;

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    >
      <defs>
        <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="2" height="2" fill={primaryFill} />
          <rect x="4" y="4" width="2" height="2" fill={primaryFill} />
          <rect x="4" y="0" width="1.5" height="1.5" fill={secondaryFill} />
          <rect x="0" y="4" width="1.5" height="1.5" fill={secondaryFill} />
        </pattern>
        <radialGradient id={`${patternId}-mask-grad`} cx="88%" cy="18%" r="72%">
          <stop offset="0%" stopColor="white" stopOpacity="0.95" />
          <stop offset="55%" stopColor="white" stopOpacity="0.35" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`${patternId}-mask`}>
          <rect width="100%" height="100%" fill={`url(#${patternId}-mask-grad)`} />
        </mask>
      </defs>
      <rect
        width="100%"
        height="100%"
        fill={`url(#${patternId})`}
        mask={`url(#${patternId}-mask)`}
      />
    </svg>
  );
}
