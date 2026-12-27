import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type Transition,
} from 'motion/react';
import { scaleTransition, useAnimateUITempo } from './provider';
import { cn } from '../../lib/utils';

const DEFAULT_PROGRESS_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 35,
  restDelta: 0.01,
  restSpeed: 0.1,
};

interface ProgressContextValue {
  value: number | null;
  min: number;
  max: number;
  pct: number;
  locale?: string;
  format?: Intl.NumberFormatOptions;
}

const ProgressContext = createContext<ProgressContextValue>({
  value: 0,
  min: 0,
  max: 100,
  pct: 0,
});

function formatProgressNumber(
  val: number,
  min: number,
  max: number,
  locale: string,
  format?: Intl.NumberFormatOptions
): string {
  try {
    if (format) {
      return new Intl.NumberFormat(locale, format).format(val);
    }
    const ratio = max > min ? (val - min) / (max - min) : 0;
    return new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(Math.max(0, Math.min(1, ratio)));
  } catch {
    const ratio = max > min ? ((val - min) / (max - min)) * 100 : 0;
    return `${Math.round(ratio)}%`;
  }
}

export interface ProgressRootProps
  extends React.HTMLAttributes<HTMLDivElement> {
  value: number | null;
  min?: number;
  max?: number;
  locale?: string;
  format?: Intl.NumberFormatOptions;
}

const Root: React.FC<ProgressRootProps> = ({
  value,
  min = 0,
  max = 100,
  locale,
  format,
  className,
  children,
  ...props
}) => {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  const resolvedLocale =
    locale ||
    (hydrated && typeof navigator !== 'undefined' && navigator.language
      ? navigator.language
      : 'en-US');

  const safeVal =
    value === null
      ? null
      : Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

  const pct =
    safeVal === null || max <= min
      ? 0
      : Math.max(0, Math.min(100, ((safeVal - min) / (max - min)) * 100));

  const ariaText =
    safeVal === null
      ? 'Loading'
      : formatProgressNumber(safeVal, min, max, resolvedLocale, format);

  const ctx = useMemo<ProgressContextValue>(
    () => ({
      value: safeVal,
      min,
      max,
      pct,
      locale: resolvedLocale,
      format,
    }),
    [safeVal, min, max, pct, resolvedLocale, format]
  );

  return (
    <ProgressContext.Provider value={ctx}>
      <div
        role="progressbar"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={safeVal === null ? undefined : safeVal}
        aria-valuetext={ariaText}
        data-indeterminate={safeVal === null ? '' : undefined}
        className={cn('w-full space-y-1.5', className)}
        {...props}
      >
        {children}
      </div>
    </ProgressContext.Provider>
  );
};

const Label: React.FC<React.LabelHTMLAttributes<HTMLLabelElement>> = ({
  className,
  children,
  ...props
}) => (
  <label
    className={cn(
      'text-xs font-medium text-zinc-700 dark:text-zinc-200 select-none',
      className
    )}
    {...props}
  >
    {children}
  </label>
);

const Track: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      'relative h-2 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export interface ProgressIndicatorProps
  extends React.HTMLAttributes<HTMLDivElement> {
  transition?: Transition;
}

const Indicator: React.FC<ProgressIndicatorProps> = ({
  transition = DEFAULT_PROGRESS_TRANSITION,
  className,
  style,
}) => {
  const { value, pct } = useContext(ProgressContext);
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
  }, []);

  if (value === null) {
    return (
      <motion.div
        aria-hidden="true"
        initial={{ x: '-100%' }}
        animate={{ x: '220%' }}
        transition={{ duration: 1.35 / tempo, repeat: Infinity, ease: 'easeInOut' }}
        style={{ width: '42%', ...style }}
        className={cn(
          'h-full rounded-full bg-[var(--brand-blue)]',
          className
        )}
      />
    );
  }

  const effectiveTransition =
    prefersReduced || !isMountedRef.current
      ? { duration: 0 }
      : scaleTransition(transition, tempo);

  return (
    <motion.div
      aria-hidden="true"
      initial={false}
      animate={{ width: `${pct}%` }}
      transition={effectiveTransition}
      style={style}
      className={cn(
        'h-full rounded-full bg-[var(--brand-blue)]',
        className
      )}
    />
  );
};

export interface ProgressValueProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
  transition?: Transition;
  children?: (formatted: string, value: number | null) => React.ReactNode;
}

const Value: React.FC<ProgressValueProps> = ({
  transition = DEFAULT_PROGRESS_TRANSITION,
  children,
  className,
  ...props
}) => {
  const { value, min, max, locale = 'en-US', format } = useContext(ProgressContext);
  const tempo = useAnimateUITempo();
  const motionVal = useMotionValue(value ?? min);
  const [displayVal, setDisplayVal] = useState<number>(value ?? min);

  useEffect(() => {
    if (value === null) return;
    const scaled = scaleTransition(transition, tempo) as any;
    const controls = animate(motionVal, value, {
      ...scaled,
      onUpdate: (latest) => setDisplayVal(latest),
    });
    return () => controls.stop();
  }, [value, transition, tempo, motionVal]);

  const formatted =
    value === null
      ? ''
      : formatProgressNumber(displayVal, min, max, locale, format);

  if (children) {
    return (
      <span className={cn('text-xs tabular-nums', className)} {...props}>
        {children(formatted, value)}
      </span>
    );
  }

  return (
    <span
      className={cn(
        'text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400',
        className
      )}
      {...props}
    >
      {formatted}
    </span>
  );
};

export const Progress = {
  Root,
  Label,
  Track,
  Indicator,
  Value,
};
