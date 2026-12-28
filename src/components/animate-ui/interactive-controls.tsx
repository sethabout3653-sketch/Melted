"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Star,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";

/* 7. ConfirmHoldButton — hold-to-confirm destructive action button */
export interface ConfirmHoldButtonProps {
  label?: string;
  holdingLabel?: string;
  holdDurationMs?: number;
  icon?: LucideIcon;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
}

export const ConfirmHoldButton: React.FC<ConfirmHoldButtonProps> = ({
  label = "Hold to Delete",
  holdingLabel = "Keep holding…",
  holdDurationMs = 950,
  icon: Icon,
  onConfirm,
  disabled = false,
  className,
}) => {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancel = () => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => cancel, []);

  const start = () => {
    if (disabled) return;
    cancel();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      setHolding(false);
      timerRef.current = null;
      onConfirm();
    }, holdDurationMs);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !holding) start();
      }}
      onKeyUp={cancel}
      className={cn(
        "relative overflow-hidden h-9 px-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap shrink-0 transition-colors hover:bg-rose-500/15 disabled:opacity-45 disabled:pointer-events-none",
        className
      )}
    >
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ scaleX: holding ? 1 : 0 }}
        transition={
          holding
            ? { duration: holdDurationMs / 1000, ease: "linear" }
            : { duration: 0.14 }
        }
        style={{ transformOrigin: "left center" }}
        className="absolute inset-0 bg-rose-600/25 dark:bg-rose-500/30 pointer-events-none"
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
        <span>{holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
};

/* 8. AsyncActionButton — idle / loading / success feedback button */
export type AsyncButtonState = "idle" | "loading" | "success" | "error";

export interface AsyncActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  status?: AsyncButtonState;
  loadingLabel?: string;
  successLabel?: string;
  icon?: LucideIcon;
}

export const AsyncActionButton: React.FC<AsyncActionButtonProps> = ({
  status = "idle",
  loadingLabel = "Working…",
  successLabel = "Saved",
  icon: Icon,
  children,
  className,
  disabled,
  ...props
}) => {
  const isBusy = status === "loading";
  const isDone = status === "success";

  return (
    <motion.button
      type="button"
      whileTap={isBusy || disabled ? undefined : { scale: 0.97 }}
      disabled={disabled || isBusy}
      className={cn(
        "h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer select-none whitespace-nowrap shrink-0 disabled:opacity-50 disabled:pointer-events-none",
        isDone
          ? "bg-emerald-600 text-white"
          : "bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200",
        className
      )}
      {...(props as any)}
    >
      {isBusy ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
      ) : isDone ? (
        <Check className="w-3.5 h-3.5 shrink-0" />
      ) : Icon ? (
        <Icon className="w-3.5 h-3.5 shrink-0" />
      ) : null}
      <span>{isBusy ? loadingLabel : isDone ? successLabel : children}</span>
    </motion.button>
  );
};

/* 9. SortOrderButton — animated direction sort toggle */
export interface SortOrderButtonProps {
  label: string;
  direction: "asc" | "desc";
  active?: boolean;
  onToggle: () => void;
  className?: string;
}

export const SortOrderButton: React.FC<SortOrderButtonProps> = ({
  label,
  direction,
  active = false,
  onToggle,
  className,
}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-pressed={active}
    className={cn(
      "h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none whitespace-nowrap shrink-0 active:scale-[0.97]",
      active
        ? "bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white"
        : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--secondary)]",
      className
    )}
  >
    <span>{label}</span>
    <motion.span
      animate={{ rotate: direction === "asc" ? 0 : 180 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="inline-flex shrink-0"
    >
      <ArrowUp className="w-3.5 h-3.5" />
    </motion.span>
  </button>
);

/* 10. CollapsiblePanel — smooth animated accordion container */
export interface CollapsiblePanelProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  open,
  children,
  className,
}) => (
  <AnimatePresence initial={false}>
    {open && (
      <motion.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: "auto", opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={cn("overflow-hidden", className)}
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);

/* 11. RatingControl — interactive spring star selector */
export interface RatingControlProps {
  value: number;
  max?: number;
  onChange?: (rating: number) => void;
  readOnly?: boolean;
  className?: string;
}

export const RatingControl: React.FC<RatingControlProps> = ({
  value,
  max = 5,
  onChange,
  readOnly = false,
  className,
}) => {
  const [hoverVal, setHoverVal] = useState<number | null>(null);
  const shown = hoverVal ?? value;

  return (
    <div
      className={cn("inline-flex items-center gap-1", className)}
      onMouseLeave={() => setHoverVal(null)}
    >
      {Array.from({ length: max }, (_, idx) => {
        const starNum = idx + 1;
        const filled = starNum <= shown;
        return (
          <motion.button
            key={starNum}
            type="button"
            disabled={readOnly}
            whileHover={readOnly ? undefined : { scale: 1.16 }}
            whileTap={readOnly ? undefined : { scale: 0.88 }}
            onMouseEnter={() => !readOnly && setHoverVal(starNum)}
            onClick={() => !readOnly && onChange?.(starNum)}
            aria-label={`Rate ${starNum} out of ${max}`}
            className={cn(
              "p-0.5 rounded transition-colors",
              readOnly ? "cursor-default" : "cursor-pointer",
              filled
                ? "text-neutral-900 dark:text-white"
                : "text-neutral-300 dark:text-neutral-700"
            )}
          >
            <Star className={cn("w-4 h-4", filled && "fill-current")} />
          </motion.button>
        );
      })}
    </div>
  );
};

/* 12. ScrollToTopPill — floating monochrome return-to-top CTA */
export interface ScrollToTopPillProps {
  visible: boolean;
  onClick: () => void;
  label?: string;
  className?: string;
}

export const ScrollToTopPill: React.FC<ScrollToTopPillProps> = ({
  visible,
  onClick,
  label = "Back to top",
  className,
}) => (
  <AnimatePresence>
    {visible && (
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 12, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.92 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        onClick={onClick}
        aria-label={label}
        className={cn(
          "h-9 px-3.5 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 border border-black/10 dark:border-white/15 shadow-lg inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-90 active:scale-95 transition-all cursor-pointer whitespace-nowrap",
          className
        )}
      >
        <ArrowDown className="w-3.5 h-3.5 rotate-180 shrink-0" />
        <span>{label}</span>
      </motion.button>
    )}
  </AnimatePresence>
);

/* 13. PulseRingButton — subtle monochrome spotlight button */
export interface PulseRingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: LucideIcon;
}

export const PulseRingButton: React.FC<PulseRingButtonProps> = ({
  icon: Icon,
  children,
  className,
  ...props
}) => (
  <motion.button
    type="button"
    whileHover={{ scale: 1.02 }}
    whileTap={{ scale: 0.97 }}
    className={cn(
      "h-9 px-4 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm ring-1 ring-black/10 dark:ring-white/20 hover:ring-2 hover:ring-neutral-400/50 transition-all cursor-pointer whitespace-nowrap shrink-0",
      className
    )}
    {...(props as any)}
  >
    {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
    <span>{children}</span>
  </motion.button>
);
