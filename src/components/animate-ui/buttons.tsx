import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type Transition,
} from 'motion/react';
import { scaleTransition, useAnimateUITempo } from './provider';
import { cn } from '../../lib/utils';

const DEFAULT_BUTTON_SPRING: Transition = {
  type: 'spring',
  stiffness: 550,
  damping: 30,
  restSpeed: 10,
};

const DEFAULT_ICON_SWAP: Transition = {
  duration: 0.15,
  ease: [0.23, 1, 0.32, 1],
};

export interface AnimateButtonProps extends HTMLMotionProps<'button'> {
  hoverScale?: number;
  tapScale?: number;
  transition?: Transition;
  asChild?: boolean;
  children?: React.ReactNode;
}

const motionTagCache = new Map<string, any>();
const motionCompCache = new WeakMap<object, any>();

function getMotionComponent(type: any) {
  if (typeof type === 'string') {
    let cached = motionTagCache.get(type);
    if (!cached) {
      cached = motion.create(type as any);
      motionTagCache.set(type, cached);
    }
    return cached;
  }
  if (type && (typeof type === 'object' || typeof type === 'function')) {
    let cached = motionCompCache.get(type);
    if (!cached) {
      cached = motion.create(type);
      motionCompCache.set(type, cached);
    }
    return cached;
  }
  return motion.button;
}

export const Button = React.forwardRef<HTMLButtonElement, AnimateButtonProps>(
  (
    {
      hoverScale = 1,
      tapScale = 0.97,
      transition = DEFAULT_BUTTON_SPRING,
      asChild = false,
      className,
      children,
      ...props
    },
    ref
  ) => {
    const tempo = useAnimateUITempo();
    const prefersReduced = useReducedMotion();
    const scaled = scaleTransition(transition, tempo);

    const motionProps = {
      whileHover:
        !prefersReduced && hoverScale !== 1 ? { scale: hoverScale } : undefined,
      whileTap: !prefersReduced ? { scale: tapScale } : undefined,
      transition: scaled,
    };

    if (asChild && React.isValidElement(children)) {
      const ChildEl = children as React.ReactElement<any>;
      const MotionChild = getMotionComponent(ChildEl.type);
      return (
        <MotionChild
          {...ChildEl.props}
          {...props}
          {...motionProps}
          ref={ref}
          className={cn(className, ChildEl.props?.className)}
        />
      );
    }

    return (
      <motion.button
        ref={ref}
        {...motionProps}
        className={cn('cursor-pointer', className)}
        {...props}
      >
        {children}
      </motion.button>
    );
  }
);
Button.displayName = 'AnimateUI.Button';

const CopyButtonContext = createContext<{ copied: boolean }>({ copied: false });

export function useCopyButton() {
  return useContext(CopyButtonContext);
}

export interface CopyButtonProps
  extends Omit<AnimateButtonProps, 'content'> {
  content: string;
  copied?: boolean;
  defaultCopied?: boolean;
  onCopiedChange?: (copied: boolean, content?: string) => void;
  delay?: number;
}

export const CopyButton = React.forwardRef<HTMLButtonElement, CopyButtonProps>(
  (
    {
      content,
      copied: controlledCopied,
      defaultCopied = false,
      onCopiedChange,
      delay = 3000,
      onClick,
      children,
      ...props
    },
    ref
  ) => {
    const [uncontrolledCopied, setUncontrolledCopied] = useState(defaultCopied);
    const isControlled = controlledCopied !== undefined;
    const copied = isControlled ? Boolean(controlledCopied) : uncontrolledCopied;
    const timerRef = useRef<number | null>(null);

    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    useEffect(() => clearTimer, []);

    const handleClick = useCallback(
      async (e: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(e);
        if (copied) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(content);
          }
        } catch {
          // Ignore clipboard permissions fallback
        }
        clearTimer();
        if (!isControlled) setUncontrolledCopied(true);
        onCopiedChange?.(true, content);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          if (!isControlled) setUncontrolledCopied(false);
          onCopiedChange?.(false, content);
        }, delay);
      },
      [copied, content, delay, isControlled, onClick, onCopiedChange]
    );

    const ctx = useMemo(() => ({ copied }), [copied]);

    return (
      <CopyButtonContext.Provider value={ctx}>
        <Button
          ref={ref}
          type="button"
          data-copied={copied ? '' : undefined}
          onClick={handleClick}
          {...props}
        >
          {children}
        </Button>
      </CopyButtonContext.Provider>
    );
  }
);
CopyButton.displayName = 'CopyButton';

export interface CopyButtonIconProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  icon: React.ReactNode;
  copiedIcon: React.ReactNode;
  transition?: Transition;
}

export const CopyButtonIcon: React.FC<CopyButtonIconProps> = ({
  icon,
  copiedIcon,
  transition = DEFAULT_ICON_SWAP,
  className,
  ...props
}) => {
  const { copied } = useCopyButton();
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();
  const scaled = scaleTransition(transition, tempo);

  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center',
        className
      )}
      {...props}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="copied"
            initial={{
              opacity: 0,
              filter: 'blur(2px)',
              scale: prefersReduced ? 1 : 0.5,
            }}
            animate={{
              opacity: 1,
              filter: 'blur(0px)',
              scale: 1,
            }}
            exit={{
              opacity: 0,
              filter: 'blur(2px)',
              scale: prefersReduced ? 1 : 0.5,
            }}
            transition={scaled}
            className="inline-flex items-center justify-center"
          >
            {copiedIcon}
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{
              opacity: 0,
              filter: 'blur(2px)',
              scale: prefersReduced ? 1 : 0.5,
            }}
            animate={{
              opacity: 1,
              filter: 'blur(0px)',
              scale: 1,
            }}
            exit={{
              opacity: 0,
              filter: 'blur(2px)',
              scale: prefersReduced ? 1 : 0.5,
            }}
            transition={scaled}
            className="inline-flex items-center justify-center"
          >
            {icon}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};
