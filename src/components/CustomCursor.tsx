import React, { useEffect } from 'react';

const SHADOW_PATH =
  'M7.6 7.0L10.5 27.6C10.9 30.2 14.1 31.1 15.8 29.1C18.1 26.2 21.2 23.6 24.7 22.3L27.9 21.1C30.5 20.1 30.7 16.5 28.2 15.3L10.2 5.9C8.7 5.1 7.3 5.7 7.6 7.0Z';
const ARROW_PATH =
  'M6.5 5.2L9.4 25.8C9.8 28.4 13.0 29.3 14.7 27.3C17.0 24.4 20.1 21.8 23.6 20.5L26.8 19.3C29.4 18.3 29.6 14.7 27.1 13.5L9.1 4.1C7.6 3.3 6.2 3.9 6.5 5.2Z';

const HOTSPOT_X = 5;
const HOTSPOT_Y = 4;

let cachedCssValues: {
  defaultVal: string;
  hoverVal: string;
  activeVal: string;
} | null = null;

function renderCursorPng(sizeCssPx: number, dpr: number, scale: number, rotateDeg: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sizeCssPx * dpr);
  canvas.height = Math.round(sizeCssPx * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const shadowP = new Path2D(SHADOW_PATH);
  const arrowP = new Path2D(ARROW_PATH);
  const baseScale = 28 / 36;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.translate(HOTSPOT_X, HOTSPOT_Y);
  if (rotateDeg !== 0) {
    ctx.rotate((rotateDeg * Math.PI) / 180);
  }
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  ctx.translate(-HOTSPOT_X, -HOTSPOT_Y);
  ctx.scale(baseScale, baseScale);

  // Soft outer shadow matching original SVG
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fill(shadowP);
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 6.8;
  ctx.stroke(shadowP);

  // White outline + crisp black interior
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.8;
  ctx.stroke(arrowP);
  ctx.fillStyle = '#000000';
  ctx.fill(arrowP);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

function buildCursorCssValues() {
  if (cachedCssValues) return cachedCssValues;

  const makeValue = (sizeCssPx: number, scale: number, rotateDeg: number, fallbackKeyword: string) => {
    const png1x = renderCursorPng(sizeCssPx, 1, scale, rotateDeg);
    if (!png1x) return fallbackKeyword;
    return `url("${png1x}") ${HOTSPOT_X} ${HOTSPOT_Y}, ${fallbackKeyword}`;
  };

  cachedCssValues = {
    defaultVal: makeValue(28, 1, 0, 'auto'),
    hoverVal: makeValue(30, 1.07, 0, 'pointer'),
    activeVal: makeValue(28, 0.84, -4, 'auto'),
  };
  return cachedCssValues;
}

const isEmbedElement = (target: EventTarget | null): boolean => {
  if (!target) return false;
  if (
    target instanceof HTMLIFrameElement ||
    target instanceof HTMLEmbedElement ||
    target instanceof HTMLObjectElement
  ) {
    return true;
  }
  return target instanceof Element && Boolean(target.closest('iframe, embed, object, [data-frosthub-embed="true"]'));
};

/**
 * Hardware-composited custom cursor via native CSS cursor images.
 * Moves directly on the OS pointer plane with literal 0 ms lag and zero pointermove JS listeners.
 */
export const CustomCursor: React.FC = () => {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const docEl = document.documentElement;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduceMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = false;

    const applyCursorVars = () => {
      try {
        const { defaultVal, hoverVal, activeVal } = buildCursorCssValues();
        docEl.style.setProperty('--frost-cursor-default', defaultVal);
        docEl.style.setProperty('--frost-cursor-hover', hoverVal);
        docEl.style.setProperty('--frost-cursor-active', activeVal);
      } catch {}
    };

    const updateEnabled = () => {
      const ok = mq.matches;
      active = ok;
      if (ok) {
        applyCursorVars();
        docEl.classList.add('has-custom-cursor');
      } else {
        docEl.classList.remove('has-custom-cursor', 'frost-cursor-pressed');
      }
    };

    updateEnabled();

    const spawnRipple = (x: number, y: number) => {
      if (docEl.classList.contains('perf-lite') || reduceMotionMq.matches) return;
      const ds = docEl.dataset;
      if (
        ds.movieCursorHidden === 'true' ||
        ds.embedCursorHidden === 'true' ||
        ds.livetvCursorHidden === 'true' ||
        document.pointerLockElement
      ) {
        return;
      }
      const host = document.fullscreenElement || document.body;
      if (!host) return;
      const el = document.createElement('span');
      el.setAttribute('aria-hidden', 'true');
      el.className = 'frost-cursor-ripple';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      host.appendChild(el);
      const cleanup = () => {
        if (el.parentNode) el.parentNode.removeChild(el);
      };
      el.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 460);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!active) return;
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      if (isEmbedElement(e.target)) return;
      docEl.classList.add('frost-cursor-pressed');
      spawnRipple(e.clientX, e.clientY);
    };

    const handlePointerUp = () => {
      docEl.classList.remove('frost-cursor-pressed');
    };

    mq.addEventListener?.('change', updateEnabled);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true, capture: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true, capture: true });
    window.addEventListener('blur', handlePointerUp);

    return () => {
      mq.removeEventListener?.('change', updateEnabled);
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true } as any);
      window.removeEventListener('pointerup', handlePointerUp, { capture: true } as any);
      window.removeEventListener('pointercancel', handlePointerUp, { capture: true } as any);
      window.removeEventListener('blur', handlePointerUp);
      docEl.classList.remove('has-custom-cursor', 'frost-cursor-pressed');
    };
  }, []);

  return null;
};
