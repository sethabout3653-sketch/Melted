"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  MotionValue,
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import { Check, Trash2, X } from "lucide-react";
import { cn } from "../../lib/utils";
export { Dock, DockIcon, dockVariants, type DockProps, type DockIconProps } from "./dock";

export interface FloatingDockItem {
  id?: string;
  title: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onRemove?: () => void;
  active?: boolean;
  badge?: number;
  separatorBefore?: boolean;
  highlight?: "accent" | "rose" | "amber";
  reorderable?: boolean;
  removable?: boolean;
  isGame?: boolean;
  rawIcon?: boolean;
}

export interface FloatingDockProps {
  items: FloatingDockItem[];
  desktopClassName?: string;
  mobileClassName?: string;
  editMode?: boolean;
  onEnterEditMode?: () => void;
  onDoneEditMode?: () => void;
  onReorder?: (draggedId: string, targetId: string) => void;
  onDragActiveChange?: (active: boolean) => void;
  onDockContextMenu?: (e: React.MouseEvent) => void;
}

export const FloatingDock = ({
  items,
  desktopClassName,
  mobileClassName,
  editMode = false,
  onEnterEditMode,
  onDoneEditMode,
  onReorder,
  onDragActiveChange,
  onDockContextMenu,
}: FloatingDockProps) => {
  return (
    <>
      <FloatingDockDesktop
        items={items}
        className={desktopClassName}
        editMode={editMode}
        onEnterEditMode={onEnterEditMode}
        onDoneEditMode={onDoneEditMode}
        onReorder={onReorder}
        onDragActiveChange={onDragActiveChange}
        onDockContextMenu={onDockContextMenu}
      />
      <FloatingDockMobile
        items={items}
        className={mobileClassName}
        editMode={editMode}
        onEnterEditMode={onEnterEditMode}
        onDoneEditMode={onDoneEditMode}
        onReorder={onReorder}
        onDragActiveChange={onDragActiveChange}
        onDockContextMenu={onDockContextMenu}
      />
    </>
  );
};

interface SlotSnapshot {
  id: string;
  center: number;
  width: number;
}

interface DockDragSession {
  id: string;
  startX: number;
  startY: number;
  grabOffset: number;
  removable: boolean;
  onRemove?: () => void;
  active: boolean;
  heldLongPress: boolean;
  removeArmed: boolean;
  slots: SlotSnapshot[];
  originIdx: number;
  targetIdx: number;
}

function computeSiblingShifts(
  slots: SlotSnapshot[],
  originIdx: number,
  targetIdx: number
): Record<string, number> {
  const map: Record<string, number> = {};
  if (originIdx === targetIdx || !slots.length) return map;

  if (targetIdx > originIdx) {
    for (let i = originIdx + 1; i <= targetIdx; i++) {
      map[slots[i].id] = slots[i - 1].center - slots[i].center;
    }
  } else {
    for (let i = targetIdx; i < originIdx; i++) {
      map[slots[i].id] = slots[i + 1].center - slots[i].center;
    }
  }
  return map;
}

const REMOVE_DRAG_UP_THRESHOLD = -58;
const HOLD_EDIT_DURATION_MS = 340;
const DRAG_ACTIVATION_PX = 6;

