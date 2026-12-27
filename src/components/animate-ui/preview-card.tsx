import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type SpringOptions,
  type Transition,
} from 'motion/react';
import {
  getFullscreenPortalHost,
  scaleTransition,
  useAnimateUITempo,
} from './provider';

export type FollowCursorAxis = boolean | 'x' | 'y';
export type PreviewCardSide = 'top' | 'bottom' | 'left' | 'right';
export type PreviewCardAlign = 'start' | 'center' | 'end';

const DEFAULT_POPUP_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 29,
};

const DEFAULT_FOLLOW_SPRING: SpringOptions = {
  stiffness: 200,
  damping: 17,
};

interface PreviewCardContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  openDelay: number;
  closeDelay: number;
  followCursor: FollowCursorAxis;
  followSpring: SpringOptions;
  triggerRef: React.RefObject<HTMLElement | null>;
  openTimerRef: React.MutableRefObject<number | null>;
  closeTimerRef: React.MutableRefObject<number | null>;
  scheduleOpen: () => void;
  scheduleClose: () => void;
  cancelTimers: () => void;
  cursorOffsetX: ReturnType<typeof useMotionValue<number>>;
  cursorOffsetY: ReturnType<typeof useMotionValue<number>>;
  positionMetaRef: React.MutableRefObject<{
    side: PreviewCardSide;
    sideOffset: number;
    align: PreviewCardAlign;
    alignOffset: number;
  }>;
}

const PreviewCardContext = createContext<PreviewCardContextValue | null>(null);

function usePreviewCardContext(part: string): PreviewCardContextValue {
  const ctx = useContext(PreviewCardContext);
  if (!ctx) {
    throw new Error(`PreviewCard.${part} must be used within PreviewCard.Root`);
  }
  return ctx;
}

export interface PreviewCardRootProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Hover open delay in ms (supports Base UI `delay` or `openDelay`). */
  delay?: number;
  openDelay?: number;
  closeDelay?: number;
  followCursor?: FollowCursorAxis;
  followCursorSpringOptions?: SpringOptions;
  children: React.ReactNode;
}

const Root: React.FC<PreviewCardRootProps> = ({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  delay,
  openDelay,
  closeDelay = 180,
  followCursor = false,
  followCursorSpringOptions = DEFAULT_FOLLOW_SPRING,
  children,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? Boolean(controlledOpen) : uncontrolledOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const triggerRef = useRef<HTMLElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const effectiveOpenDelay = openDelay ?? delay ?? 350;

  const cursorOffsetX = useMotionValue(0);
  const cursorOffsetY = useMotionValue(0);

  const cancelTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleOpen = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) return;
    if (effectiveOpenDelay <= 0) {
      setOpen(true);
      return;
    }
    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      setOpen(true);
    }, effectiveOpenDelay);
  }, [effectiveOpenDelay, open, setOpen]);

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!open) return;
    if (closeDelay <= 0) {
      setOpen(false);
      return;
    }
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setOpen(false);
    }, closeDelay);
  }, [closeDelay, open, setOpen]);

  useEffect(() => () => cancelTimers(), [cancelTimers]);

  const positionMetaRef = useRef<{
    side: PreviewCardSide;
    sideOffset: number;
    align: PreviewCardAlign;
    alignOffset: number;
  }>({
    side: 'bottom',
    sideOffset: 8,
    align: 'center',
    alignOffset: 0,
  });

  const value = useMemo<PreviewCardContextValue>(
    () => ({
      open,
      setOpen,
      openDelay: effectiveOpenDelay,
      closeDelay,
      followCursor,
      followSpring: followCursorSpringOptions,
      triggerRef,
      openTimerRef,
      closeTimerRef,
      scheduleOpen,
      scheduleClose,
      cancelTimers,
      cursorOffsetX,
      cursorOffsetY,
      positionMetaRef,
    }),
    [
      open,
      setOpen,
      effectiveOpenDelay,
      closeDelay,
      followCursor,
      followCursorSpringOptions,
      scheduleOpen,
      scheduleClose,
      cancelTimers,
      cursorOffsetX,
      cursorOffsetY,
    ]
  );

  return (
    <PreviewCardContext.Provider value={value}>
      {children}
    </PreviewCardContext.Provider>
  );
};

