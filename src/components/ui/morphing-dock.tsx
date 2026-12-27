"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type Transition } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

export interface MorphingDockItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  panel: React.ReactNode;
  badge?: number | string;
}

export interface MorphingDockProps {
  items: MorphingDockItem[];
  defaultActiveId?: string | null;
  activeId?: string | null;
  onActiveIdChange?: (id: string | null) => void;
  stiffness?: number;
  damping?: number;
  closeOnOutsideClick?: boolean;
  className?: string;
  panelClassName?: string;
  dockClassName?: string;
}

/**
 * Morphing Dock (React Bits Pro):
 * An icon dock that springs open into interactive panels and dynamically
 * resizes with spring physics as you switch between tools.
 */
export const MorphingDock: React.FC<MorphingDockProps> = ({
  items,
  defaultActiveId = null,
  activeId: controlledActiveId,
  onActiveIdChange,
  stiffness = 380,
  damping = 30,
  closeOnOutsideClick = true,
  className,
  panelClassName,
  dockClassName,
}) => {
  const [uncontrolledActiveId, setUncontrolledActiveId] = useState<string | null>(
    defaultActiveId
  );
  const isControlled = controlledActiveId !== undefined;
  const activeId = isControlled ? controlledActiveId : uncontrolledActiveId;

  const setActiveId = useCallback(
    (id: string | null) => {
      if (!isControlled) setUncontrolledActiveId(id);
      onActiveIdChange?.(id);
    },
    [isControlled, onActiveIdChange]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeId || !closeOnOutsideClick) return;
    const handleDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveId(null);
    };
    document.addEventListener("mousedown", handleDown);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      window.removeEventListener("keydown", handleKey);
    };
  }, [activeId, closeOnOutsideClick, setActiveId]);

  const activeItem = items.find((item) => item.id === activeId);

  const springTransition: Transition = {
    type: "spring",
    stiffness,
    damping,
    mass: 0.8,
  };

  return (
    <div
      ref={containerRef}
      className={cn("relative flex flex-col items-center select-none", className)}
    >
      <motion.div
        layout
        transition={springTransition}
        className={cn(
          "relative overflow-hidden rounded-3xl border border-black/[0.09] dark:border-white/[0.12] bg-white/90 dark:bg-[#18191f]/92 backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.45)] text-zinc-900 dark:text-zinc-100",
          activeItem ? "p-3.5 sm:p-4 min-w-[280px] sm:min-w-[340px] max-w-[92vw]" : "p-1.5"
        )}
      >
        {/* Expanded Panel View */}
        <AnimatePresence mode="wait">
          {activeItem && (
            <motion.div
              key={activeItem.id}
              initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={cn("mb-3.5 space-y-3", panelClassName)}
            >
              {/* Panel Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-black/[0.07] dark:border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[var(--brand-blue)]/12 text-[var(--brand-blue)] flex items-center justify-center shrink-0 text-sm">
                    {activeItem.icon}
                  </span>
                  <span className="text-xs font-semibold tracking-tight truncate text-zinc-900 dark:text-white">
                    {activeItem.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  aria-label="Collapse panel"
                  className="w-6 h-6 rounded-md hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Panel Interactive Body */}
              <div className="w-full min-h-[100px] max-h-[360px] overflow-y-auto">
                {activeItem.panel}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dock Icons Row */}
        <motion.div
          layout
          transition={springTransition}
          className={cn(
            "flex items-center justify-center gap-1.5",
            activeItem && "pt-1 border-t border-black/[0.06] dark:border-white/[0.07]",
            dockClassName
          )}
        >
          {items.map((item) => {
            const isSelected = activeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(isSelected ? null : item.id)}
                aria-label={item.label}
                aria-pressed={isSelected}
                className={cn(
                  "relative flex size-10 items-center justify-center rounded-2xl transition-[background-color,color,transform] duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]",
                  isSelected
                    ? "bg-[var(--brand-blue)] text-white shadow-md scale-105"
                    : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.06] active:scale-95"
                )}
              >
                <span className="flex items-center justify-center size-5 [&>svg]:w-full [&>svg]:h-full pointer-events-none">
                  {item.icon}
                </span>

                {item.badge !== undefined && (
                  <span className="pointer-events-none absolute -top-1 -right-1 px-1 min-w-[15px] h-[15px] rounded-full bg-[var(--brand-blue)] text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
                    {item.badge}
                  </span>
                )}

                {/* Subtle active indicator dot when panel is collapsed */}
                {!activeItem && isSelected && (
                  <span className="absolute -bottom-1 size-1 rounded-full bg-[var(--brand-blue)]" />
                )}
              </button>
            );
          })}
        </motion.div>
      </motion.div>
    </div>
  );
};