function useDockDragReorder({
  containerRef,
  editMode,
  onEnterEditMode,
  onReorder,
  onDragActiveChange,
  mouseX,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  editMode?: boolean;
  onEnterEditMode?: () => void;
  onReorder?: (draggedId: string, targetId: string) => void;
  onDragActiveChange?: (active: boolean) => void;
  mouseX?: MotionValue<number>;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [siblingShifts, setSiblingShifts] = useState<Record<string, number>>({});
  const [removeArmed, setRemoveArmed] = useState(false);

  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);

  const sessionRef = useRef<DockDragSession | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef<{ id: string; until: number } | null>(null);
  const pendingSettleRef = useRef<{ id: string; fromX: number; fromY: number } | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const settleControlsRef = useRef<{ stop: () => void }[]>([]);

  const latestReorderRef = useRef(onReorder);
  const latestEnterEditRef = useRef(onEnterEditMode);
  const latestDragActiveRef = useRef(onDragActiveChange);
  const latestEditModeRef = useRef(Boolean(editMode));
  latestReorderRef.current = onReorder;
  latestEnterEditRef.current = onEnterEditMode;
  latestDragActiveRef.current = onDragActiveChange;
  latestEditModeRef.current = Boolean(editMode);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const stopActiveSettle = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    settleControlsRef.current.forEach((c) => {
      try {
        c.stop();
      } catch {}
    });
    settleControlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      stopActiveSettle();
    };
  }, [stopActiveSettle]);

  // Apply drop-settle offset synchronously after React commits the DOM reorder, before paint
  useLayoutEffect(() => {
    const pending = pendingSettleRef.current;
    if (!pending) return;
    pendingSettleRef.current = null;

    stopActiveSettle();
    dragX.set(pending.fromX);
    dragY.set(pending.fromY);

    if (Math.abs(pending.fromX) < 0.5 && Math.abs(pending.fromY) < 0.5) {
      dragX.set(0);
      dragY.set(0);
      setSettlingId(null);
      return;
    }

    const ctrlX = animate(dragX, 0, {
      type: "spring",
      stiffness: 620,
      damping: 44,
      mass: 0.42,
    });
    const ctrlY = animate(dragY, 0, {
      type: "spring",
      stiffness: 620,
      damping: 44,
      mass: 0.42,
    });
    settleControlsRef.current = [ctrlX, ctrlY];

    settleTimerRef.current = window.setTimeout(() => {
      stopActiveSettle();
      dragX.set(0);
      dragY.set(0);
      setSettlingId(null);
    }, 220);
  }, [settlingId, dragX, dragY, stopActiveSettle]);

  const beginPointerDown = useCallback(
    (e: React.PointerEvent, item: FloatingDockItem) => {
      if (!item.id) return;
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest("[data-dock-remove='true']")) return;
      if (!item.reorderable) return;

      e.preventDefault();
      clearHoldTimer();
      stopActiveSettle();
      setSettlingId(null);

      const session: DockDragSession = {
        id: item.id,
        startX: e.clientX,
        startY: e.clientY,
        grabOffset: 0,
        removable: Boolean(item.removable && item.onRemove),
        onRemove: item.onRemove,
        active: false,
        heldLongPress: false,
        removeArmed: false,
        slots: [],
        originIdx: -1,
        targetIdx: -1,
      };
      sessionRef.current = session;

      const snapshotSlots = (): SlotSnapshot[] => {
        const root = containerRef.current;
        if (!root) return [];
        return Array.from(root.querySelectorAll<HTMLElement>('[data-dock-reorderable="true"]'))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              id: el.dataset.dockSlotId || "",
              center: r.left + r.width / 2,
              width: r.width,
            };
          })
          .filter((s) => s.id && s.width > 0)
          .sort((a, b) => a.center - b.center);
      };

      const clampDesiredCenter = (desiredCenter: number, slots: SlotSnapshot[]) => {
        if (!slots.length) return desiredCenter;
        const minCenter = slots[0].center - 24;
        const maxCenter = slots[slots.length - 1].center + 24;
        return Math.max(minCenter, Math.min(maxCenter, desiredCenter));
      };

      const activateDrag = (curX: number, curY: number, fromLongPress: boolean) => {
        const s = sessionRef.current;
        if (!s || s.id !== session.id || s.active) return;

        // Read static outer slot centers (never scaled by hover)
        const slots = snapshotSlots();
        const originIdx = slots.findIndex((sl) => sl.id === s.id);
        if (originIdx === -1) return;

        s.active = true;
        s.heldLongPress = fromLongPress;
        s.slots = slots;
        s.originIdx = originIdx;
        s.targetIdx = originIdx;
        s.grabOffset = s.startX - slots[originIdx].center;

        suppressClickUntilRef.current = { id: s.id, until: Date.now() + 600 };
        mouseX?.set(Infinity);

        if (fromLongPress && !latestEditModeRef.current) {
          latestEnterEditRef.current?.();
        }

        const desiredCenter = clampDesiredCenter(curX - s.grabOffset, slots);
        const dy = curY - s.startY;
        const armed = s.removable && dy < REMOVE_DRAG_UP_THRESHOLD;
        s.removeArmed = armed;

        dragX.set(desiredCenter - slots[originIdx].center);
        dragY.set(Math.max(-96, Math.min(12, dy)));

        setSiblingShifts({});
        setDraggingId(s.id);
        setRemoveArmed(armed);
        latestDragActiveRef.current?.(true);
      };

      holdTimerRef.current = window.setTimeout(() => {
        activateDrag(session.startX, session.startY, true);
      }, HOLD_EDIT_DURATION_MS);

      const onWindowMove = (ev: PointerEvent) => {
        const s = sessionRef.current;
        if (!s || s.id !== session.id) return;
        const dx = ev.clientX - s.startX;
        const dy = ev.clientY - s.startY;

        if (!s.active) {
          if (Math.hypot(dx, dy) >= DRAG_ACTIVATION_PX) {
            clearHoldTimer();
            activateDrag(ev.clientX, ev.clientY, latestEditModeRef.current);
          } else {
            return;
          }
        }

        const canRemoveNow = s.removable && (s.heldLongPress || latestEditModeRef.current || dy < REMOVE_DRAG_UP_THRESHOLD - 12);
        const armed = canRemoveNow && dy < REMOVE_DRAG_UP_THRESHOLD;
        const desiredCenter = clampDesiredCenter(ev.clientX - s.grabOffset, s.slots);

        dragX.set(desiredCenter - s.slots[s.originIdx].center);
        dragY.set(Math.max(-96, Math.min(12, dy)));

        let nextIdx = s.targetIdx;
        if (!armed && s.slots.length > 1) {
          while (
            nextIdx > 0 &&
            desiredCenter < (s.slots[nextIdx - 1].center + s.slots[nextIdx].center) / 2 - 2
          ) {
            nextIdx--;
          }
          while (
            nextIdx < s.slots.length - 1 &&
            desiredCenter > (s.slots[nextIdx].center + s.slots[nextIdx + 1].center) / 2 + 2
          ) {
            nextIdx++;
          }
        }

        const prevEffectiveTargetIdx = s.removeArmed ? s.originIdx : s.targetIdx;
        const effectiveTargetIdx = armed ? s.originIdx : nextIdx;

        if (nextIdx !== s.targetIdx || armed !== s.removeArmed) {
          s.targetIdx = nextIdx;
          s.removeArmed = armed;
          setRemoveArmed(armed);
          setSiblingShifts(computeSiblingShifts(s.slots, s.originIdx, effectiveTargetIdx));
        } else if (effectiveTargetIdx !== prevEffectiveTargetIdx) {
          setSiblingShifts(computeSiblingShifts(s.slots, s.originIdx, effectiveTargetIdx));
        }
      };

      const finishPointer = (ev?: PointerEvent) => {
        clearHoldTimer();
        window.removeEventListener("pointermove", onWindowMove);
        window.removeEventListener("pointerup", finishPointer);
        window.removeEventListener("pointercancel", finishPointer);
        window.removeEventListener("blur", onBlur);

        const s = sessionRef.current;
        sessionRef.current = null;
        if (s?.active) {
          suppressClickUntilRef.current = { id: s.id, until: Date.now() + 260 };

          const dy = ev ? ev.clientY - s.startY : 0;
          const canRemoveNow = s.removable && (s.heldLongPress || latestEditModeRef.current || dy < REMOVE_DRAG_UP_THRESHOLD - 12);
          const armed = canRemoveNow && dy < REMOVE_DRAG_UP_THRESHOLD;
          const finalIdx = armed ? s.originIdx : s.targetIdx;
          const curWorldCenter = s.slots[s.originIdx].center + dragX.get();
          const finalSlotCenter = s.slots[finalIdx].center;
          const fromX = armed ? 0 : curWorldCenter - finalSlotCenter;
          const fromY = armed ? 0 : dragY.get();

          if (armed) {
            dragX.set(0);
            dragY.set(0);
            s.onRemove?.();
          } else {
            pendingSettleRef.current = { id: s.id, fromX, fromY };
            if (finalIdx !== s.originIdx && latestReorderRef.current) {
              const targetId = s.slots[finalIdx]?.id;
              if (targetId && targetId !== s.id) {
                latestReorderRef.current(s.id, targetId);
              }
            }
            setSettlingId(s.id);
          }

          latestDragActiveRef.current?.(false);
        } else {
          dragX.set(0);
          dragY.set(0);
        }

        setSiblingShifts({});
        setDraggingId(null);
        setRemoveArmed(false);
      };

      const onBlur = () => finishPointer();

      window.addEventListener("pointermove", onWindowMove);
      window.addEventListener("pointerup", finishPointer);
      window.addEventListener("pointercancel", finishPointer);
      window.addEventListener("blur", onBlur);
    },
    [containerRef, dragX, dragY, mouseX, stopActiveSettle]
  );

  const shouldSuppressClick = useCallback((id?: string) => {
    const sup = suppressClickUntilRef.current;
    if (!id || !sup) return false;
    return sup.id === id && Date.now() <= sup.until;
  }, []);

  return {
    draggingId,
    settlingId,
    siblingShifts,
    dragX,
    dragY,
    removeArmed,
    beginPointerDown,
    shouldSuppressClick,
  };
}

