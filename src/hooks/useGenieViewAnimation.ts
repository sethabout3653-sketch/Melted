import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  GENIE_RESTORE_EASE,
  computeGenieFrame,
  computeGenieMetrics,
  getVisibleDockIconRect,
} from '../utils/genieAnimation';

const GENIE_VIEW_DURATION_MS = 420;

/**
 * View-level GPU Genie entrance.
 *
 * Returns a CALLBACK REF (not a RefObject) so the animation fires whenever the
 * element actually mounts — even if it mounts long after the owning component
 * first rendered (e.g. the Games view inside a lazily-opened window/tab).
 *
 * - GPU only: transform + opacity (no clip-path repaint -> never lags).
 * - Runs immediately when the node is attached and visible.
 */
export function useGenieViewAnimation<T extends HTMLElement = HTMLDivElement>(
  appId: string,
  enabled: boolean = true
) {
  const [node, setNode] = useState<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const waitRafRef = useRef<number | null>(null);
  const lastAnimatedNodeRef = useRef<T | null>(null);

  const ref = useCallback((next: T | null) => {
    setNode(next);
  }, []);

  useLayoutEffect(() => {
    if (!enabled || !node) return;
    if (lastAnimatedNodeRef.current === node) return;
    if (!node.isConnected) return;

    // On desktop the whole MacWindow (frame + chrome + content) plays the genie,
    // so inner views must not double-animate on top of it.
    // A GenieTab wrapper plays the Genie for the whole tab; nested views must not double-animate either.
    const nested = Boolean(
      node.closest('[data-mac-window="true"]') ||
      node.parentElement?.closest('[data-genie-tab="true"]')
    );
    lastAnimatedNodeRef.current = node;
    if (nested) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (waitRafRef.current !== null) {
      cancelAnimationFrame(waitRafRef.current);
      waitRafRef.current = null;
    }

    const isVisible = () => {
      if (!node.isConnected) return false;
      const r = node.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };

    const start = () => {
      waitRafRef.current = null;
      if (!node.isConnected) return;

      const rect = node.getBoundingClientRect();
      const dockRect = getVisibleDockIconRect(appId);
      const metrics = computeGenieMetrics(rect, dockRect);

      // Authentic macOS genie funnel (curved sides pinched into the dock icon),
      // same look as the Settings panel / reference clip.
      const startFrame = computeGenieFrame(1, metrics);
      node.style.transition = 'none';
      node.style.willChange = 'transform, opacity, clip-path';
      node.style.transformOrigin = 'center bottom';
      node.style.clipPath = startFrame.clipPath;
      node.style.transform = startFrame.transform;
      node.style.opacity = '1';

      // Clamped frame-time accumulation: heavy views can never skip the genie in one long
      // jank frame — each frame advances the animation by at most 50ms.
      let lastTick: number | null = null;
      let elapsed = 0;
      const tick = (now: number) => {
        if (lastTick === null) lastTick = now;
        elapsed += Math.min(Math.max(now - lastTick, 0), 50);
        lastTick = now;
        const rawT = Math.min(1, elapsed / GENIE_VIEW_DURATION_MS);
        const eased = GENIE_RESTORE_EASE(rawT);
        const p = 1 - eased;
        const frame = computeGenieFrame(p, metrics);

        node.style.clipPath = frame.clipPath;
        node.style.transform = frame.transform;
        node.style.opacity = p > 0.92 ? '1' : frame.opacity;

        if (rawT < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          node.style.willChange = 'auto';
          node.style.transition = '';
          node.style.clipPath = '';
          node.style.transform = '';
          node.style.opacity = '';
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    // If layout is ready now, start in the same frame; otherwise wait until visible.
    if (isVisible()) {
      start();
    } else {
      waitRafRef.current = requestAnimationFrame(() => {
        waitRafRef.current = null;
        start();
      });
    }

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
  }, [node, appId, enabled]);

  return ref;
}
