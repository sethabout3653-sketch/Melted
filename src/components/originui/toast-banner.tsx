import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ToastBannerTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastBannerProps {
  title: string;
  description?: string;
  tone?: ToastBannerTone;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  className?: string;
}

const TONE_CONFIG: Record<ToastBannerTone, { icon: React.ComponentType<{ className?: string }>; iconClass: string }> = {
  info: { icon: Info, iconClass: 'text-sky-600 dark:text-sky-400' },
  success: { icon: CheckCircle2, iconClass: 'text-emerald-600 dark:text-emerald-400' },
  warning: { icon: AlertCircle, iconClass: 'text-amber-600 dark:text-amber-400' },
  error: { icon: AlertCircle, iconClass: 'text-rose-600 dark:text-rose-400' },
};

/**
 * Origin UI ToastBanner — quiet, high-contrast status surface with optional action and dismiss control.
 */
export const ToastBanner: React.FC<ToastBannerProps> = ({
  title,
  description,
  tone = 'info',
  actionLabel,
  onAction,
  onDismiss,
  className,
}) => {
  const { icon: Icon, iconClass } = TONE_CONFIG[tone];

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-2xl border p-3.5 shadow-sm',
        'border-black/[0.08] bg-white text-neutral-900 dark:border-white/[0.1] dark:bg-zinc-900 dark:text-neutral-100',
        className
      )}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug">{title}</p>
        {description && (
          <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">{description}</p>
        )}
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-2 text-xs font-semibold text-[var(--brand-blue,#2563eb)] hover:underline cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-black/[0.05] hover:text-neutral-700 dark:hover:bg-white/[0.08] dark:hover:text-neutral-200 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

ToastBanner.displayName = 'ToastBanner';