export interface PreviewCardTriggerProps
  extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  render?:
    | React.ReactElement
    | ((props: Record<string, any>) => React.ReactElement);
  asChild?: boolean;
  children?: React.ReactNode;
}

const Trigger = React.forwardRef<HTMLElement, PreviewCardTriggerProps>(
  ({ render, asChild, href, className, children, onPointerEnter, onPointerLeave, onPointerMove, onFocus, onBlur, ...rest }, ref) => {
    const ctx = usePreviewCardContext('Trigger');

    const assignRef = useCallback(
      (node: HTMLElement | null) => {
        ctx.triggerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) (ref as React.MutableRefObject<HTMLElement | null>).current = node;
      },
      [ctx.triggerRef, ref]
    );

    const handlePointerEnter = (e: React.PointerEvent<any>) => {
      onPointerEnter?.(e);
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      ctx.scheduleOpen();
    };

    const handlePointerLeave = (e: React.PointerEvent<any>) => {
      onPointerLeave?.(e);
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      ctx.cursorOffsetX.set(0);
      ctx.cursorOffsetY.set(0);
      ctx.scheduleClose();
    };

    const handlePointerMove = (e: React.PointerEvent<any>) => {
      onPointerMove?.(e);
      if (!ctx.followCursor || (e.pointerType !== 'mouse' && e.pointerType !== 'pen')) return;
      const el = ctx.triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.5;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.5;
      if (ctx.followCursor === true || ctx.followCursor === 'x') ctx.cursorOffsetX.set(dx);
      if (ctx.followCursor === true || ctx.followCursor === 'y') ctx.cursorOffsetY.set(dy);
    };

    const handleFocus = (e: React.FocusEvent<any>) => {
      onFocus?.(e);
      ctx.scheduleOpen();
    };

    const handleBlur = (e: React.FocusEvent<any>) => {
      onBlur?.(e);
      ctx.scheduleClose();
    };

    const sharedProps = {
      ref: assignRef,
      'data-popup-open': ctx.open ? '' : undefined,
      onPointerEnter: handlePointerEnter,
      onPointerLeave: handlePointerLeave,
      onPointerMove: handlePointerMove,
      onFocus: handleFocus,
      onBlur: handleBlur,
      ...rest,
    };

    if (typeof render === 'function') {
      return render({ ...sharedProps, className, href, children });
    }
    if (render && React.isValidElement(render)) {
      return React.cloneElement(render as React.ReactElement<any>, {
        ...sharedProps,
        className: [className, (render.props as any)?.className].filter(Boolean).join(' '),
      });
    }
    if (asChild && React.isValidElement(children)) {
      return React.cloneElement(children as React.ReactElement<any>, {
        ...sharedProps,
        className: [className, (children.props as any)?.className].filter(Boolean).join(' '),
      });
    }

    if (href) {
      return (
        <a
          href={href}
          className={className}
          {...(sharedProps as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
        >
          {children}
        </a>
      );
    }

    return (
      <span
        tabIndex={0}
        className={className}
        {...(sharedProps as React.HTMLAttributes<HTMLSpanElement>)}
      >
        {children}
      </span>
    );
  }
);
Trigger.displayName = 'PreviewCard.Trigger';

const PortalContext = createContext<{ keepMounted: boolean }>({ keepMounted: false });

export interface PreviewCardPortalProps {
  keepMounted?: boolean;
  container?: Element | null;
  children: React.ReactNode;
}

const Portal: React.FC<PreviewCardPortalProps> = ({
  keepMounted = false,
  container,
  children,
}) => {
  const [host, setHost] = useState<Element | null>(() => container ?? getFullscreenPortalHost());

  useEffect(() => {
    if (container !== undefined) {
      setHost(container);
      return;
    }
    const sync = () => setHost(getFullscreenPortalHost());
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [container]);

  if (!host) return null;

  return createPortal(
    <PortalContext.Provider value={{ keepMounted }}>{children}</PortalContext.Provider>,
    host
  );
};

export interface PreviewCardPositionerProps extends React.HTMLAttributes<HTMLDivElement> {
  side?: PreviewCardSide;
  sideOffset?: number;
  align?: PreviewCardAlign;
  alignOffset?: number;
  children: React.ReactNode;
}

function getTransformOrigin(side: PreviewCardSide, align: PreviewCardAlign): string {
  const opp: Record<PreviewCardSide, string> = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left',
  };
  if (side === 'top' || side === 'bottom') {
    const horiz = align === 'start' ? 'left' : align === 'end' ? 'right' : 'center';
    return `${horiz} ${opp[side]}`;
  }
  const vert = align === 'start' ? 'top' : align === 'end' ? 'bottom' : 'center';
  return `${opp[side]} ${vert}`;
}

const Positioner: React.FC<PreviewCardPositionerProps> = ({
  side = 'bottom',
  sideOffset = 6,
  align = 'center',
  alignOffset = 0,
  className,
  style,
  children,
  onPointerEnter,
  onPointerLeave,
  ...rest
}) => {
  const ctx = usePreviewCardContext('Positioner');
  const { keepMounted } = useContext(PortalContext);
  const posRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; origin: string }>({
    left: -9999,
    top: -9999,
    origin: getTransformOrigin(side, align),
  });

  ctx.positionMetaRef.current = { side, sideOffset, align, alignOffset };

  const computePosition = useCallback(() => {
    const triggerEl = ctx.triggerRef.current;
    const posEl = posRef.current;
    if (!triggerEl || !posEl) return;

    const tr = triggerEl.getBoundingClientRect();
    const pr = posEl.getBoundingClientRect();
    const pw = pr.width || 240;
    const ph = pr.height || 100;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let resolvedSide = side;
    if (side === 'bottom' && tr.bottom + sideOffset + ph > vh - 12 && tr.top - sideOffset - ph > 12) {
      resolvedSide = 'top';
    } else if (side === 'top' && tr.top - sideOffset - ph < 12 && tr.bottom + sideOffset + ph < vh - 12) {
      resolvedSide = 'bottom';
    } else if (side === 'right' && tr.right + sideOffset + pw > vw - 12 && tr.left - sideOffset - pw > 12) {
      resolvedSide = 'left';
    } else if (side === 'left' && tr.left - sideOffset - pw < 12 && tr.right + sideOffset + pw < vw - 12) {
      resolvedSide = 'right';
    }

    let left = tr.left;
    let top = tr.bottom + sideOffset;

    if (resolvedSide === 'top' || resolvedSide === 'bottom') {
      top = resolvedSide === 'bottom' ? tr.bottom + sideOffset : tr.top - ph - sideOffset;
      if (align === 'start') left = tr.left + alignOffset;
      else if (align === 'end') left = tr.right - pw + alignOffset;
      else left = tr.left + tr.width / 2 - pw / 2 + alignOffset;
    } else {
      left = resolvedSide === 'right' ? tr.right + sideOffset : tr.left - pw - sideOffset;
      if (align === 'start') top = tr.top + alignOffset;
      else if (align === 'end') top = tr.bottom - ph + alignOffset;
      else top = tr.top + tr.height / 2 - ph / 2 + alignOffset;
    }

    left = Math.max(8, Math.min(vw - pw - 8, left));
    top = Math.max(8, Math.min(vh - ph - 8, top));

    setCoords({ left, top, origin: getTransformOrigin(resolvedSide, align) });
  }, [ctx.triggerRef, side, sideOffset, align, alignOffset]);

  useLayoutEffect(() => {
    if (!ctx.open) return;
    computePosition();
    const raf = window.requestAnimationFrame(computePosition);
    window.addEventListener('resize', computePosition);
    window.addEventListener('scroll', computePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', computePosition);
      window.removeEventListener('scroll', computePosition, true);
    };
  }, [ctx.open, computePosition]);

  const shouldRender = ctx.open || keepMounted;

  return (
    <AnimatePresence>
      {shouldRender && (
        <div
          ref={posRef}
          onPointerEnter={(e) => {
            onPointerEnter?.(e);
            if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
              ctx.cancelTimers();
            }
          }}
          onPointerLeave={(e) => {
            onPointerLeave?.(e);
            if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
              ctx.scheduleClose();
            }
          }}
          style={
            {
              position: 'fixed',
              left: coords.left,
              top: coords.top,
              zIndex: 2147483635,
              '--transform-origin': coords.origin,
              pointerEvents: ctx.open ? 'auto' : 'none',
              ...style,
            } as React.CSSProperties
          }
          className={className}
          {...rest}
        >
          {children}
        </div>
      )}
    </AnimatePresence>
  );
};

