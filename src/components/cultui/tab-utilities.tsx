"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { Plus, X, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { KbdShortcut } from "../originui/kbd-shortcut";
import { BackgroundBeams, HoverBorderGradient, Meteors } from "../aceternity";

/* 14. TogglePillButton — stateful toggle button with optional tabular count */
export interface TogglePillButtonProps {
  active: boolean;
  onClick: () => void;
  icon?: LucideIcon;
  label: string;
  count?: number;
  className?: string;
}

export const TogglePillButton: React.FC<TogglePillButtonProps> = ({
  active,
  onClick,
  icon: Icon,
  label,
  count,
  className,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(
      "h-9 px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none whitespace-nowrap shrink-0 active:scale-[0.97]",
      active
        ? "bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white shadow-xs"
        : "bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)]",
      className
    )}
  >
    {Icon && <Icon className={cn("w-3.5 h-3.5 shrink-0", active && "fill-current")} />}
    <span>{label}</span>
    {typeof count === "number" && (
      <span
        className={cn(
          "text-[11px] tabular-nums opacity-75",
          active ? "text-inherit" : "text-[var(--muted-foreground)]"
        )}
      >
        {count}
      </span>
    )}
  </button>
);

/* 15. QuickFilterBar — horizontal animated filter bar for tabs */
export interface QuickFilterOption {
  id: string;
  label: string;
  count?: number;
  icon?: LucideIcon;
}

export interface QuickFilterBarProps {
  options: QuickFilterOption[];
  value: string;
  onChange: (id: string) => void;
  layoutId?: string;
  className?: string;
}

export const QuickFilterBar: React.FC<QuickFilterBarProps> = ({
  options,
  value,
  onChange,
  layoutId = "quick-filter-active",
  className,
}) => (
  <div
    role="tablist"
    className={cn(
      "inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/60 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-full",
      className
    )}
  >
    {options.map((opt) => {
      const isSelected = opt.id === value;
      const Icon = opt.icon;
      return (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={isSelected}
          onClick={() => onChange(opt.id)}
          className={cn(
            "relative px-3 h-7 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none whitespace-nowrap shrink-0",
            isSelected
              ? "text-white dark:text-neutral-950"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          )}
        >
          {isSelected && (
            <motion.span
              layoutId={layoutId}
              transition={{ type: "spring", stiffness: 500, damping: 36 }}
              className="absolute inset-0 rounded-lg bg-neutral-900 dark:bg-white shadow-xs"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-1.5">
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span className="text-[10.5px] opacity-75 tabular-nums">{opt.count}</span>
            )}
          </span>
        </button>
      );
    })}
  </div>
);

/* 16. InlineNoticeBanner — clean dismissible inline banner */
export interface InlineNoticeBannerProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const InlineNoticeBanner: React.FC<InlineNoticeBannerProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  onDismiss,
  className,
}) => (
  <div
    className={cn(
      "flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--card)] text-xs",
      className
    )}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {Icon && <Icon className="w-4 h-4 text-[var(--foreground)] shrink-0 opacity-80" />}
      <div className="min-w-0">
        <span className="font-semibold text-[var(--foreground)]">{title}</span>
        {description && (
          <span className="ml-1.5 text-[var(--muted-foreground)]">{description}</span>
        )}
      </div>
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="h-7 px-2.5 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-[11px] hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="h-7 w-7 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--secondary)] inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  </div>
);

