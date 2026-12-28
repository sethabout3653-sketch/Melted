"use client";

import React, { useState } from "react";
import { Check, ChevronDown, Copy, Grid3x3, LayoutGrid, List, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

/* 1. ActionIconButton — crisp dual-theme monochrome icon button */
export interface ActionIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  size?: "sm" | "md";
  tone?: "default" | "danger";
}

export const ActionIconButton = React.forwardRef<HTMLButtonElement, ActionIconButtonProps>(
  ({ active = false, size = "md", tone = "default", className, children, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-pressed={active || undefined}
      className={cn(
        "inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:opacity-45 disabled:pointer-events-none active:scale-95",
        size === "sm" ? "h-8 w-8 text-xs" : "h-9 w-9 text-sm",
        tone === "danger"
          ? "border-black/10 dark:border-white/12 text-neutral-600 dark:text-neutral-300 hover:bg-rose-600 hover:text-white hover:border-rose-600"
          : active
            ? "bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white shadow-xs"
            : "border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
);
ActionIconButton.displayName = "ActionIconButton";

/* 2. CopyActionButton — click to copy with morphing checkmark */
export interface CopyActionButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  onCopied?: () => void;
}

export const CopyActionButton: React.FC<CopyActionButtonProps> = ({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  className,
  onCopied,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary)] text-xs font-medium text-[var(--foreground)] transition-colors cursor-pointer select-none whitespace-nowrap shrink-0 active:scale-[0.98]",
        className
      )}
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
      ) : (
        <Copy className="w-3.5 h-3.5 opacity-75 shrink-0" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
};

/* 3. ButtonGroup — joined hairline toolbar button group */
export interface ButtonGroupProps {
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
}

export const ButtonGroup: React.FC<ButtonGroupProps> & {
  Item: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }>;
} = ({ children, className, "aria-label": ariaLabel }) => (
  <div
    role="group"
    aria-label={ariaLabel}
    className={cn(
      "inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--background)] divide-x divide-[var(--border)] overflow-hidden",
      className
    )}
  >
    {children}
  </div>
);

const ButtonGroupItem: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }> = ({
  active = false,
  className,
  children,
  ...props
}) => (
  <button
    type="button"
    aria-pressed={active || undefined}
    className={cn(
      "h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer select-none whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:bg-[var(--secondary)] disabled:opacity-45 disabled:pointer-events-none",
      active
        ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-950"
        : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
      className
    )}
    {...props}
  >
    {children}
  </button>
);
ButtonGroup.Item = ButtonGroupItem;

/* 4. SplitActionButton — primary button with attached secondary trigger */
export interface SplitActionButtonProps {
  label: string;
  icon?: LucideIcon;
  onPrimaryClick: () => void;
  onMenuClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  menuLabel?: string;
  disabled?: boolean;
  className?: string;
}

export const SplitActionButton: React.FC<SplitActionButtonProps> = ({
  label,
  icon: Icon,
  onPrimaryClick,
  onMenuClick,
  menuLabel = "More options",
  disabled = false,
  className,
}) => (
  <div
    className={cn(
      "inline-flex items-center rounded-lg border border-[var(--border)] bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 divide-x divide-white/15 dark:divide-black/15 overflow-hidden shadow-xs",
      disabled && "opacity-50 pointer-events-none",
      className
    )}
  >
    <button
      type="button"
      onClick={onPrimaryClick}
      disabled={disabled}
      className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
      <span>{label}</span>
    </button>
    <button
      type="button"
      onClick={onMenuClick}
      disabled={disabled}
      aria-label={menuLabel}
      className="h-9 w-8 inline-flex items-center justify-center hover:opacity-85 transition-opacity cursor-pointer shrink-0"
    >
      <ChevronDown className="w-3.5 h-3.5" />
    </button>
  </div>
);

/* 5. ToolbarDivider — subtle vertical or horizontal rule */
export interface ToolbarDividerProps {
  orientation?: "vertical" | "horizontal";
  className?: string;
}

export const ToolbarDivider: React.FC<ToolbarDividerProps> = ({
  orientation = "vertical",
  className,
}) => (
  <span
    aria-hidden="true"
    className={cn(
      "shrink-0 bg-black/[0.08] dark:bg-white/[0.1]",
      orientation === "vertical" ? "w-px h-5 mx-1" : "h-px w-full my-1.5",
      className
    )}
  />
);

/* 6. ViewModeToggle — monochrome grid / compact / list switcher */
export type ViewModeValue = "grid" | "compact" | "list";

export interface ViewModeToggleProps {
  value: ViewModeValue;
  onChange: (next: ViewModeValue) => void;
  modes?: ViewModeValue[];
  className?: string;
}

const MODE_META: Record<ViewModeValue, { label: string; icon: LucideIcon }> = {
  grid: { label: "Grid view", icon: LayoutGrid },
  compact: { label: "Compact view", icon: Grid3x3 },
  list: { label: "List view", icon: List },
};

export const ViewModeToggle: React.FC<ViewModeToggleProps> = ({
  value,
  onChange,
  modes = ["grid", "compact", "list"],
  className,
}) => (
  <ButtonGroup aria-label="View layout" className={className}>
    {modes.map((mode) => {
      const { label, icon: Icon } = MODE_META[mode];
      return (
        <ButtonGroup.Item
          key={mode}
          active={value === mode}
          onClick={() => onChange(mode)}
          aria-label={label}
          title={label}
          className="px-2.5"
        >
          <Icon className="w-3.5 h-3.5" />
        </ButtonGroup.Item>
      );
    })}
  </ButtonGroup>
);