export interface PreviewCardPopupProps {
  transition?: Transition;
  exitTransition?: Transition;
  render?:
    | React.ReactElement
    | ((props: Record<string, any>) => React.ReactElement);
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

const Popup: React.FC<PreviewCardPopupProps> = ({
  transition = DEFAULT_POPUP_TRANSITION,
  exitTransition,
  render,
  className,
  style,
  children,
}) => {
  const ctx = usePreviewCardContext('Popup');
  const { keepMounted } = useContext(PortalContext);
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();

  const smoothX = useSpring(ctx.cursorOffsetX, ctx.followSpring);
  const smoothY = useSpring(ctx.cursorOffsetY, ctx.followSpring);

  const openTrans = useMemo(
    () =>
      prefersReduced
        ? { duration: 0.14 }
        : scaleTransition(transition, tempo),
    [prefersReduced, transition, tempo]
  );
  const closeTrans = useMemo(
    () =>
      prefersReduced
        ? { duration: 0.12 }
        : scaleTransition(exitTransition || transition, tempo),
    [prefersReduced, exitTransition, transition, tempo]
  );

  const motionProps = {
    initial: prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 },
    animate: ctx.open
      ? prefersReduced
        ? { opacity: 1 }
        : { opacity: 1, scale: 1, transition: openTrans }
      : prefersReduced
        ? { opacity: 0 }
        : { opacity: 0, scale: 0.8, transition: closeTrans },
    exit: prefersReduced
      ? { opacity: 0, transition: { duration: 0.12 } }
      : { opacity: 0, scale: 0.8, transition: closeTrans },
    style: {
      transformOrigin: 'var(--transform-origin, center top)',
      x: ctx.followCursor
        ? prefersReduced
          ? ctx.cursorOffsetX
          : smoothX
        : undefined,
      y: ctx.followCursor
        ? prefersReduced
          ? ctx.cursorOffsetY
          : smoothY
        : undefined,
      visibility: !ctx.open && keepMounted ? ('hidden' as const) : undefined,
      ...style,
    },
    'data-open': ctx.open ? '' : undefined,
    'data-closed': !ctx.open ? '' : undefined,
    className:
      className ??
      'w-72 rounded-xl border border-black/[0.09] dark:border-white/[0.11] bg-white/95 dark:bg-[#191b22]/95 backdrop-blur-xl p-3.5 text-zinc-900 dark:text-zinc-100 shadow-2xl',
  };

  if (render) {
    const rendered =
      typeof render === 'function'
        ? render({ children })
        : React.cloneElement(render as React.ReactElement<any>, { children });
    const renderClassName =
      typeof render !== 'function' && React.isValidElement(render)
        ? (render.props as any)?.className
        : undefined;
    return (
      <motion.div
        {...motionProps}
        className={renderClassName || motionProps.className}
      >
        {rendered}
      </motion.div>
    );
  }

  return <motion.div {...motionProps}>{children}</motion.div>;
};

const Arrow: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div aria-hidden="true" className={className} {...props}>
    {children}
  </div>
);

const Backdrop: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div aria-hidden="true" className={className} {...props} />;

const Viewport: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={className} {...props}>
    {children}
  </div>
);

export const PreviewCard = {
  Root,
  Trigger,
  Portal,
  Positioner,
  Popup,
  Arrow,
  Backdrop,
  Viewport,
};

export const HoverCard = PreviewCard;
