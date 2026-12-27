import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
  type Transition,
} from 'motion/react';
import { scaleTransition, useAnimateUITempo } from './provider';
import { cn } from '../../lib/utils';

const DEFAULT_INDICATOR_SPRING: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 30,
};

const DEFAULT_PANEL_IN: Transition = {
  duration: 0.3,
  ease: [0.25, 0.1, 0.35, 1],
};

const DEFAULT_PANEL_OUT: Transition = {
  duration: 0.15,
  ease: [0, 0, 0.58, 1],
};

interface TabsContextValue {
  value: string;
  setValue: (next: string) => void;
  orientation: 'horizontal' | 'vertical';
  activateOnFocus: boolean;
  direction: number;
  registerTab: (val: string, idx: number, el: HTMLButtonElement | null) => void;
  getTabsOrdered: () => { value: string; el: HTMLButtonElement | null }[];
  hasCustomIndicator: boolean;
  setHasCustomIndicator: (v: boolean) => void;
  groupId: string;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext(part: string): TabsContextValue {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error(`Tabs.${part} must be used within Tabs.Root`);
  return ctx;
}

export interface TabsRootProps extends React.HTMLAttributes<HTMLDivElement> {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  orientation?: 'horizontal' | 'vertical';
  activateOnFocus?: boolean;
}

const Root: React.FC<TabsRootProps> = ({
  defaultValue = '',
  value: controlledValue,
  onValueChange,
  orientation = 'horizontal',
  activateOnFocus = true,
  className,
  children,
  ...props
}) => {
  const groupId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : uncontrolled;
  const [direction, setDirection] = useState(1);
  const [hasCustomIndicator, setHasCustomIndicator] = useState(false);

  const tabIndexMapRef = useRef<Map<string, { idx: number; el: HTMLButtonElement | null }>>(
    new Map()
  );

  const registerTab = useCallback(
    (val: string, idx: number, el: HTMLButtonElement | null) => {
      if (el) {
        tabIndexMapRef.current.set(val, { idx, el });
      } else {
        tabIndexMapRef.current.delete(val);
      }
    },
    []
  );

  const getTabsOrdered = useCallback(() => {
    return Array.from(tabIndexMapRef.current.entries())
      .sort((a, b) => a[1].idx - b[1].idx)
      .map(([v, info]) => ({ value: v, el: info.el }));
  }, []);

  const setValue = useCallback(
    (next: string) => {
      if (next === value) return;
      const curIdx = tabIndexMapRef.current.get(value)?.idx ?? 0;
      const nextIdx = tabIndexMapRef.current.get(next)?.idx ?? 0;
      setDirection(nextIdx >= curIdx ? 1 : -1);
      if (!isControlled) setUncontrolled(next);
      onValueChange?.(next);
    },
    [value, isControlled, onValueChange]
  );

  const ctx = useMemo<TabsContextValue>(
    () => ({
      value,
      setValue,
      orientation,
      activateOnFocus,
      direction,
      registerTab,
      getTabsOrdered,
      hasCustomIndicator,
      setHasCustomIndicator,
      groupId,
    }),
    [
      value,
      setValue,
      orientation,
      activateOnFocus,
      direction,
      registerTab,
      getTabsOrdered,
      hasCustomIndicator,
      groupId,
    ]
  );

  return (
    <TabsContext.Provider value={ctx}>
      <LayoutGroup id={groupId}>
        <div
          data-orientation={orientation}
          className={cn(
            'flex',
            orientation === 'vertical' ? 'flex-row gap-4' : 'flex-col gap-3',
            className
          )}
          {...props}
        >
          {children}
        </div>
      </LayoutGroup>
    </TabsContext.Provider>
  );
};

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  transition?: Transition;
}

const ListContext = createContext<{ transition: Transition }>({
  transition: DEFAULT_INDICATOR_SPRING,
});

const List: React.FC<TabsListProps> = ({
  transition = DEFAULT_INDICATOR_SPRING,
  className,
  children,
  ...props
}) => {
  const { orientation } = useTabsContext('List');
  let tabOrder = 0;
  const indexedChildren = React.Children.map(children, (child) => {
    if (React.isValidElement(child) && (child.type as any)?.__isTab) {
      const idx = tabOrder++;
      return React.cloneElement(child as React.ReactElement<any>, {
        __tabIndex: idx,
      });
    }
    return child;
  });

  return (
    <ListContext.Provider value={{ transition }}>
      <div
        role="tablist"
        aria-orientation={orientation}
        className={cn(
          'relative inline-flex items-center gap-1 rounded-xl bg-black/[0.045] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] p-1',
          orientation === 'vertical' && 'flex-col items-stretch',
          className
        )}
        {...props}
      >
        {indexedChildren}
      </div>
    </ListContext.Provider>
  );
};

export interface TabsTabProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
  __tabIndex?: number;
}

