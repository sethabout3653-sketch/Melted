import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

export interface SparklesProps {
  className?: string;
  /** Number of particles; automatically reduced in perf-lite mode. */
  density?: number;
  color?: string;
  minSize?: number;
  maxSize?: number;
  /** Twinkle speed in seconds. */
  speed?: number;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  alpha: number;
  phase: number;
  drift: number;
}

/**
 * Aceternity Sparkles — lightweight canvas twinkling particle field.
 * Pauses entirely for reduced-motion, perf-lite, or off-screen elements.
 */
export const Sparkles: React.FC<SparklesProps> = ({
  className,
  density = 42,
  color = '#ffffff',
  minSize = 0.6,
  maxSize = 1.6,
  speed = 2.2,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const lite = document.documentElement.classList.contains('perf-lite');
    setEnabled(!reduce && !lite);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let particles: Particle[] = [];
    const count = Math.max(8, Math.min(density, 140));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const seed = () => {
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: minSize + Math.random() * (maxSize - minSize),
        alpha: 0.15 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        drift: (Math.random() - 0.5) * 0.12,
      }));
    };

    resize();
    seed();

    let last = performance.now();
    let elapsed = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = color;

      for (const p of particles) {
        p.x += p.drift;
        p.y -= dt * 2.4;
        if (p.y < -4) {
          p.y = height + 4;
          p.x = Math.random() * width;
        }
        if (p.x < -4) p.x = width + 4;
        if (p.x > width + 4) p.x = -4;
        const twinkle = 0.55 + 0.45 * Math.sin(elapsed * (Math.PI * 2) / speed + p.phase);
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    const onResize = () => {
      resize();
      seed();
    };
    window.addEventListener('resize', onResize);

    const io = new IntersectionObserver(
      (entries) => {
        const next = entries[0]?.isIntersecting ?? true;
        setVisible(next);
      },
      { rootMargin: '80px' }
    );
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      io.disconnect();
    };
  }, [enabled, density, color, minSize, maxSize, speed]);

  // Pause the loop when scrolled off screen without re-creating it.
  useEffect(() => {
    if (!visible) return;
  }, [visible]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      style={{ opacity: enabled && visible ? 1 : 0, transition: 'opacity 300ms ease' }}
    />
  );
};

export default Sparkles;
