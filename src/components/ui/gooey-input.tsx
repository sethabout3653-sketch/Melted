"use client";

import {
  useState,
  useRef,
  useEffect,
  useId,
  useMemo,
  useCallback,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

function GooeyFilter({
  filterId,
  blur,
}: {
  filterId: string;
  blur: number;
}) {
  return (
    <svg className="pointer-events-none absolute h-0 w-0 overflow-hidden" aria-hidden>
      <defs>
        <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
          <feColorMatrix
            in="blur"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}

function SearchIcon({ layoutId }: { layoutId: string }) {
  return (
    <motion.svg
      layoutId={layoutId}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      className="size-4 shrink-0 text-[var(--brand-blue)]"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </motion.svg>
  );
}

const transition = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
  restDelta: 0.001,
};

const iconBubbleVariants = {
  collapsed: { scale: 0, opacity: 0 },
  expanded: { scale: 1, opacity: 1 },
};

export interface GooeyInputClassNames {
  root?: string;
  filterWrap?: string;
  buttonRow?: string;
  trigger?: string;
  input?: string;
  bubble?: string;
  bubbleSurface?: string;
}

export interface GooeyInputProps {
  placeholder?: string;
  className?: string;
  classNames?: GooeyInputClassNames;
  /** Collapsed control width in px */
  collapsedWidth?: number;
  /** Expanded control width in px */
  expandedWidth?: number;
  /** Horizontal offset when expanded (px), aligns detached bubble */
  expandedOffset?: number;
  /** Gaussian blur amount for the gooey SVG filter */
  gooeyBlur?: number;
  value?: string;
  defaultValue?: string;
  open?: boolean;
  autoFocus?: boolean;
  onValueChange?: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
  onFocus?: (e: FocusEvent<HTMLInputElement>) => void;
  onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}

export function GooeyInput({
  placeholder = "Type to search...",
  className,
  classNames,
  collapsedWidth = 115,
  expandedWidth = 200,
  expandedOffset = 50,
  gooeyBlur = 5,
  value: valueProp,
  defaultValue = "",
  open: openProp,
  autoFocus = false,
  onValueChange,
  onOpenChange,
  onFocus,
  onBlur,
  onKeyDown,
  inputRef: externalInputRef,
  disabled = false,
}: GooeyInputProps) {
  const reactId = useId();
  const safeId = reactId.replace(/:/g, "");
  const filterId = `gooey-filter-${safeId}`;
  const iconLayoutId = `gooey-input-icon-${safeId}`;
  const inputLayoutId = `gooey-input-field-${safeId}`;

  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const prevExpandedRef = useRef(false);
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(Boolean(autoFocus || defaultValue));
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);

  const isControlled = valueProp !== undefined;
  const searchText = isControlled ? valueProp : uncontrolledValue;

  const isOpenControlled = openProp !== undefined;
  const isExpanded = isOpenControlled ? openProp : uncontrolledExpanded;

  const setSearchText = useCallback(
    (next: string) => {
      if (!isControlled) {
        setUncontrolledValue(next);
      }
      onValueChange?.(next);
    },
    [isControlled, onValueChange],
  );

  const setExpanded = useCallback(
    (next: boolean) => {
      if (!isOpenControlled) {
        setUncontrolledExpanded(next);
      }
      onOpenChange?.(next);
    },
    [isOpenControlled, onOpenChange],
  );

  const [filterActive, setFilterActive] = useState(isExpanded);

  useEffect(() => {
    if (isExpanded) {
      setFilterActive(true);
    } else if (prevExpandedRef.current) {
      const timer = window.setTimeout(() => setFilterActive(false), 520);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isExpanded]);

  useEffect(() => {
    if (isExpanded && (prevExpandedRef.current === false || autoFocus)) {
      inputRef.current?.focus({ preventScroll: true });
    } else if (!isExpanded && prevExpandedRef.current && !isControlled) {
      setSearchText("");
    }
    prevExpandedRef.current = isExpanded;
  }, [isExpanded, isControlled, autoFocus, inputRef, setSearchText]);

  const buttonVariants = useMemo(
    () => ({
      collapsed: { width: collapsedWidth, marginLeft: 0 },
      expanded: { width: expandedWidth, marginLeft: expandedOffset },
    }),
    [collapsedWidth, expandedWidth, expandedOffset],
  );

  const handleExpand = useCallback(() => {
    if (disabled) return;
    if (!isExpanded) {
      setExpanded(true);
    } else {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [disabled, isExpanded, inputRef, setExpanded]);

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      setSearchText(e.target.value);
    },
    [setSearchText],
  );

  const handleBlur = useCallback(
    (e: FocusEvent<HTMLInputElement>) => {
      onBlur?.(e);
      if (!searchText && !isOpenControlled) setExpanded(false);
      else if (!searchText) setExpanded(false);
    },
    [onBlur, searchText, isOpenControlled, setExpanded],
  );

  // White only in light mode; sleek accent-tinted dark surface in dark mode.
  const surfaceClass =
    "bg-white text-zinc-900 dark:bg-[color-mix(in_srgb,var(--brand-blue)_14%,#0d111a)] dark:text-zinc-100 border border-[color-mix(in_srgb,var(--brand-blue)_38%,transparent)] shadow-[0_2px_12px_-4px_color-mix(in_srgb,var(--brand-blue)_42%,transparent)]";

  return (
    <div
      className={cn(
        "relative flex items-center justify-center",
        className,
        classNames?.root,
      )}
    >
      {filterActive && <GooeyFilter filterId={filterId} blur={gooeyBlur} />}

      <div
        className={cn(
          "relative flex h-10 items-center justify-center",
          classNames?.filterWrap,
        )}
        style={filterActive ? { filter: `url(#${filterId})` } : undefined}
      >
        <motion.div
          className={cn("flex h-10 items-center justify-center", classNames?.buttonRow)}
          variants={buttonVariants}
          initial={isExpanded ? "expanded" : "collapsed"}
          animate={isExpanded ? "expanded" : "collapsed"}
          transition={transition}
        >
          <div
            role={isExpanded ? undefined : "button"}
            tabIndex={isExpanded || disabled ? undefined : 0}
            onClick={handleExpand}
            onKeyDown={
              !isExpanded
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleExpand();
                    }
                  }
                : undefined
            }
            className={cn(
              "flex h-10 w-full cursor-pointer items-center justify-center rounded-full text-sm font-medium outline-none touch-manipulation transition-[border-color,box-shadow,background-color] hover:border-[var(--brand-blue)] focus-within:border-[var(--brand-blue)] focus-within:ring-2 focus-within:ring-[var(--brand-blue)]/30 focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/40",
              !isExpanded && collapsedWidth <= 48 ? "gap-0 px-0" : "gap-2 px-3.5",
              disabled && "pointer-events-none opacity-50",
              surfaceClass,
              classNames?.trigger,
            )}
          >
            {!isExpanded ? <SearchIcon layoutId={iconLayoutId} /> : null}
            <motion.input
              layoutId={inputLayoutId}
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={searchText}
              onChange={handleChange}
              onFocus={onFocus}
              onBlur={handleBlur}
              onKeyDown={(e) => {
                onKeyDown?.(e);
                if (e.key === "Escape") {
                  if (searchText) setSearchText("");
                  setExpanded(false);
                  inputRef.current?.blur();
                }
              }}
              disabled={disabled || !isExpanded}
              placeholder={placeholder}
              aria-label={placeholder}
              className={cn(
                "h-full bg-transparent text-sm text-zinc-900 dark:text-zinc-100 outline-none caret-[var(--brand-blue)] [&::-webkit-search-cancel-button]:hidden",
                !isExpanded && collapsedWidth <= 48
                  ? "pointer-events-none w-0 min-w-0 flex-none p-0 opacity-0"
                  : "min-w-0 flex-1",
                isExpanded
                  ? "placeholder:text-zinc-500 dark:placeholder:text-zinc-400"
                  : "pointer-events-none placeholder:text-zinc-600 dark:placeholder:text-zinc-300",
                classNames?.input,
              )}
            />
            {isExpanded && searchText && (
              <button
                type="button"
                aria-label="Clear search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchText("");
                  inputRef.current?.focus({ preventScroll: true });
                }}
                className="shrink-0 p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer touch-manipulation"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </motion.div>

        <motion.button
          type="button"
          tabIndex={-1}
          aria-label="Focus search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => inputRef.current?.focus({ preventScroll: true })}
          className={cn(
            "absolute top-1/2 left-0 flex size-10 -translate-y-1/2 items-center justify-center cursor-pointer",
            !isExpanded && "pointer-events-none",
            classNames?.bubble,
          )}
          variants={iconBubbleVariants}
          initial={isExpanded ? "expanded" : "collapsed"}
          animate={isExpanded ? "expanded" : "collapsed"}
          transition={transition}
        >
          <div
            className={cn(
              "flex size-10 items-center justify-center rounded-full",
              surfaceClass,
              classNames?.bubbleSurface,
            )}
          >
            <SearchIcon layoutId={iconLayoutId} />
          </div>
        </motion.button>
      </div>
    </div>
  );
}
