"use client";

import type { HTMLMotionProps } from "motion/react";
import { motion, useReducedMotion } from "motion/react";
import {
  Children,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useId,
  useMemo,
} from "react";
import { cn } from "../../../lib/utils";
import {
  handleTabListFocusCapture,
  handleTabListKeyDown,
  tabFocusClass,
  useTabSelection,
} from "./shared";

type GooeyTabsContextValue = {
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  focusedIndex: number;
  setFocusedIndex: (index: number) => void;
  indicatorId: string;
  reduceMotion: boolean;
};

const GooeyTabsContext = createContext<GooeyTabsContextValue | null>(null);

type GooeyTabSlotContextValue = {
  index: number;
  count: number;
};

const GooeyTabSlotContext = createContext<GooeyTabSlotContextValue | null>(null);

function useGooeyTabs() {
  const context = useContext(GooeyTabsContext);
  if (!context) {
    throw new Error("GooeyTabs primitives must be used within <GooeyTabs>.");
  }
  return context;
}

function GooeyTabSlot({
  index,
  count,
  children,
}: {
  index: number;
  count: number;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ index, count }), [index, count]);
  return <GooeyTabSlotContext.Provider value={value}>{children}</GooeyTabSlotContext.Provider>;
}

function useGooeyTabSlot() {
  const context = useContext(GooeyTabSlotContext);
  if (!context) {
    throw new Error("GooeyTabs.Tab must be a direct child of <GooeyTabs.List>.");
  }
  return context;
}

export type GooeyTabsRootProps = {
  children: ReactNode;
  defaultActiveIndex?: number;
  activeIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  /** Kept for API compatibility; the segmented indicator no longer uses an SVG blur filter. */
  intensity?: number;
  contrast?: number;
  lightness?: number;
  className?: string;
};

function GooeyTabsRoot({
  children,
  defaultActiveIndex = 0,
  activeIndex: activeIndexProp,
  onActiveIndexChange,
  className,
}: GooeyTabsRootProps) {
  const { activeIndex, setActiveIndex, focusedIndex, setFocusedIndex } = useTabSelection({
    defaultActiveIndex,
    activeIndex: activeIndexProp,
    onActiveIndexChange,
  });
  const indicatorId = `gooey-tabs-indicator-${useId().replace(/:/g, "")}`;
  const prefersReduced = useReducedMotion();
  const reduceMotion =
    Boolean(prefersReduced) ||
    (typeof document !== "undefined" &&
      document.documentElement.classList.contains("perf-lite"));

  const rootContext = useMemo(
    () => ({
      activeIndex,
      setActiveIndex,
      focusedIndex,
      setFocusedIndex,
      indicatorId,
      reduceMotion,
    }),
    [
      activeIndex,
      setActiveIndex,
      focusedIndex,
      setFocusedIndex,
      indicatorId,
      reduceMotion,
    ],
  );

  return (
    <GooeyTabsContext.Provider value={rootContext}>
      <div className={className}>{children}</div>
    </GooeyTabsContext.Provider>
  );
}

export type GooeyTabsListProps = ComponentProps<"nav"> & {
  "aria-label"?: string;
};

function GooeyTabsList({
  className,
  children,
  "aria-label": ariaLabel = "Tabs",
  onKeyDown,
  onFocusCapture,
  ...props
}: GooeyTabsListProps) {
  const { activeIndex, setActiveIndex, setFocusedIndex } = useGooeyTabs();
  const tabs = Children.toArray(children).filter(isValidElement);
  const count = tabs.length;

  return (
    <div
      className={cn(
        "inline-flex max-w-full items-center rounded-xl border border-black/[0.06] bg-black/[0.04] p-1 dark:border-white/[0.08] dark:bg-white/[0.05]",
        className
      )}
    >
      <nav
        aria-label={ariaLabel}
        className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        {...props}
      >
        <div
          role="tablist"
          tabIndex={0}
          onFocusCapture={(event: FocusEvent<HTMLElement>) => {
            onFocusCapture?.(event);
            handleTabListFocusCapture(event, activeIndex, setFocusedIndex);
          }}
          onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
            onKeyDown?.(event);
            if (!event.defaultPrevented) {
              handleTabListKeyDown(event, count, setActiveIndex, setFocusedIndex);
            }
          }}
          className="flex flex-nowrap items-center gap-0.5"
        >
          {tabs.map((tab, index) => (
            <GooeyTabSlot key={tab.key ?? index} index={index} count={count}>
              {tab}
            </GooeyTabSlot>
          ))}
        </div>
      </nav>
    </div>
  );
}