const Tab: React.FC<TabsTabProps> & { __isTab?: boolean } = ({
  value: tabValue,
  disabled,
  __tabIndex = 0,
  className,
  children,
  onClick,
  onFocus,
  onKeyDown,
  ...props
}) => {
  const ctx = useTabsContext('Tab');
  const { transition } = useContext(ListContext);
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const isActive = ctx.value === tabValue;

  useEffect(() => {
    ctx.registerTab(tabValue, __tabIndex, btnRef.current);
    return () => ctx.registerTab(tabValue, __tabIndex, null);
  }, [ctx, tabValue, __tabIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(e);
    const ordered = ctx.getTabsOrdered().filter((t) => !t.el?.disabled);
    const idx = ordered.findIndex((t) => t.value === tabValue);
    if (idx === -1) return;

    const prevKey = ctx.orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
    const nextKey = ctx.orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';

    let nextTarget: { value: string; el: HTMLButtonElement | null } | null = null;
    if (e.key === nextKey) nextTarget = ordered[(idx + 1) % ordered.length];
    else if (e.key === prevKey)
      nextTarget = ordered[(idx - 1 + ordered.length) % ordered.length];
    else if (e.key === 'Home') nextTarget = ordered[0];
    else if (e.key === 'End') nextTarget = ordered[ordered.length - 1];

    if (nextTarget?.el) {
      e.preventDefault();
      nextTarget.el.focus();
      if (ctx.activateOnFocus) ctx.setValue(nextTarget.value);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      ctx.setValue(tabValue);
    }
  };

  return (
    <button
      ref={btnRef}
      type="button"
      role="tab"
      disabled={disabled}
      aria-selected={isActive}
      tabIndex={isActive ? 0 : -1}
      data-active={isActive ? '' : undefined}
      onClick={(e) => {
        onClick?.(e);
        if (!disabled) ctx.setValue(tabValue);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        if (ctx.activateOnFocus && !disabled) ctx.setValue(tabValue);
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-[color] duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] cursor-pointer disabled:opacity-40 disabled:pointer-events-none',
        isActive
          ? 'text-zinc-950 dark:text-white'
          : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
        className
      )}
      {...props}
    >
      {isActive && !ctx.hasCustomIndicator && (
        <motion.span
          layoutId={`${ctx.groupId}-indicator`}
          aria-hidden="true"
          transition={
            prefersReduced
              ? { duration: 0 }
              : scaleTransition(transition, tempo)
          }
          className="absolute inset-0 -z-10 rounded-lg bg-white dark:bg-[#242731] border border-black/[0.06] dark:border-white/[0.08] shadow-xs"
        />
      )}
      {children}
    </button>
  );
};
Tab.__isTab = true;

const Indicator: React.FC<React.HTMLAttributes<HTMLSpanElement>> = ({
  className,
  ...props
}) => {
  const ctx = useTabsContext('Indicator');
  useEffect(() => {
    ctx.setHasCustomIndicator(true);
    return () => ctx.setHasCustomIndicator(false);
  }, [ctx]);
  return <span aria-hidden="true" className={className} {...props} />;
};

export interface TabsPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  keepMounted?: boolean;
  transition?: Transition;
  exitTransition?: Transition;
}

const Panel: React.FC<TabsPanelProps> = ({
  value: panelValue,
  keepMounted = false,
  transition = DEFAULT_PANEL_IN,
  exitTransition = DEFAULT_PANEL_OUT,
  className,
  children,
  ...props
}) => {
  const ctx = useTabsContext('Panel');
  const tempo = useAnimateUITempo();
  const prefersReduced = useReducedMotion();
  const isActive = ctx.value === panelValue;

  const slidePx = prefersReduced ? 0 : 12 * ctx.direction;
  const isVert = ctx.orientation === 'vertical';

  const enterTrans = scaleTransition(
    prefersReduced ? { duration: 0.2 } : transition,
    tempo
  );
  const leaveTrans = scaleTransition(exitTransition, tempo);

  if (keepMounted) {
    return (
      <motion.div
        role="tabpanel"
        hidden={!isActive}
        aria-hidden={!isActive}
        initial={false}
        animate={
          isActive
            ? { opacity: 1, x: 0, y: 0, filter: 'blur(0px)' }
            : { opacity: 0, filter: 'blur(5px)' }
        }
        transition={enterTrans}
        className={cn('focus:outline-none', className)}
        {...(props as any)}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {isActive && (
        <motion.div
          key={panelValue}
          role="tabpanel"
          initial={{
            opacity: 0,
            filter: 'blur(5px)',
            x: isVert ? 0 : slidePx,
            y: isVert ? slidePx : 0,
          }}
          animate={{
            opacity: 1,
            filter: 'blur(0px)',
            x: 0,
            y: 0,
            transition: enterTrans,
          }}
          exit={{
            opacity: 0,
            filter: 'blur(5px)',
            x: isVert ? 0 : -slidePx,
            y: isVert ? -slidePx : 0,
            transition: leaveTrans,
          }}
          className={cn('focus:outline-none', className)}
          {...(props as any)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const Tabs = {
  Root,
  List,
  Tab,
  Indicator,
  Panel,
};
