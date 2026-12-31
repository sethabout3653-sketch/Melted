export interface GenieMetrics {
  dx: number;
  dy: number;
  /** Target dock icon center X in window-local percentage (0..100, unclamped slightly for curved bend) */
  targetXPct: number;
  /** Target dock icon width in window-local percentage */
  iconWPct: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Cubic bezier timing helper (matches macOS Core Animation easing curves) */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (u: number) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number) => ((ay * u + by) * u + cy) * u;
  const sampleDX = (u: number) => (3 * ax * u + 2 * bx) * u + cx;

  return (t: number) => {
    const x = clamp01(t);
    if (x === 0 || x === 1) return x;
    let u = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(u) - x;
      if (Math.abs(err) < 1e-4) break;
      const d = sampleDX(u);
      if (Math.abs(d) < 1e-5) break;
      u = clamp01(u - err / d);
    }
    return sampleY(u);
  };
}

// Ease-out that starts moving on the very first frame (no dead "delay") and settles smoothly.
export const GENIE_MINIMIZE_EASE = cubicBezier(0.22, 0.61, 0.36, 1);
export const GENIE_RESTORE_EASE = cubicBezier(0.22, 0.61, 0.36, 1);

/** Finds the live visible dock icon element for an app ID. */
export function getVisibleDockIconRect(appId?: string | null): DOMRect | null {
  if (typeof document === 'undefined') return null;
  if (appId) {
    const idsToTry = [appId];
    if (appId === 'movies') idsToTry.push('tv');
    if (appId === 'tv') idsToTry.push('movies');

    for (const id of idsToTry) {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-dock-id="${id}"], [data-dock-slot-id="${id}"]`)
      );
      const visible = candidates.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (visible) return visible.getBoundingClientRect();
    }
  }
  const fallback = document.querySelector<HTMLElement>('[data-dock-root="true"], nav[aria-label="Dock"], nav[aria-label="Dock navigation"]');
  if (fallback) {
    const r = fallback.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return new DOMRect(r.left + r.width / 2 - 20, r.top + r.height / 2 - 20, 40, 40);
    }
  }
  return null;
}

/**
 * Computes exact center-to-center delta and local-space funnel anchor
 * so the window bends directly into its matching dock icon.
 */
export function computeGenieMetrics(winRect: DOMRect, dockRect: DOMRect | null): GenieMetrics {
  const winW = Math.max(1, winRect.width);
  const winH = Math.max(1, winRect.height);
  const winCx = winRect.left + winW / 2;
  const winCy = winRect.top + winH / 2;

  const dockCx = dockRect ? dockRect.left + dockRect.width / 2 : window.innerWidth / 2;
  const dockCy = dockRect ? dockRect.top + dockRect.height / 2 : window.innerHeight - 36;
  const dockW = dockRect ? Math.max(24, dockRect.width) : 40;

  // Keep target X within a generous range around the window so steep side bends still render smoothly
  const rawPct = ((dockCx - winRect.left) / winW) * 100;
  const targetXPct = Math.max(-18, Math.min(118, rawPct));
  const iconWPct = Math.max(3.5, Math.min(14, (dockW / winW) * 100));

  return {
    dx: dockCx - winCx,
    dy: dockCy - winCy,
    targetXPct,
    iconWPct,
  };
}

/**
 * Builds a smooth 18-point S-curved macOS Genie funnel polygon clip-path.
 * progress = 0 -> full rectangle (returns 'none')
 * progress = 1 -> pinched ribbon entering the dock icon
 */
export function buildGenieClipPath(progress: number, metrics: GenieMetrics): string {
  const p = clamp01(progress);
  if (p <= 0.002) return 'none';

  const { targetXPct, iconWPct } = metrics;
  const halfW = iconWPct / 2;

  // Phase 1: Bottom pinches inward rapidly first, creating the classic lamp/genie neck
  const bottomPinch = smoothstep(0.0, 0.56, p);
  // Phase 2: Top narrows smoothly behind it as the window gets pulled down
  const topPinch = smoothstep(0.28, 1.0, p);

  // Sample 4 smooth rows from top (0%) to bottom (100%) — far fewer polygon points means
  // much cheaper per-frame repaints on large view containers (no lag), still visibly curved.
  const STEPS = 4;
  const leftPts: string[] = [];
  const rightPts: string[] = [];

  for (let i = 0; i <= STEPS; i++) {
    const yNorm = i / STEPS; // 0 = top, 1 = bottom
    // S-curve vertical interpolation makes the side edges visibly bow like the macOS Genie mesh
    const s = yNorm * yNorm * (3 - 2 * yNorm);
    const edgePull = lerp(topPinch, bottomPinch, Math.pow(s, 0.82));
    // Slight inward waist curvature in the middle during mid-flight
    const waistBoost = Math.sin(yNorm * Math.PI) * Math.sin(p * Math.PI) * 0.14;
    const pull = clamp01(edgePull + waistBoost * 0.45);

    const xL = lerp(0, targetXPct - halfW, pull);
    const xR = lerp(100, targetXPct + halfW, pull);
    const yPct = yNorm * 100;

    leftPts.push(`${xL.toFixed(2)}% ${yPct.toFixed(2)}%`);
    rightPts.unshift(`${xR.toFixed(2)}% ${yPct.toFixed(2)}%`);
  }

  return `polygon(${[...leftPts, ...rightPts].join(', ')})`;
}

/**
 * GPU-ONLY genie frame: uses ONLY `transform` (translate3d + scale) and `opacity`.
 * No clip-path polygon -> the browser never repaints/re-rasterizes the subtree,
 * it just scales the already-composited layer on the GPU. This is what keeps
 * heavy views (hundreds of cards, playing video, iframes) silky smooth.
 */
export function computeGenieGpuFrame(pRaw: number, metrics: GenieMetrics): { transform: string; opacity: string } {
  const p = clamp01(pRaw);
  if (p <= 0.001) {
    return { transform: 'translate3d(0px, 0px, 0px) scale(1, 1)', opacity: '1' };
  }

  // Move the window center straight toward the dock icon center while shrinking
  // vertically faster than horizontally (the classic genie "neck" squash).
  // Starts already partly open (0.34 / 0.16) so the content is readable on the very first
  // frame — no "where did my click go" delay — while still clearly unfolding from the dock.
  const move = smoothstep(0.0, 1.0, p);
  const tx = lerp(0, metrics.dx, move);
  const ty = lerp(0, metrics.dy, move);
  const sx = lerp(1, 0.34, smoothstep(0.25, 1.0, p));
  const sy = lerp(1, 0.16, smoothstep(0.1, 1.0, p));

  // Stay fully visible for almost the whole travel; fade only at the very end as it tucks behind the dock icon.
  const opacity = p < 0.9 ? 1 : 1 - smoothstep(0.9, 1.0, p);

  return {
    transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
    opacity: opacity.toFixed(3),
  };
}

export interface GenieFrameStyle {
  clipPath: string;
  transform: string;
  opacity: string;
}

/**
 * Computes exact frame style for a given normalized genie progress:
 * p = 0 -> full open window resting normally
 * p = 1 -> sucked completely inside the dock icon
 */
export function computeGenieFrame(pRaw: number, metrics: GenieMetrics): GenieFrameStyle {
  const p = clamp01(pRaw);
  if (p <= 0.001) {
    return {
      clipPath: 'none',
      transform: 'translate3d(0px, 0px, 0px) scale(1, 1)',
      opacity: '1',
    };
  }

  // Slight delay before full vertical suction so the genie neck forms FIRST (just like macOS!)
  const slideY = smoothstep(0.08, 1.0, p);
  const slideX = smoothstep(0.18, 1.0, p);
  const tx = lerp(0, metrics.dx * 0.58, slideX);
  const ty = lerp(0, metrics.dy * 0.92, slideY);

  // Subtle vertical stretch as it pulls down, then squash into the dock icon near the end
  const stretch = Math.sin(p * Math.PI) * 0.06;
  const sx = lerp(1, 0.22, smoothstep(0.32, 1.0, p));
  const sy = lerp(1, 0.09, smoothstep(0.22, 1.0, p)) + stretch * (1 - p);

  // Stay completely opaque through most of the genie warp, fading cleanly right inside the dock icon
  const opacity = p < 0.72 ? 1 : 1 - smoothstep(0.72, 1.0, p);

  return {
    clipPath: buildGenieClipPath(p, metrics),
    transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
    opacity: opacity.toFixed(3),
  };
}