const FloatingDockMobile = ({
  items,
  className,
  editMode,
  onEnterEditMode,
  onDoneEditMode,
  onReorder,
  onDragActiveChange,
  onDockContextMenu,
}: {
  items: FloatingDockItem[];
  className?: string;
  editMode?: boolean;
  onEnterEditMode?: () => void;
  onDoneEditMode?: () => void;
  onReorder?: (draggedId: string, targetId: string) => void;
  onDragActiveChange?: (active: boolean) => void;
  onDockContextMenu?: (e: React.MouseEvent) => void;
}) => {
  const navRef = useRef<HTMLElement | null>(null);
  const {
    draggingId,
    settlingId,
    siblingShifts,
    dragX,
    dragY,
    removeArmed,
    beginPointerDown,
    shouldSuppressClick,
  } = useDockDragReorder({
    containerRef: navRef,
    editMode,
    onEnterEditMode,
    onReorder,
    onDragActiveChange,
  });

  const isInteracting = Boolean(draggingId);

  return (
    <div className="relative flex md:hidden flex-col items-center">
      <AnimatePresence>
        {draggingId && removeArmed ? (
          <motion.div
            key="dock-remove-pill-mobile"
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            className="mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-[11.5px] font-semibold shadow-lg whitespace-nowrap pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Release to remove from dock</span>
          </motion.div>
        ) : editMode && onDoneEditMode ? (
          <motion.button
            key="dock-done-pill-mobile"
            type="button"
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            onClick={onDoneEditMode}
            className="mb-2 px-3 h-7 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-lg border border-black/10 dark:border-white/15 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Done editing dock</span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      <nav
        ref={navRef}
        data-dock-root="true"
        aria-label="Dock navigation"
        onContextMenu={(e) => {
          if (e.defaultPrevented) return;
          if (onDockContextMenu) {
            e.preventDefault();
            onDockContextMenu(e);
          }
        }}
        className={cn(
          "flex items-center justify-center gap-1 max-w-[calc(100vw-1rem)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-3 py-1.5 rounded-[9999px] bg-neutral-100/94 dark:bg-[#171718]/94 border border-black/[0.08] dark:border-white/[0.11] ring-1 ring-inset ring-white/55 dark:ring-white/[0.06] shadow-[0_14px_34px_rgba(0,0,0,0.34)] backdrop-blur-md select-none",
          draggingId && "overflow-visible",
          className
        )}
      >
        {items.map((item, idx) => {
          const isDragging = Boolean(item.id && draggingId === item.id);
          const isSettling = Boolean(item.id && settlingId === item.id);
          const shiftX = item.id ? siblingShifts[item.id] ?? 0 : 0;

          return (
            <React.Fragment key={item.id || `${item.title}-${idx}`}>
              {item.separatorBefore && (
                <span
                  aria-hidden="true"
                  className="w-px h-5 bg-black/12 dark:bg-white/14 shrink-0 mx-0.5"
                />
              )}
              <motion.div
                data-dock-slot-id={item.id}
                data-dock-reorderable={item.reorderable ? "true" : undefined}
                animate={isDragging || isSettling ? undefined : { x: shiftX }}
                transition={
                  isInteracting
                    ? { type: "spring", stiffness: 560, damping: 42, mass: 0.45 }
                    : { duration: 0 }
                }
                style={
                  isDragging || isSettling
                    ? {
                        x: dragX,
                        y: dragY,
                        zIndex: 60,
                      }
                    : undefined
                }
                className="relative flex flex-col items-center shrink-0"
              >
                <button
                  type="button"
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  data-dock-id={item.id}
                  onPointerDown={(e) => beginPointerDown(e, item)}
                  onClick={() => {
                    if (shouldSuppressClick(item.id)) return;
                    item.onClick?.();
                  }}
                  onContextMenu={(e) => {
                    if (item.onContextMenu) {
                      e.preventDefault();
                      e.stopPropagation();
                      item.onContextMenu(e);
                    }
                  }}
                  aria-label={item.title}
                  aria-current={item.active ? "page" : undefined}
                  className={cn(
                    "relative flex size-10 aspect-square items-center justify-center rounded-full transition-[background-color,transform,color,box-shadow] duration-150 cursor-pointer overflow-hidden select-none",
                    item.reorderable && "touch-none",
                    isDragging
                      ? "scale-110 ring-2 ring-neutral-900/75 dark:ring-white/80 shadow-xl cursor-grabbing"
                      : "active:scale-90",
                    removeArmed && isDragging && "ring-rose-500 opacity-75",
                    item.active
                      ? "bg-neutral-300 text-neutral-950 dark:bg-[#35353a] dark:text-white ring-1 ring-black/10 dark:ring-white/15 shadow-sm"
                      : "bg-neutral-200/95 text-neutral-700 dark:bg-[#26262a] dark:text-neutral-200"
                  )}
                >
                  <span
                    className={cn(
                      "flex items-center justify-center pointer-events-none",
                      item.rawIcon
                        ? "w-full h-full"
                        : "size-[16px] [&>svg]:w-full [&>svg]:h-full"
                    )}
                  >
                    {item.icon}
                  </span>
                </button>
                {typeof item.badge === "number" && item.badge > 0 && !editMode && (
                  <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-[9px] font-semibold tabular-nums flex items-center justify-center shadow-sm">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
                {editMode && item.removable && item.onRemove && (
                  <button
                    type="button"
                    data-dock-remove="true"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      item.onRemove?.();
                    }}
                    aria-label={`Remove ${item.title} from dock`}
                    className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:bg-rose-600 hover:text-white flex items-center justify-center shadow-md cursor-pointer z-20 transition-colors"
                  >
                    <X className="w-2.5 h-2.5" strokeWidth={3} />
                  </button>
                )}
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 size-1 rounded-full transition-opacity duration-150",
                    item.active
                      ? "bg-neutral-800 dark:bg-neutral-200 opacity-100"
                      : "opacity-0"
                  )}
                />
              </motion.div>
            </React.Fragment>
          );
        })}

      </nav>
    </div>
  );
};

