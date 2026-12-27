import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from 'motion/react';
import {
  getFullscreenPortalHost,
  scaleTransition,
  useAnimateUITempo,
} from './provider';
import { cn } from '../../lib/utils';

const DEFAULT_RISE_SPRING: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 17,
};

const DEFAULT_TOOLTIP_SPRING: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 29,
};

interface AvatarTooltipDescriptor {
  id: string;
  anchorEl: HTMLElement;
  content: React.ReactNode;
  className?: string;
}

interface AvatarGroupContextValue {
  activeTooltip: AvatarTooltipDescriptor | null;
  showTooltip: (item: AvatarTooltipDescriptor) => void;
  hideTooltip: (id: string) => void;
  side: 'top' | 'bottom' | 'left' | 'right';
  sideOffset: number;
  align: 'start' | 'center' | 'end';
  alignOffset: number;
  tooltipTransition: Transition;
}

const AvatarGroupContext = createContext<AvatarGroupContextValue | null>(null);

export interface AvatarGroupProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'translate'> {
  children: React.ReactElement | React.ReactElement[];
  invertOverlap?: boolean;
  translate?: string | number;
  transition?: Transition;
  tooltipTransition?: Transition;
  openDelay?: number;
  closeDelay?: number;
  side?: 'top' | 'bottom' | 'left' | 'right';
  sideOffset?: number;
  align?: 'start' | 'center' | 'end';
  alignOffset?: number;
}

export const AvatarGroup: React.FC<AvatarGroupProps> = ({
  children,
  invertOverlap = false,
  translate = '-30%',
  transition = DEFAULT_RISE_SPRING,
  tooltipTransition = DEFAULT_TOOLTIP_SPRING,
  openDelay = 0,
  closeDelay = 0,
  side = 'top',
  sideOffset = 14,
  align = 'center',
  alignOffset = 0,
  className,
  ...props
}) => {
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [activeTooltip, setActiveTooltip] =
    useState<AvatarTooltipDescriptor | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [host, setHost] = useState<Element | null>(() => getFullscreenPortalHost());

  useEffect(() => {
    const sync = () => setHost(getFullscreenPortalHost());
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const showTooltip = useCallback(
    (item: AvatarTooltipDescriptor) => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (openDelay <= 0) {
        setActiveTooltip(item);
        return;
      }
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        setActiveTooltip(item);
      }, openDelay);
    },
    [openDelay]
  );

  const hideTooltip = useCallback(
    (id: string) => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      const doHide = () =>
        setActiveTooltip((prev) => (prev?.id === id ? null : prev));
      if (closeDelay <= 0) {
        doHide();
        return;
      }
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        doHide();
      }, closeDelay);
    },
    [closeDelay]
  );

  useEffect(
    () => () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    },
    []
  );

  const ctx = useMemo<AvatarGroupContextValue>(
    () => ({
      activeTooltip,
      showTooltip,
      hideTooltip,
      side,
      sideOffset,
      align,
      alignOffset,
      tooltipTransition: scaleTransition(tooltipTransition, tempo) || tooltipTransition,
    }),
    [
      activeTooltip,
      showTooltip,
      hideTooltip,
      side,
      sideOffset,
      align,
      alignOffset,
      tooltipTransition,
      tempo,
    ]
  );

  const items = React.Children.toArray(children).filter(Boolean);
  const riseTrans = prefersReduced
    ? { duration: 0 }
    : scaleTransition(transition, tempo);

  const coords = useMemo(() => {
    if (!activeTooltip) return null;
    const r = activeTooltip.anchorEl.getBoundingClientRect();
    let x = r.left + r.width / 2 + alignOffset;
    let y = r.top - sideOffset;
    if (side === 'bottom') y = r.bottom + sideOffset;
    else if (side === 'left') {
      x = r.left - sideOffset;
      y = r.top + r.height / 2 + alignOffset;
    } else if (side === 'right') {
      x = r.right + sideOffset;
      y = r.top + r.height / 2 + alignOffset;
    }
    return { x, y };
  }, [activeTooltip, side, sideOffset, alignOffset]);

  return (
    <AvatarGroupContext.Provider value={ctx}>
      <div
        className={cn('flex items-center -space-x-2.5', className)}
        {...props}
      >
        {items.map((child, idx) => {
          const isHovered = hoveredIdx === idx;
          const zIndex = invertOverlap
            ? items.length - idx + (isHovered ? 30 : 0)
            : idx + 1 + (isHovered ? 30 : 0);

          return (
            <AvatarItemWrapper
              key={(child as React.ReactElement)?.key ?? idx}
              idx={idx}
              zIndex={zIndex}
              isHovered={isHovered}
              translate={translate}
              riseTrans={riseTrans}
              onHoverChange={(v) => setHoveredIdx(v ? idx : null)}
            >
              {child}
            </AvatarItemWrapper>
          );
        })}
      </div>

      {host &&
        createPortal(
          <AnimatePresence>
            {activeTooltip && coords && (
              <motion.div
                key="avatar-group-shared-tooltip"
                initial={{ opacity: 0, scale: prefersReduced ? 1 : 0.85, x: coords.x, y: coords.y }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: coords.x,
                  y: coords.y,
                  transition: prefersReduced
                    ? { duration: 0.12 }
                    : ctx.tooltipTransition,
                }}
                exit={{ opacity: 0, scale: prefersReduced ? 1 : 0.88, transition: { duration: 0.12 } }}
                style={{
                  position: 'fixed',
                  left: 0,
                  top: 0,
                  translateX:
                    side === 'top' || side === 'bottom'
                      ? align === 'start'
                        ? '0%'
                        : align === 'end'
                          ? '-100%'
                          : '-50%'
                      : side === 'left'
                        ? '-100%'
                        : '0%',
                  translateY:
                    side === 'top'
                      ? '-100%'
                      : side === 'bottom'
                        ? '0%'
                        : '-50%',
                  zIndex: 2147483636,
                  pointerEvents: 'none',
                }}
                className={cn(
                  'rounded-lg bg-zinc-950 dark:bg-zinc-900 border border-white/10 px-2.5 py-1.5 text-xs font-medium text-white shadow-xl whitespace-nowrap',
                  activeTooltip.className
                )}
              >
                {activeTooltip.content}
              </motion.div>
            )}
          </AnimatePresence>,
          host
        )}
    </AvatarGroupContext.Provider>
  );
};

