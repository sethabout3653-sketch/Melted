"use client";

import React, { useRef, useState } from "react";
import {
  AnimatePresence,
  MotionValue,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import { cn } from "../../lib/utils";

export interface FloatingDockItem {
  id?: string;
  title: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  badge?: number;
  separatorBefore?: boolean;
  highlight?: "accent" | "rose" | "amber";
}

export const FloatingDock = ({
  items,
  desktopClassName,
  mobileClassName,
}: {
  items: FloatingDockItem[];
  desktopClassName?: string;
  mobileClassName?: string;
}) => {
  return (
    <>
      <FloatingDockDesktop items={items} className={desktopClassName} />
      <FloatingDockMobile items={items} className={mobileClassName} />
    </>
  );
};

const FloatingDockMobile = ({
  items,
  className,
}: {
  items: FloatingDockItem[];
  className?: string;
}) => {
  return (
    <nav
      aria-label="Dock navigation"
      className={cn(
        "flex md:hidden items-center justify-center gap-1.5 max-w-[calc(100vw-1rem)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-2.5 pt-2 pb-2.5 rounded-2xl bg-neutral-100/92 dark:bg-[#171718]/92 border border-black/[0.08] dark:border-white/[0.09] shadow-[0_14px_34px_rgba(0,0,0,0.38)] backdrop-blur-md",
        className,
      )}
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.id || `${item.title}-${idx}`}>
          {item.separatorBefore && (
            <span
              aria-hidden="true"
              className="w-px h-6 bg-black/12 dark:bg-white/14 shrink-0 mx-1"
            />
          )}
          <div className="relative flex flex-col items-center shrink-0">
            <button
              type="button"
              onClick={item.onClick}
              aria-label={item.title}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "relative flex size-10 items-center justify-center rounded-full transition-[background-color,transform,color] duration-150 active:scale-90 cursor-pointer",
                item.active
                  ? "bg-neutral-300 dark:bg-[#343439] text-neutral-950 dark:text-white"
                  : "bg-neutral-200 dark:bg-[#26262a] text-neutral-700 dark:text-neutral-200",
              )}
            >
              <span className="size-[18px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full">
                {item.icon}
              </span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--brand-blue)] text-white text-[9px] font-semibold tabular-nums flex items-center justify-center shadow-sm">
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </button>
            <span
              aria-hidden="true"
              className={cn(
                "mt-1 size-1 rounded-full transition-opacity duration-150",
                item.active
                  ? "bg-neutral-800 dark:bg-neutral-200 opacity-100"
                  : "opacity-0",
              )}
            />
          </div>
        </React.Fragment>
      ))}
    </nav>
  );
};

const FloatingDockDesktop = ({
  items,
  className,
}: {
  items: FloatingDockItem[];
  className?: string;
}) => {
  const mouseX = useMotionValue(Infinity);
  return (
    <motion.nav
      aria-label="Dock"
      onMouseMove={(e) => mouseX.set(e.clientX)}
      onMouseLeave={() => mouseX.set(Infinity)}
      className={cn(
        "mx-auto hidden md:flex items-center gap-2 rounded-2xl bg-neutral-100/92 dark:bg-[#171718]/92 border border-black/[0.08] dark:border-white/[0.09] px-3 pt-2.5 pb-1.5 shadow-[0_18px_46px_-10px_rgba(0,0,0,0.48)] backdrop-blur-md",
        className,
      )}
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.id || `${item.title}-${idx}`}>
          {item.separatorBefore && (
            <span
              aria-hidden="true"
              className="mx-1 mb-1.5 h-7 w-px bg-black/12 dark:bg-white/14 shrink-0"
            />
          )}
          <IconSlot mouseX={mouseX} {...item} />
        </React.Fragment>
      ))}
    </motion.nav>
  );
};

/**
 * Fixed-width slot prevents horizontal sibling jitter and hitbox wobble.
 * Magnification uses GPU-composited scale + translateY anchored to the bottom.
 */
function IconSlot({
  mouseX,
  title,
  icon,
  href,
  onClick,
  active,
  badge,
}: {
  mouseX: MotionValue<number>;
} & FloatingDockItem) {
  const slotRef = useRef<HTMLDivElement>(null);

  const distance = useTransform(mouseX, (val) => {
    if (!Number.isFinite(val)) return 1000;
    const bounds = slotRef.current?.getBoundingClientRect();
    if (!bounds) return 1000;
    return val - (bounds.x + bounds.width / 2);
  });

  const rawScale = useTransform(distance, [-110, 0, 110], [1, 1.32, 1]);
  const rawY = useTransform(distance, [-110, 0, 110], [0, -7, 0]);

  const scale = useSpring(rawScale, { mass: 0.12, stiffness: 280, damping: 20 });
  const y = useSpring(rawY, { mass: 0.12, stiffness: 280, damping: 20 });

  const [hovered, setHovered] = useState(false);

  const visual = (
    <motion.div
      style={{ scale, y, transformOrigin: "bottom center" }}
      whileTap={{ scale: 0.92 }}
      className={cn(
        "relative flex size-[42px] items-center justify-center rounded-full transition-colors duration-150 cursor-pointer select-none will-change-transform",
        active
          ? "bg-neutral-300 text-neutral-950 dark:bg-[#35353a] dark:text-white ring-1 ring-black/10 dark:ring-white/15"
          : "bg-neutral-200 text-neutral-700 hover:bg-neutral-300/85 dark:bg-[#26262a] dark:text-neutral-200 dark:hover:bg-[#313136]",
      )}
    >
      <span className="size-[19px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full">
        {icon}
      </span>

      {typeof badge === "number" && badge > 0 && (
        <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand-blue)] text-white text-[9.5px] font-semibold tabular-nums flex items-center justify-center shadow-sm">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </motion.div>
  );

  return (
    <div
      ref={slotRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex w-[44px] flex-col items-center shrink-0"
    >
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            className="pointer-events-none absolute -top-11 left-1/2 -translate-x-1/2 z-50 w-fit rounded-lg border border-black/10 dark:border-white/12 bg-neutral-100/95 dark:bg-[#232327]/95 px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap text-neutral-900 dark:text-neutral-100 shadow-lg"
          >
            {title}
          </motion.div>
        )}
      </AnimatePresence>

      {href && !onClick ? (
        <a
          href={href}
          aria-label={title}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] rounded-full"
        >
          {visual}
        </a>
      ) : (
        <button
          type="button"
          onClick={onClick}
          aria-label={title}
          aria-current={active ? "page" : undefined}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] rounded-full"
        >
          {visual}
        </button>
      )}

      <span
        aria-hidden="true"
        className={cn(
          "mt-1 size-1 rounded-full transition-opacity duration-150",
          active
            ? "bg-neutral-800 dark:bg-neutral-200 opacity-100"
            : "opacity-0",
        )}
      />
    </div>
  );
}
