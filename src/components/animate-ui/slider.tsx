import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion, useReducedMotion, type Transition } from 'motion/react';
import { scaleTransition, useAnimateUITempo } from './provider';
import { cn } from '../../lib/utils';

const DEFAULT_SLIDER_SPRING: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 32,
};

interface SliderContextValue {
  values: number[];
  min: number;
  max: number;
  step: number;
  orientation: 'horizontal' | 'vertical';
  disabled: boolean;
  locale: string;
  format?: Intl.NumberFormatOptions;
  isDragging: boolean;
  isTrackPress: boolean;
  activeThumbIndex: number | null;
  setActiveThumbIndex: (idx: number | null) => void;
  setIsDragging: (v: boolean) => void;
  setIsTrackPress: (v: boolean) => void;
  commitValue: (index: number, nextVal: number, isFinal?: boolean) => void;
  trackRef: React.RefObject<HTMLDivElement | null>;
}

const SliderContext = createContext<SliderContextValue | null>(null);

function useSliderContext(part: string): SliderContextValue {
  const ctx = useContext(SliderContext);
  if (!ctx) throw new Error(`Slider.${part} must be used within Slider.Root`);
  return ctx;
}

function snapToStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, raw));
  const steps = Math.round((clamped - min) / step);
  const precision = (step.toString().split('.')[1] || '').length;
  const val = Number((min + steps * step).toFixed(precision));
  return Math.max(min, Math.min(max, val));
}

export interface SliderRootProps<T extends number | number[] = number>
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> {
  defaultValue?: T;
  value?: T;
  onValueChange?: (value: T) => void;
  onValueCommitted?: (value: T) => void;
  min?: number;
  max?: number;
  step?: number;
  orientation?: 'horizontal' | 'vertical';
  disabled?: boolean;
  locale?: string;
  format?: Intl.NumberFormatOptions;
}

function normalizeValues(v: number | number[] | undefined, fallback: number): number[] {
  if (Array.isArray(v)) return v.length ? [...v] : [fallback];
  if (typeof v === 'number' && Number.isFinite(v)) return [v];
  return [fallback];
}