const FloatingDockDesktop = ({
  items,
  className,
  editMode,
  onEnterEditMode,
  onDoneEditMode,
  onReorder,
  onDragActiveChange,
  onDockContextMenu,
}: {
  items: FloatingDockItem[];
  className?: string;
  editMode?: boolean;
  onEnterEditMode?: () => void;
  onDoneEditMode?: () => void;
  onReorder?: (draggedId: string, targetId: string) => void;
  onDragActiveChange?: (active: boolean) => void;
  onDockContextMenu?: (e: React.MouseEvent) => void;
}) => {
  const navRef = useRef<HTMLElement | null>(null);
  const mouseX = useMotionValue(Infinity);
  const {
    draggingId,
    settlingId,
    siblingShifts,
    dragX,
    dragY,
    removeArmed,
    beginPointerDown,
    shouldSuppressClick,
  } = useDockDragReorder({
    containerRef: navRef,
    editMode,
    onEnterEditMode,
    onReorder,
    onDragActiveChange,
    mouseX,
  });

  return (
    <div className="relative hidden md:flex flex-col items-center">
      <AnimatePresence>
        {draggingId && removeArmed ? (
          <motion.div
            key="dock-remove-pill-desktop"
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            className="mb-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold shadow-xl whitespace-nowrap pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Release to remove from dock</span>
          </motion.div>
        ) : editMode && onDoneEditMode ? (
          <motion.button
            key="dock-done-pill-desktop"
            type="button"
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            onClick={onDoneEditMode}
            className="mb-2.5 px-3 h-7 rounded-full bg-neutral-900 dark:bg-white hover:opacity-90 text-white dark:text-neutral-950 text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-lg border border-black/10 dark:border-white/15 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Done editing dock</span>
          </motion.button>
        ) : null}
      </AnimatePresence>

      <motion.nav
        ref={navRef}
        data-dock-root="true"
        aria-label="Dock"
        onMouseMove={(e) => {
          if (!draggingId && !settlingId && !editMode) {
            mouseX.set(e.clientX);
          }
        }}
        onMouseLeave={() => mouseX.set(Infinity)}
        onContextMenu={(e) => {
          if (e.defaultPrevented) return;
          if (onDockContextMenu) {
            e.preventDefault();
            onDockContextMenu(e);
          }
        }}
        className={cn(
          "mx-auto flex items-center gap-1 rounded-[9999px] bg-neutral-100/94 dark:bg-[#171718]/94 border border-black/[0.08] dark:border-white/[0.11] ring-1 ring-inset ring-white/60 dark:ring-white/[0.06] px-3 py-1.5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.42)] backdrop-blur-md select-none",
          draggingId && "cursor-grabbing",
          className
        )}
      >
        {items.map((item, idx) => (
          <React.Fragment key={item.id || `${item.title}-${idx}`}>
            {item.separatorBefore && (
              <span
                aria-hidden="true"
                className="mx-0.5 mb-1 h-5 w-px bg-black/12 dark:bg-white/14 shrink-0"
              />
            )}
            <IconSlot
              mouseX={mouseX}
              item={item}
              editMode={Boolean(editMode)}
              isDragging={Boolean(item.id && draggingId === item.id)}
              isSettling={Boolean(item.id && settlingId === item.id)}
              anyDragging={Boolean(draggingId)}
              shiftX={item.id ? siblingShifts[item.id] ?? 0 : 0}
              dragX={dragX}
              dragY={dragY}
              removeArmed={Boolean(item.id && draggingId === item.id && removeArmed)}
              onPointerDown={(e) => beginPointerDown(e, item)}
              shouldSuppressClick={shouldSuppressClick}
            />
          </React.Fragment>
        ))}

      </motion.nav>
    </div>
  );
};