function GooeyTabsIcon({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center empty:hidden [&_svg]:size-4",
        className
      )}
      {...props}
    />
  );
}

function GooeyTabsLabel({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "min-w-0 select-none whitespace-nowrap text-[13px] font-medium leading-none",
        className
      )}
      {...props}
    />
  );
}

export type GooeyTabsTabProps = Omit<HTMLMotionProps<"button">, "children"> & {
  color: string;
  label?: string;
  badge?: number;
  children?: ReactNode;
};

/** Extract text from a Label so icon-only tabs still get an accessible name. */
function getVisibleLabel(children: ReactNode): string {
  let text = "";
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === GooeyTabsLabel) {
      const collect = (node: ReactNode): string => {
        if (node == null || typeof node === "boolean") return "";
        if (typeof node === "string" || typeof node === "number") return String(node);
        if (Array.isArray(node)) return node.map(collect).join("");
        if (isValidElement(node)) {
          return collect((node.props as { children?: ReactNode }).children);
        }
        return "";
      };
      text += collect((child.props as { children?: ReactNode }).children);
    }
  });
  return text.trim();
}

const INDICATOR_SPRING = { type: "spring" as const, stiffness: 520, damping: 36, mass: 0.55 };

function GooeyTabsTab({
  color,
  label,
  badge,
  className,
  children,
  onClick,
  onFocus,
  ...props
}: GooeyTabsTabProps) {
  const { activeIndex, setActiveIndex, setFocusedIndex, indicatorId, reduceMotion } =
    useGooeyTabs();
  const { index } = useGooeyTabSlot();
  const isSelected = activeIndex === index;

  const visibleLabel = getVisibleLabel(children);
  const ariaLabel = label ?? (visibleLabel ? undefined : `Tab ${index + 1}`);

  // Style the Icon chip and Label without changing their markup/API.
  const styledChildren = Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const childProps = child.props as { className?: string };
    if (child.type === GooeyTabsIcon) {
      return cloneElement(child as ReactElement<any>, {
        className: cn(
          "relative z-10 h-6 w-6 rounded-md text-white shadow-sm transition-[transform,opacity] duration-200 ease-out [&_svg]:size-3.5",
          color,
          isSelected
            ? "opacity-100 " + (reduceMotion ? "" : "scale-105")
            : "opacity-80 group-hover/tab:opacity-100",
          childProps.className
        ),
      });
    }
    if (child.type === GooeyTabsLabel) {
      return cloneElement(child as ReactElement<any>, {
        className: cn("relative z-10", childProps.className),
      });
    }
    return child;
  });

  return (
    <motion.button
      type="button"
      role="tab"
      aria-selected={isSelected}
      tabIndex={isSelected ? 0 : -1}
      {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          setActiveIndex(index);
        }
      }}
      onFocus={(event: FocusEvent<HTMLButtonElement>) => {
        onFocus?.(event);
        if (!event.defaultPrevented) {
          setFocusedIndex(index);
        }
      }}
      className={cn(
        tabFocusClass("rounded-lg"),
        "group/tab relative inline-flex h-9 shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium transition-colors duration-150",
        isSelected
          ? "text-[var(--foreground)]"
          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
        className
      )}
      {...props}
    >
      {isSelected && (
        <motion.span
          aria-hidden="true"
          layoutId={indicatorId}
          transition={reduceMotion ? { duration: 0 } : INDICATOR_SPRING}
          className="pointer-events-none absolute inset-0 rounded-lg bg-[var(--card)] shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)] dark:bg-white/[0.12] dark:shadow-[0_1px_2px_rgba(0,0,0,0.35),0_0_0_1px_rgba(255,255,255,0.08)]"
        />
      )}
      {styledChildren}
      {typeof badge === "number" && badge > 0 ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-0.5 -top-1 z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-blue)] px-1 text-[10px] font-semibold leading-none text-white shadow-sm"
        >
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </motion.button>
  );
}

export const GooeyTabs = Object.assign(GooeyTabsRoot, {
  List: GooeyTabsList,
  Tab: GooeyTabsTab,
  Icon: GooeyTabsIcon,
  Label: GooeyTabsLabel,
});

export default GooeyTabs;
export { GooeyTabsIcon, GooeyTabsLabel, GooeyTabsList, GooeyTabsRoot, GooeyTabsTab, useGooeyTabs };