const Root: React.FC<SliderRootProps<any>> = ({
  defaultValue = 50,
  value: controlledValue,
  onValueChange,
  onValueCommitted,
  min = 0,
  max = 100,
  step = 1,
  orientation = 'horizontal',
  disabled = false,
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

  const isRange = Array.isArray(controlledValue ?? defaultValue);
  const [uncontrolled, setUncontrolled] = useState<number[]>(() =>
    normalizeValues(defaultValue, min)
  );
  const isControlled = controlledValue !== undefined;
  const values = isControlled
    ? normalizeValues(controlledValue, min)
    : uncontrolled;

  const [isDragging, setIsDragging] = useState(false);
  const [isTrackPress, setIsTrackPress] = useState(false);
  const [activeThumbIndex, setActiveThumbIndex] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const commitValue = useCallback(
    (thumbIndex: number, nextVal: number, isFinal = false) => {
      const snapped = snapToStep(nextVal, min, max, step);
      const nextArr = [...values];
      nextArr[thumbIndex] = snapped;
      if (nextArr.length === 2) {
        if (thumbIndex === 0 && nextArr[0] > nextArr[1]) nextArr[0] = nextArr[1];
        if (thumbIndex === 1 && nextArr[1] < nextArr[0]) nextArr[1] = nextArr[0];
      }
      if (!isControlled) setUncontrolled(nextArr);
      const payload = isRange ? nextArr : nextArr[0];
      onValueChange?.(payload);
      if (isFinal) onValueCommitted?.(payload);
    },
    [values, min, max, step, isControlled, isRange, onValueChange, onValueCommitted]
  );

  const ctx = useMemo<SliderContextValue>(
    () => ({
      values,
      min,
      max,
      step,
      orientation,
      disabled,
      locale: resolvedLocale,
      format,
      isDragging,
      isTrackPress,
      activeThumbIndex,
      setActiveThumbIndex,
      setIsDragging,
      setIsTrackPress,
      commitValue,
      trackRef,
    }),
    [
      values,
      min,
      max,
      step,
      orientation,
      disabled,
      resolvedLocale,
      format,
      isDragging,
      isTrackPress,
      activeThumbIndex,
      commitValue,
    ]
  );

  return (
    <SliderContext.Provider value={ctx}>
      <div
        data-disabled={disabled ? '' : undefined}
        data-orientation={orientation}
        className={cn(
          'relative flex w-full select-none flex-col gap-1.5',
          disabled && 'opacity-50 pointer-events-none',
          className
        )}
        {...props}
      >
        {children}
      </div>
    </SliderContext.Provider>
  );
};

const Label: React.FC<React.LabelHTMLAttributes<HTMLLabelElement>> = ({
  className,
  children,
  ...props
}) => (
  <label
    className={cn(
      'text-xs font-medium text-zinc-700 dark:text-zinc-200',
      className
    )}
    {...props}
  >
    {children}
  </label>
);

const Value: React.FC<React.HTMLAttributes<HTMLSpanElement>> = ({
  className,
  ...props
}) => {
  const { values, locale, format } = useSliderContext('Value');
  const formatted = values
    .map((v) => {
      try {
        return new Intl.NumberFormat(locale, format).format(v);
      } catch {
        return String(v);
      }
    })
    .join(' – ');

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

const Control: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  onPointerDown,
  ...props
}) => {
  const ctx = useSliderContext('Control');

  const valueFromPointer = (clientX: number, clientY: number) => {
    const el = ctx.trackRef.current;
    if (!el) return ctx.values[0];
    const rect = el.getBoundingClientRect();
    const ratio =
      ctx.orientation === 'vertical'
        ? 1 - (clientY - rect.top) / Math.max(1, rect.height)
        : (clientX - rect.left) / Math.max(1, rect.width);
    const clamped = Math.max(0, Math.min(1, ratio));
    return ctx.min + clamped * (ctx.max - ctx.min);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onPointerDown?.(e);
    if (ctx.disabled || e.button !== 0) return;
    e.preventDefault();

    const targetVal = valueFromPointer(e.clientX, e.clientY);
    let chosenIdx = 0;
    if (ctx.values.length > 1) {
      let bestDist = Infinity;
      ctx.values.forEach((v, i) => {
        const d = Math.abs(v - targetVal);
        if (d < bestDist) {
          bestDist = d;
          chosenIdx = i;
        }
      });
    }

    const clickedThumb = Boolean((e.target as HTMLElement).closest('[data-slider-thumb]'));
    ctx.setActiveThumbIndex(chosenIdx);
    ctx.setIsTrackPress(!clickedThumb);
    ctx.setIsDragging(clickedThumb);
    ctx.commitValue(chosenIdx, targetVal, false);

    let moved = false;
    const onMove = (ev: PointerEvent) => {
      moved = true;
      if (!clickedThumb) {
        ctx.setIsTrackPress(false);
        ctx.setIsDragging(true);
      }
      ctx.commitValue(chosenIdx, valueFromPointer(ev.clientX, ev.clientY), false);
    };

    const onUp = (ev: PointerEvent) => {
      const finalVal = moved ? valueFromPointer(ev.clientX, ev.clientY) : targetVal;
      ctx.commitValue(chosenIdx, finalVal, true);
      ctx.setIsDragging(false);
      ctx.setIsTrackPress(false);
      ctx.setActiveThumbIndex(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      className={cn(
        'relative flex touch-none select-none items-center py-2 cursor-pointer',
        ctx.orientation === 'vertical' && 'flex-col h-full w-auto py-0 px-2',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

const Track: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => {
  const { trackRef, orientation } = useSliderContext('Track');
  return (
    <div
      ref={trackRef}
      className={cn(
        'relative grow rounded-full bg-black/[0.1] dark:bg-white/[0.12]',
        orientation === 'vertical' ? 'w-1.5 h-full' : 'h-1.5 w-full',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export interface SliderIndicatorProps extends React.HTMLAttributes<HTMLDivElement> {
  transition?: Transition;
  render?: React.ReactElement | ((props: Record<string, any>) => React.ReactElement);
}

const Indicator: React.FC<SliderIndicatorProps> = ({
  transition = DEFAULT_SLIDER_SPRING,
  render,
  className,
  style,
}) => {
  const { values, min, max, orientation, isTrackPress } = useSliderContext('Indicator');
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();

  const span = Math.max(0.0001, max - min);
  const startPct =
    values.length > 1 ? Math.max(0, Math.min(100, ((values[0] - min) / span) * 100)) : 0;
  const endPct = Math.max(
    startPct,
    Math.min(100, (((values.length > 1 ? values[1] : values[0]) - min) / span) * 100)
  );
  const widthPct = endPct - startPct;

  const activeTransition =
    isTrackPress && !prefersReduced ? scaleTransition(transition, tempo) : { duration: 0 };

  const geom =
    orientation === 'vertical'
      ? { bottom: `${startPct}%`, height: `${widthPct}%`, left: 0, right: 0 }
      : { left: `${startPct}%`, width: `${widthPct}%`, top: 0, bottom: 0 };

  const cls = cn(
    'absolute rounded-full bg-[var(--brand-blue)]',
    className
  );

  if (render && React.isValidElement(render)) {
    return (
      <motion.div
        initial={false}
        animate={geom}
        transition={activeTransition}
        style={style}
        className={cn(cls, (render.props as any)?.className)}
      />
    );
  }

  return (
    <motion.div
      aria-hidden="true"
      initial={false}
      animate={geom}
      transition={activeTransition}
      style={style}
      className={cls}
    />
  );
};

export interface SliderThumbProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  index?: number;
  transition?: Transition;
  render?: React.ReactElement | ((props: Record<string, any>) => React.ReactElement);
}

const Thumb: React.FC<SliderThumbProps> = ({
  index = 0,
  transition = DEFAULT_SLIDER_SPRING,
  render,
  className,
  style,
  onKeyDown,
  ...rest
}) => {
  const ctx = useSliderContext('Thumb');
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();

  const val = ctx.values[index] ?? ctx.min;
  const span = Math.max(0.0001, ctx.max - ctx.min);
  const pct = Math.max(0, Math.min(100, ((val - ctx.min) / span) * 100));

  const isPressed = ctx.activeThumbIndex === index;
  const shouldStretch = isPressed && !prefersReduced;
  const springTrans = prefersReduced ? { duration: 0 } : scaleTransition(transition, tempo);
  const posTrans = ctx.isTrackPress && !prefersReduced ? springTrans : { duration: 0 };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>) => {
    onKeyDown?.(e);
    if (ctx.disabled) return;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = ctx.step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -ctx.step;
    else if (e.key === 'PageUp') delta = ctx.step * 10;
    else if (e.key === 'PageDown') delta = -ctx.step * 10;
    else if (e.key === 'Home') {
      e.preventDefault();
      ctx.commitValue(index, ctx.min, true);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      ctx.commitValue(index, ctx.max, true);
      return;
    }
    if (delta !== 0) {
      e.preventDefault();
      ctx.setIsTrackPress(false);
      ctx.commitValue(index, val + delta, true);
    }
  };

  // Base width/height = 16px; pressed stretches by 3/16 -> 19px along track!
  const posStyle =
    ctx.orientation === 'vertical'
      ? { bottom: `${pct}%`, left: '50%' }
      : { left: `${pct}%`, top: '50%' };

  const sizeAnim =
    ctx.orientation === 'vertical'
      ? { height: shouldStretch ? 19 : 16, width: 16 }
      : { width: shouldStretch ? 19 : 16, height: 16 };

  return (
    <motion.span
      role="slider"
      tabIndex={ctx.disabled ? -1 : 0}
      aria-valuemin={ctx.min}
      aria-valuemax={ctx.max}
      aria-valuenow={val}
      aria-orientation={ctx.orientation}
      data-slider-thumb=""
      data-pressed={isPressed ? '' : undefined}
      onKeyDown={handleKeyDown}
      initial={false}
      animate={{ ...posStyle, ...sizeAnim }}
      transition={{
        left: posTrans,
        bottom: posTrans,
        width: springTrans,
        height: springTrans,
      }}
      style={{
        position: 'absolute',
        x: '-50%',
        y: ctx.orientation === 'vertical' ? '50%' : '-50%',
        ...style,
      }}
      className={cn(
        'block rounded-full border-2 border-[var(--brand-blue)] bg-white shadow-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/45 cursor-grab active:cursor-grabbing',
        className
      )}
      {...(rest as any)}
    >
      {render && React.isValidElement(render) ? render : null}
    </motion.span>
  );
};

export const Slider = {
  Root,
  Label,
  Value,
  Control,
  Track,
  Indicator,
  Thumb,
};