const AvatarTooltipMetaContext = createContext<{
  onRegisterTooltip: (content: React.ReactNode | null, className?: string) => void;
}>({ onRegisterTooltip: () => {} });

const AvatarItemWrapper: React.FC<{
  idx: number;
  zIndex: number;
  isHovered: boolean;
  translate: string | number;
  riseTrans: Transition | undefined;
  onHoverChange: (hovered: boolean) => void;
  children: React.ReactNode;
}> = ({
  idx,
  zIndex,
  isHovered,
  translate,
  riseTrans,
  onHoverChange,
  children,
}) => {
  const ctx = useContext(AvatarGroupContext);
  const elRef = useRef<HTMLDivElement | null>(null);
  const tooltipMetaRef = useRef<{ content: React.ReactNode; className?: string } | null>(null);

  const onRegisterTooltip = useCallback(
    (content: React.ReactNode | null, className?: string) => {
      tooltipMetaRef.current = content ? { content, className } : null;
    },
    []
  );

  const handleEnter = () => {
    onHoverChange(true);
    if (ctx && elRef.current && tooltipMetaRef.current) {
      ctx.showTooltip({
        id: `av-${idx}`,
        anchorEl: elRef.current,
        content: tooltipMetaRef.current.content,
        className: tooltipMetaRef.current.className,
      });
    }
  };

  const handleLeave = () => {
    onHoverChange(false);
    ctx?.hideTooltip(`av-${idx}`);
  };

  return (
    <AvatarTooltipMetaContext.Provider value={{ onRegisterTooltip }}>
      <motion.div
        ref={elRef}
        onPointerEnter={handleEnter}
        onPointerLeave={handleLeave}
        onFocus={handleEnter}
        onBlur={handleLeave}
        animate={{ y: isHovered ? translate : 0 }}
        transition={riseTrans}
        style={{ zIndex }}
        className="relative shrink-0"
      >
        {children}
      </motion.div>
    </AvatarTooltipMetaContext.Provider>
  );
};

export interface AvatarGroupTooltipProps
  extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export const AvatarGroupTooltip: React.FC<AvatarGroupTooltipProps> = ({
  children,
  className,
}) => {
  const { onRegisterTooltip } = useContext(AvatarTooltipMetaContext);
  useEffect(() => {
    onRegisterTooltip(children, className);
    return () => onRegisterTooltip(null);
  }, [children, className, onRegisterTooltip]);
  return null;
};

export const AvatarGroupTooltipArrow: React.FC<
  React.SVGProps<SVGSVGElement>
> = ({ className, ...props }) => (
  <svg
    viewBox="0 0 10 5"
    aria-hidden="true"
    className={cn(
      'absolute left-1/2 -translate-x-1/2 -bottom-1 size-2.5 fill-zinc-950 dark:fill-zinc-900',
      className
    )}
    {...props}
  >
    <polygon points="0,0 5,5 10,0" />
  </svg>
);
