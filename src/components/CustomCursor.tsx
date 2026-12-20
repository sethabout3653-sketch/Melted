import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const INTERACTIVE_SELECTOR =
  'a, button, summary, label, input, textarea, select, [role="button"], [role="link"], [role="tab"], [role="slider"], [role="menuitem"], [role="option"], [contenteditable="true"], [data-clickable="true"], .cursor-pointer';

interface Ripple {
  id: number;
  x: number;
  y: number;
}

const isEmbedElement = (target: EventTarget | null): boolean => {
  if (!target) return false;
  if (target instanceof HTMLIFrameElement || target instanceof HTMLEmbedElement || target instanceof HTMLObjectElement) {
    return true;
  }
  return target instanceof Element && Boolean(target.closest('iframe, embed, object, [data-frosthub-embed="true"]'));
};

export const CustomCursor: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const cursorRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const rippleIdRef = useRef(0);
  const posRef = useRef({ x: -100, y: -100 });
  const visibleRef = useRef(false);
  const mediaHiddenRef = useRef(false);
  const overIframeRef = useRef(false);
  const pointerLockedRef = useRef(false);
  const hoveringRef = useRef(false);
  const pressedRef = useRef(false);
  const lastTargetRef = useRef<EventTarget | null>(null);

  const applyPosition = (x: number, y: number) => {
    const outer = cursorRef.current;
    if (!outer) return;
    outer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const applyVisibility = () => {
    const outer = cursorRef.current;
    if (!outer) return;
    const shouldShow =
      visibleRef.current &&
      !mediaHiddenRef.current &&
      !overIframeRef.current &&
      !pointerLockedRef.current;
    outer.style.opacity = shouldShow ? '1' : '0';
  };

  const applyScale = () => {
    const inner = innerRef.current;
    if (!inner) return;
    const scale = pressedRef.current ? 0.8 : hoveringRef.current ? 1.07 : 1;
    const rotate = pressedRef.current ? -4 : 0;
    inner.style.transform = `translate3d(-5px, -4px, 0) scale(${scale}) rotate(${rotate}deg)`;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const updateEnabled = () => {
      const ok = mq.matches;
      setEnabled(ok);
      document.documentElement.classList.toggle('has-custom-cursor', ok);
    };

    updateEnabled();
    setPortalTarget(document.fullscreenElement || document.body);

    const onFullscreenChange = () => {
      setPortalTarget(document.fullscreenElement || document.body);
    };

    mq.addEventListener?.('change', updateEnabled);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      mq.removeEventListener?.('change', updateEnabled);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.documentElement.classList.remove('has-custom-cursor');
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const syncHiddenFlags = () => {
      const ds = document.documentElement.dataset;
      mediaHiddenRef.current = ds.movieCursorHidden === 'true' || ds.embedCursorHidden === 'true';
      applyVisibility();
    };

    syncHiddenFlags();

    const observer = new MutationObserver(syncHiddenFlags);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-movie-cursor-hidden', 'data-embed-cursor-hidden'],
    });

    const updateTargetState = (target: EventTarget | null) => {
      if (target === lastTargetRef.current) return;
      lastTargetRef.current = target;

      const nextIframe = isEmbedElement(target);
      if (nextIframe !== overIframeRef.current) {
        overIframeRef.current = nextIframe;
        applyVisibility();
      }
      if (!nextIframe && document.documentElement.dataset.embedCursorHidden === 'true') {
        document.documentElement.dataset.embedCursorHidden = 'false';
      }

      const nextHover =
        !nextIframe && target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR));
      if (nextHover !== hoveringRef.current) {
        hoveringRef.current = nextHover;
        applyScale();
      }
    };

    const handleMoveInstant = (e: PointerEvent | MouseEvent) => {
      if ('pointerType' in e && e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        return;
      }
      const x = e.clientX;
      const y = e.clientY;
      posRef.current.x = x;
      posRef.current.y = y;

      // Update transform directly on the compositor layer with zero queueing delay.
      applyPosition(x, y);

      if (!visibleRef.current) {
        visibleRef.current = true;
        applyVisibility();
      }

      updateTargetState(e.target);
    };

    const handleLeaveSite = () => {
      visibleRef.current = false;
      pressedRef.current = false;
      lastTargetRef.current = null;
      applyVisibility();
      applyScale();
    };

    const handleLeaveEvent = (e: MouseEvent | PointerEvent) => {
      if (!e.relatedTarget) {
        handleLeaveSite();
      }
    };

    const handleMoveWithBounds = (e: PointerEvent | MouseEvent) => {
      if ('pointerType' in e && e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        return;
      }
      if (
        e.clientX < 0 ||
        e.clientY < 0 ||
        e.clientX > window.innerWidth ||
        e.clientY > window.innerHeight
      ) {
        handleLeaveSite();
        return;
      }
      handleMoveInstant(e);
    };

    const handlePointerOver = (e: PointerEvent | MouseEvent) => {
      if ('pointerType' in e && e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') {
        return;
      }
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      applyPosition(e.clientX, e.clientY);
      updateTargetState(e.target);
      if (!isEmbedElement(e.target) && !visibleRef.current) {
        visibleRef.current = true;
        applyVisibility();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      applyPosition(e.clientX, e.clientY);

      if (!visibleRef.current) {
        visibleRef.current = true;
        applyVisibility();
      }
      updateTargetState(e.target);

      pressedRef.current = true;
      applyScale();

      if (!reduceMotion && !mediaHiddenRef.current && !overIframeRef.current && !pointerLockedRef.current) {
        const id = ++rippleIdRef.current;
        setRipples((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY }]);
        window.setTimeout(() => {
          setRipples((prev) => prev.filter((r) => r.id !== id));
        }, 420);
      }
    };

    const handlePointerUp = () => {
      if (!pressedRef.current) return;
      pressedRef.current = false;
      applyScale();
    };

    const handleBlur = () => {
      handleLeaveSite();
      if (isEmbedElement(document.activeElement)) {
        overIframeRef.current = true;
        applyVisibility();
      }
    };

    const handleFocus = () => {
      if (!isEmbedElement(document.activeElement)) {
        overIframeRef.current = false;
        if (document.documentElement.dataset.embedCursorHidden === 'true') {
          document.documentElement.dataset.embedCursorHidden = 'false';
        }
      }
      applyVisibility();
    };

    const handlePointerLockChange = () => {
      pointerLockedRef.current = Boolean(document.pointerLockElement);
      applyVisibility();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) handleLeaveSite();
    };

    const docEl = document.documentElement;
    // pointerrawupdate delivers uncoalesced hardware pointer events for instant 1:1 tracking
    const supportsRawUpdate = 'onpointerrawupdate' in window;
    if (supportsRawUpdate) {
      window.addEventListener('pointerrawupdate', handleMoveWithBounds as EventListener, {
        passive: true,
        capture: true,
      });
    }
    window.addEventListener('pointermove', handleMoveWithBounds, { passive: true, capture: true });
    window.addEventListener('mousemove', handleMoveWithBounds, { passive: true, capture: true });
    window.addEventListener('pointerover', handlePointerOver, { passive: true, capture: true });
    window.addEventListener('mouseover', handlePointerOver, { passive: true, capture: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true, capture: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true, capture: true });
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('mouseleave', handleLeaveSite);
    document.addEventListener('mouseout', handleLeaveEvent);
    document.addEventListener('pointerout', handleLeaveEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    docEl.addEventListener('mouseleave', handleLeaveSite);
    docEl.addEventListener('pointerleave', handleLeaveSite);
    document.addEventListener('pointerlockchange', handlePointerLockChange);

    return () => {
      observer.disconnect();
      if (supportsRawUpdate) {
        window.removeEventListener('pointerrawupdate', handleMoveWithBounds as EventListener, {
          capture: true,
        } as any);
      }
      window.removeEventListener('pointermove', handleMoveWithBounds, { capture: true } as any);
      window.removeEventListener('mousemove', handleMoveWithBounds, { capture: true } as any);
      window.removeEventListener('pointerover', handlePointerOver, { capture: true } as any);
      window.removeEventListener('mouseover', handlePointerOver, { capture: true } as any);
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true } as any);
      window.removeEventListener('pointerup', handlePointerUp, { capture: true } as any);
      window.removeEventListener('pointercancel', handlePointerUp, { capture: true } as any);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('mouseleave', handleLeaveSite);
      document.removeEventListener('mouseout', handleLeaveEvent);
      document.removeEventListener('pointerout', handleLeaveEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      docEl.removeEventListener('mouseleave', handleLeaveSite);
      docEl.removeEventListener('pointerleave', handleLeaveSite);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
    };
  }, [enabled]);

  useEffect(() => {
    if (enabled && portalTarget) {
      applyPosition(posRef.current.x, posRef.current.y);
      applyVisibility();
      applyScale();
    }
  }, [enabled, portalTarget]);

  if (!enabled || !portalTarget) return null;

  return createPortal(
    <>
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="frost-cursor-ripple"
          style={{ left: r.x, top: r.y }}
        />
      ))}
      <div
        ref={cursorRef}
        aria-hidden="true"
        className="frost-custom-cursor"
        style={{ opacity: 0 }}
      >
        <div ref={innerRef} className="frost-custom-cursor-inner">
          {/* Pure vector shadow layer avoids costly per-frame CSS drop-shadow repaints */}
          <svg
            width="28"
            height="28"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="block"
          >
            <path
              d="M7.6 7.0L10.5 27.6C10.9 30.2 14.1 31.1 15.8 29.1C18.1 26.2 21.2 23.6 24.7 22.3L27.9 21.1C30.5 20.1 30.7 16.5 28.2 15.3L10.2 5.9C8.7 5.1 7.3 5.7 7.6 7.0Z"
              fill="rgba(0,0,0,0.22)"
              stroke="rgba(0,0,0,0.16)"
              strokeWidth="6.8"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d="M6.5 5.2L9.4 25.8C9.8 28.4 13.0 29.3 14.7 27.3C17.0 24.4 20.1 21.8 23.6 20.5L26.8 19.3C29.4 18.3 29.6 14.7 27.1 13.5L9.1 4.1C7.6 3.3 6.2 3.9 6.5 5.2Z"
              fill="#000000"
              stroke="#ffffff"
              strokeWidth="5.8"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d="M6.5 5.2L9.4 25.8C9.8 28.4 13.0 29.3 14.7 27.3C17.0 24.4 20.1 21.8 23.6 20.5L26.8 19.3C29.4 18.3 29.6 14.7 27.1 13.5L9.1 4.1C7.6 3.3 6.2 3.9 6.5 5.2Z"
              fill="#000000"
            />
          </svg>
        </div>
      </div>
    </>,
    portalTarget
  );
};
