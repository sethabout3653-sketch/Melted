import { useLayoutEffect, useRef } from 'react';
import {
  GENIE_RESTORE_EASE,
  computeGenieFrame,
  computeGenieMetrics,
  getVisibleDockIconRect,
} from '../utils/genieAnimation';

/**
 * Hook to apply the authentic macOS Genie funnel entrance animation
 * directly to a view container element (MovieView, LiveTVView, GamesView)
 * originating from its corresponding dock icon at 60 FPS.
 */
export function useGenieViewAnimation<T extends HTMLElement = HTMLDivElement>(
  appId: string,
  enabled: boolean = true
) {
  const ref = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const hasAnimatedRef = useRef(false);

  useLayoutEffect(() => {
    if (!enabled) return;
    if (hasAnimatedRef.current) return;
    hasAnimatedRef.current = true;

    const el = ref.current;
    if (!el) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    let rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      rect = new DOMRect(
        0,
        0,
        typeof window !== 'undefined' ? window.innerWidth : 1200,
        typeof window !== 'undefined' ? Math.max(400, window.innerHeight - 80) : 700
      );
    }

    const dockRect = getVisibleDockIconRect(appId);
    const metrics = computeGenieMetrics(rect, dockRect);
    const duration = 380;
    const ease = GENIE_RESTORE_EASE;

    // Apply start frame (funneled down into dock icon, 0 opacity) immediately before browser paint
    const startFrame = computeGenieFrame(1, metrics);
    el.style.transition = 'none';
    el.style.willChange = 'transform, opacity, clip-path';
    el.style.clipPath = startFrame.clipPath;
    el.style.transform = startFrame.transform;
    el.style.opacity = startFrame.opacity;

    let t0: number | null = null;
    const tick = (now: number) => {
      if (t0 === null) t0 = now;
      const rawT = Math.min(1, (now - t0) / duration);
      const eased = ease(rawT);
      const p = 1 - eased; // progress from 1 down to 0
      const frame = computeGenieFrame(p, metrics);

      el.style.clipPath = frame.clipPath;
      el.style.transform = frame.transform;
      el.style.opacity = frame.opacity;

      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        el.style.willChange = 'auto';
        el.style.transition = '';
        el.style.clipPath = 'none';
        el.style.transform = '';
        el.style.opacity = '1';
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [appId, enabled]);

  return ref;
}