/**
 * Fixed-width slot (36px) ensures slot centers never shift when hovering.
 * Supports smooth glitch-free hold-to-edit, 1:1 GPU drag reorder, and drag-up-to-remove.
 */
function IconSlot({
  mouseX,
  item,
  editMode,
  isDragging,
  isSettling,
  anyDragging,
  shiftX,
  dragX,
  dragY,
  removeArmed,
  onPointerDown,
  shouldSuppressClick,
}: {
  mouseX: MotionValue<number>;
  item: FloatingDockItem;
  editMode: boolean;
  isDragging: boolean;
  isSettling: boolean;
  anyDragging: boolean;
  shiftX: number;
  dragX: MotionValue<number>;
  dragY: MotionValue<number>;
  removeArmed: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  shouldSuppressClick: (id?: string) => boolean;
}) {
  const { id, title, icon, href, onClick, onContextMenu, onRemove, active, badge, reorderable, removable, rawIcon } = item;
  const slotRef = useRef<HTMLDivElement>(null);

  const distanceCalc = useTransform(mouseX, (val) => {
    if (!Number.isFinite(val)) return 1000;
    const bounds = slotRef.current?.getBoundingClientRect();
    if (!bounds) return 1000;
    return val - (bounds.x + bounds.width / 2);
  });

  const distance = 95;
  const rawScale = useTransform(distanceCalc, [-distance, 0, distance], [1, 1.22, 1]);
  const rawY = useTransform(distanceCalc, [-distance, 0, distance], [0, -5, 0]);

  const scale = useSpring(rawScale, { mass: 0.08, stiffness: 190, damping: 15 });
  const y = useSpring(rawY, { mass: 0.08, stiffness: 190, damping: 15 });

  const [hovered, setHovered] = useState(false);

  const disableMagnification = anyDragging || isSettling || editMode;

  const visual = (
    <motion.div
      style={
        isDragging
          ? {
              scale: removeArmed ? 0.92 : 1.12,
              y: -4,
              transformOrigin: "bottom center",
            }
          : disableMagnification
            ? {
                scale: 1,
                y: 0,
                transformOrigin: "bottom center",
              }
            : { scale, y, transformOrigin: "bottom center" }
      }
      whileTap={disableMagnification ? undefined : { scale: 0.92 }}
      className={cn(
        "relative flex size-[34px] aspect-square items-center justify-center rounded-full transition-colors duration-150 select-none will-change-transform overflow-hidden",
        isDragging
          ? "cursor-grabbing ring-2 ring-neutral-900/75 dark:ring-white/80 shadow-2xl"
          : "cursor-pointer",
        removeArmed && "ring-rose-500 opacity-75",
        active
          ? "bg-neutral-300 text-neutral-950 dark:bg-[#35353a] dark:text-white ring-1 ring-black/10 dark:ring-white/15 shadow-sm"
          : "bg-neutral-200/95 text-neutral-700 hover:bg-neutral-300/85 dark:bg-[#26262a] dark:text-neutral-200 dark:hover:bg-[#313136]"
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center pointer-events-none",
          rawIcon ? "w-full h-full" : "size-[16px] [&>svg]:w-full [&>svg]:h-full"
        )}
      >
        {icon}
      </span>
    </motion.div>
  );

  const isElevated = isDragging || isSettling;

  return (
    <motion.div
      ref={slotRef}
      data-dock-slot-id={id}
      data-dock-reorderable={reorderable ? "true" : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      animate={isElevated ? undefined : { x: shiftX }}
      transition={
        anyDragging
          ? { type: "spring", stiffness: 560, damping: 42, mass: 0.45 }
          : { duration: 0 }
      }
      style={
        isElevated
          ? {
              x: dragX,
              y: dragY,
              zIndex: 60,
            }
          : undefined
      }
      className="relative flex w-[36px] flex-col items-center shrink-0"
    >
      <AnimatePresence>
        {hovered && !anyDragging && !isSettling && !editMode && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 z-50 w-fit rounded-lg border border-black/10 dark:border-white/12 bg-neutral-100/95 dark:bg-[#232327]/95 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-neutral-900 dark:text-neutral-100 shadow-lg"
          >
            {title}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative">
        {href && !onClick ? (
          <a
            href={href}
            draggable={false}
            aria-label={title}
            onContextMenu={(e) => {
              if (onContextMenu) {
                e.preventDefault();
                e.stopPropagation();
                onContextMenu(e);
              }
            }}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 rounded-full block"
          >
            {visual}
          </a>
        ) : (
          <button
            type="button"
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            data-dock-id={id}
            onPointerDown={onPointerDown}
            onClick={() => {
              if (shouldSuppressClick(id)) return;
              onClick?.();
            }}
            onContextMenu={(e) => {
              if (onContextMenu) {
                e.preventDefault();
                e.stopPropagation();
                onContextMenu(e);
              }
            }}
            aria-label={title}
            aria-current={active ? "page" : undefined}
            className={cn(
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 rounded-full block",
              reorderable && "touch-none select-none"
            )}
          >
            {visual}
          </button>
        )}

        {typeof badge === "number" && badge > 0 && !editMode && (
          <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-[9px] font-semibold tabular-nums flex items-center justify-center shadow-sm z-10">
            {badge > 99 ? "99+" : badge}
          </span>
        )}

        {editMode && removable && onRemove && (
          <button
            type="button"
            data-dock-remove="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label={`Remove ${title} from dock`}
            title={`Remove ${title}`}
            className="absolute -top-1 -left-1 w-[16px] h-[16px] rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:bg-rose-600 hover:text-white flex items-center justify-center shadow-md cursor-pointer z-20 transition-colors"
          >
            <X className="w-2.5 h-2.5" strokeWidth={3} />
          </button>
        )}
      </div>

      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-1 rounded-full transition-opacity duration-150",
          active
            ? "bg-neutral-800 dark:bg-neutral-200 opacity-100"
            : "opacity-0"
        )}
      />
    </motion.div>
  );
}
