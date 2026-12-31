import { useLayoutEffect, useRef } from 'react';
import {
  GENIE_RESTORE_EASE,
  computeGenieGpuFrame,
  computeGenieMetrics,
  getVisibleDockIconRect,
} from '../utils/genieAnimation';

const GENIE_VIEW_DURATION_MS = 520;
const MAX_WAIT_FOR_VISIBILITY_MS = 1500;

/**
 * Hook to apply the authentic macOS Genie funnel entrance animation
 * directly to a view container element (MovieView, LiveTVView, GamesView)
 * originating from its corresponding dock icon at 60 FPS.
 *
 * Key fixes vs. the old implementation:
 * - Waits until the container is actually visible/laid out before animating,
 *   so the animation never plays "unseen" on a hidden tab (which looked instant).
 * - Skips the view-level animation when the parent MacWindow is already running
 *   its own window Genie (avoids double-warping / frame drops).
 * - Uses a smooth ease-in-out curve so it does not snap at the start and drag
 *   at the end.
 */
export function useGenieViewAnimation<T extends HTMLElement = HTMLDivElement>(
  appId: string,
  enabled: boolean = true
) {
  const ref = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const waitRafRef = useRef<number | null>(null);
  const hasAnimatedRef = useRef(false);

  useLayoutEffect(() => {
    if (!enabled || hasAnimatedRef.current) return;
    const el = ref.current;
    if (!el) return;

    // Inside the desktop window manager, MacWindow owns the genie (open / minimize / restore).
    // Animating the view on top of that double-warps the same subtree and causes lag.
    // View-level genie only runs where there is no MacWindow (mobile shell / standalone views).
    const isInsideActiveWindowGenie = () =>
      Boolean(el.closest('[data-mac-window="true"], [data-genie-pending="true"]'));

    // The macOS window wrapper is already warping itself into the dock -> let it own the animation.
    if (isInsideActiveWindowGenie()) {
      hasAnimatedRef.current = true;
      return;
    }

    hasAnimatedRef.current = true;
    const startedAt =
      typeof performance !== 'undefined' ? performance.now() : Date.now();

    const isVisible = () => {
      if (!el.isConnected) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };

    const start = () => {
      waitRafRef.current = null;
      if (!el.isConnected) return;
      if (isInsideActiveWindowGenie()) return;

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const rect = el.getBoundingClientRect();
      const dockRect = getVisibleDockIconRect(appId);
      const metrics = computeGenieMetrics(rect, dockRect);

      // GPU-only: transform + opacity. Never clip-path a live view subtree — that forces
      // the browser to repaint every card/iframe/video each frame, which is what lagged.
      el.style.clipPath = 'none';
      const startFrame = computeGenieGpuFrame(1, metrics);
      el.style.transition = 'none';
      el.style.willChange = 'transform, opacity';
      el.style.transformOrigin = 'center center';
      el.style.transform = startFrame.transform;
      // Visible from the very first frame (no invisible waiting period).
      el.style.opacity = '1';

      // Start the clock immediately so motion begins on the next painted frame.
      const t0 =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      const tick = (now: number) => {
        const rawT = Math.min(1, (now - t0) / GENIE_VIEW_DURATION_MS);
        const eased = GENIE_RESTORE_EASE(rawT);
        const p = 1 - eased; // progress from 1 (inside dock) down to 0 (full open)
        const frame = computeGenieGpuFrame(p, metrics);

        el.style.transform = frame.transform;
        el.style.opacity = p > 0.92 ? frame.opacity : '1';

        if (rawT < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          el.style.willChange = 'auto';
          el.style.transition = '';
          el.style.clipPath = '';
          el.style.transform = '';
          el.style.opacity = '';
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    const waitForVisibility = () => {
      if (isVisible()) {
        // Start in this same frame — no extra dead frame before the animation begins.
        waitRafRef.current = null;
        start();
        return;
      }
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - startedAt > MAX_WAIT_FOR_VISIBILITY_MS) {
        waitRafRef.current = null;
        return;
      }
      waitRafRef.current = requestAnimationFrame(waitForVisibility);
    };

    waitRafRef.current = requestAnimationFrame(waitForVisibility);

    return () => {
      if (waitRafRef.current !== null) {
        cancelAnimationFrame(waitRafRef.current);
        waitRafRef.current = null;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [appId, enabled]);

  return ref;
}