/* 17. EmptyStatePanel — clean structured empty view with CTA */
export interface EmptyStatePanelProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyStatePanel: React.FC<EmptyStatePanelProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  className,
}) => (
  <div
    className={cn(
      "relative overflow-hidden flex flex-col items-center justify-center text-center px-6 py-12 rounded-2xl border border-[var(--border)] bg-[var(--card)]/70",
      className
    )}
  >
    <BackgroundBeams className="opacity-70" />
    <Meteors number={10} className="opacity-80" />
    {Icon && (
      <div className="relative mb-4">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl bg-[var(--brand-blue)]/25 blur-lg"
        />
        <motion.div
          initial={{ scale: 0.86, opacity: 0, y: 6 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 22, mass: 0.6 }}
          className="relative w-12 h-12 rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] flex items-center justify-center shadow-sm"
        >
          <Icon className="w-5 h-5" />
        </motion.div>
      </div>
    )}
    <h3 className="relative z-10 text-sm font-semibold text-[var(--foreground)]">{title}</h3>
    <p className="relative z-10 mt-1 text-xs text-[var(--muted-foreground)] max-w-xs leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <HoverBorderGradient
        radiusClassName="rounded-xl"
        containerClassName="mt-5"
        className="h-9 px-4 text-xs font-semibold text-[var(--foreground)]"
        onClick={onAction}
      >
        {actionLabel}
      </HoverBorderGradient>
    )}
  </div>
);

/* 18. StatSummaryStrip — hairline grid metric strip with tabular numerals */
export interface StatSummaryItem {
  label: string;
  value: string | number;
  hint?: string;
}

export interface StatSummaryStripProps {
  items: StatSummaryItem[];
  className?: string;
}

export const StatSummaryStrip: React.FC<StatSummaryStripProps> = ({ items, className }) => (
  <div
    className={cn(
      "grid grid-cols-2 sm:grid-cols-4 rounded-xl border border-[var(--border)] bg-[var(--card)] divide-x divide-y sm:divide-y-0 divide-[var(--border)] overflow-hidden",
      className
    )}
  >
    {items.map((item) => (
      <div key={item.label} className="px-4 py-3">
        <div className="text-[11px] font-medium text-[var(--muted-foreground)] truncate">
          {item.label}
        </div>
        <div className="mt-0.5 text-lg font-bold tracking-tight text-[var(--foreground)] tabular-nums">
          {item.value}
        </div>
        {item.hint && (
          <div className="text-[11px] text-[var(--muted-foreground)] truncate">{item.hint}</div>
        )}
      </div>
    ))}
  </div>
);

/* 19. CommandActionRow — interactive setting / shortcut row */
export interface CommandActionRowProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  shortcut?: string[];
  onClick: () => void;
  className?: string;
}

export const CommandActionRow: React.FC<CommandActionRowProps> = ({
  icon: Icon,
  title,
  description,
  shortcut,
  onClick,
  className,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      "w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--secondary)] text-left transition-colors cursor-pointer",
      className
    )}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {Icon && (
        <span className="w-8 h-8 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] text-[var(--foreground)] flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </span>
      )}
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[var(--foreground)] truncate">{title}</div>
        {description && (
          <div className="text-[11px] text-[var(--muted-foreground)] truncate">{description}</div>
        )}
      </div>
    </div>
    {shortcut && shortcut.length > 0 && <KbdShortcut keys={shortcut} className="shrink-0" />}
  </button>
);

/* 20. TagInputList — add/remove filter or note labels */
export interface TagInputListProps {
  tags: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  className?: string;
}

export const TagInputList: React.FC<TagInputListProps> = ({
  tags,
  onChange,
  placeholder = "Add label…",
  maxTags = 10,
  className,
}) => {
  const [draft, setDraft] = useState("");

  const addTag = () => {
    const clean = draft.trim();
    if (!clean || tags.includes(clean) || tags.length >= maxTags) return;
    onChange([...tags, clean]);
    setDraft("");
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-[var(--border)] bg-[var(--background)]",
        className
      )}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md bg-black/[0.06] dark:bg-white/[0.09] text-[11px] font-medium text-[var(--foreground)]"
        >
          <span>{tag}</span>
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            aria-label={`Remove ${tag}`}
            className="w-4 h-4 rounded hover:bg-black/10 dark:hover:bg-white/15 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        </span>
      ))}
      {tags.length < maxTags && (
        <div className="inline-flex items-center gap-1 flex-1 min-w-[110px]">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            placeholder={placeholder}
            className="w-full h-6 bg-transparent text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none"
          />
          {draft.trim() && (
            <button
              type="button"
              onClick={addTag}
              aria-label="Add label"
              className="w-6 h-6 rounded-md bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
