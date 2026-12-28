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
  onDoneEditMode,
  onReorder,
  onDragActiveChange,
  onDockContextMenu,
}: FloatingDockProps) => {
  const [shiftPressed, setShiftPressed] = useState(false);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        setShiftPressed(true);
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        setShiftPressed(false);
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);
  const [shiftPressed, setShiftPressed] = useState(false);
  return (
    <>
      <FloatingDockDesktop
        items={items}
        className={desktopClassName}
        editMode={editMode}
        onDoneEditMode={onDoneEditMode}
        onReorder={onReorder}
        onDragActiveChange={onDragActiveChange}
        onDockContextMenu={onDockContextMenu}
      />
      <FloatingDockMobile
        items={items}
        className={mobileClassName}
        editMode={editMode}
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

function useDockDragReorder({
  containerRef,
  onReorder,
  onDragActiveChange,
  mouseX,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  onReorder?: (draggedId: string, targetId: string) => void;
  onDragActiveChange?: (active: boolean) => void;
  mouseX?: MotionValue<number>;
}) {
  const [shiftPressed, setShiftPressed] = useState(false);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        setShiftPressed(true);
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        setShiftPressed(false);
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [siblingShifts, setSiblingShifts] = useState<Record<string, number>>({});
  const [removeArmed, setRemoveArmed] = useState(false);

  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);

  const sessionRef = useRef<DockDragSession | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClickIdRef = useRef<string | null>(null);
  const pendingSettleRef = useRef<{ id: string; fromX: number; fromY: number } | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const latestReorderRef = useRef(onReorder);
  const latestDragActiveRef = useRef(onDragActiveChange);
  latestReorderRef.current = onReorder;
  latestDragActiveRef.current = onDragActiveChange;

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearHoldTimer();
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  // Apply drop-settle offset synchronously after React commits the DOM reorder, before paint
  useLayoutEffect(() => {
    const pending = pendingSettleRef.current;
    if (!pending) return;
    pendingSettleRef.current = null;

    dragX.set(pending.fromX);
    dragY.set(pending.fromY);

    const ctrlX = animate(dragX, 0, {
      type: "spring",
      stiffness: 520,
      damping: 36,
      mass: 0.6,
    });
    const ctrlY = animate(dragY, 0, {
      type: "spring",
      stiffness: 520,
      damping: 36,
      mass: 0.6,
    });

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      ctrlX.stop();
      ctrlY.stop();
      dragX.set(0);
      dragY.set(0);
      setSettlingId(null);
      settleTimerRef.current = null;
    }, 240);
  }, [settlingId, dragX, dragY]);

  const beginPointerDown = useCallback(
    (e: React.PointerEvent, item: FloatingDockItem) => {
      if (!item.id) return;
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest("[data-dock-remove='true']")) return;
      
      // Allow dragging if Shift is pressed or item is reorderable
      const canDrag = shiftPressed || item.reorderable;

      e.preventDefault();
      clearHoldTimer();
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
        setSettlingId(null);
      }

      const session: DockDragSession = {
        id: item.id,
        startX: e.clientX,
        startY: e.clientY,
        grabOffset: 0,
        removable: Boolean(shiftPressed && item.removable && item.onRemove),
        onRemove: item.onRemove,
        active: false,
        slots: [],
        originIdx: -1,
        targetIdx: -1,
      };
      sessionRef.current = session;

      const snapshotSlots = (): SlotSnapshot[] => {
        const root = containerRef.current;
        if (!root) return [];
        return Array.from(root.querySelectorAll<HTMLElement>(shiftPressed ? '[data-dock-slot-id]' : '[data-dock-reorderable="true"]'))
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
        const minCenter = slots[0].center - 28;
        const maxCenter = slots[slots.length - 1].center + 28;
        return Math.max(minCenter, Math.min(maxCenter, desiredCenter));
      };

      const activateDrag = (curX: number, curY: number) => {
        const s = sessionRef.current;
        if (!s || s.id !== session.id || s.active) return;

        const slots = snapshotSlots();
        const originIdx = slots.findIndex((sl) => sl.id === s.id);
        if (originIdx === -1) return;

        s.active = true;
        s.slots = slots;
        s.originIdx = originIdx;
        s.targetIdx = originIdx;
        s.grabOffset = s.startX - slots[originIdx].center;

        suppressClickIdRef.current = s.id;
        mouseX?.set(Infinity);

        const desiredCenter = clampDesiredCenter(curX - s.grabOffset, slots);
        dragX.set(desiredCenter - slots[originIdx].center);
        dragY.set(Math.max(-92, Math.min(14, curY - s.startY)));

        setSiblingShifts({});
        setDraggingId(s.id);
        setRemoveArmed(s.removable && curY - s.startY < -68);
        latestDragActiveRef.current?.(true);
      };

      holdTimerRef.current = window.setTimeout(() => {
        activateDrag(session.startX, session.startY);
      }, 140);

      const onWindowMove = (ev: PointerEvent) => {
        const s = sessionRef.current;
        if (!s || s.id !== session.id) return;
        const dx = ev.clientX - s.startX;
        const dy = ev.clientY - s.startY;

        if (!s.active) {
          if (Math.abs(dx) > 5 || Math.abs(dy) > 8) {
            clearHoldTimer();
            activateDrag(ev.clientX, ev.clientY);
          } else {
            return;
          }
        }

        const armed = s.removable && dy < -68;
        const desiredCenter = clampDesiredCenter(ev.clientX - s.grabOffset, s.slots);

        // Dragged icon NEVER leaves its DOM slot mid-drag, so dragX stays strictly anchored to originCenter (zero 1-frame glitches)
        dragX.set(desiredCenter - s.slots[s.originIdx].center);
        dragY.set(Math.max(-92, Math.min(14, dy)));

        let nextIdx = s.targetIdx;
        if (!armed && s.slots.length > 1) {
          while (
            nextIdx > 0 &&
            desiredCenter < (s.slots[nextIdx - 1].center + s.slots[nextIdx].center) / 2 - 4
          ) {
            nextIdx--;
          }
          while (
            nextIdx < s.slots.length - 1 &&
            desiredCenter > (s.slots[nextIdx].center + s.slots[nextIdx + 1].center) / 2 + 4
          ) {
            nextIdx++;
          }
        }

        const effectiveTargetIdx = armed ? s.originIdx : nextIdx;
        const prevEffectiveTargetIdx = removeArmedRef ? s.originIdx : s.targetIdx;

        if (nextIdx !== s.targetIdx || armed !== removeArmedRef) {
          s.targetIdx = nextIdx;
          removeArmedRef = armed;
          setRemoveArmed(armed);
          setSiblingShifts(computeSiblingShifts(s.slots, s.originIdx, effectiveTargetIdx));
        } else if (effectiveTargetIdx !== prevEffectiveTargetIdx) {
          setSiblingShifts(computeSiblingShifts(s.slots, s.originIdx, effectiveTargetIdx));
        }
      };

      let removeArmedRef = false;

      const finishPointer = (ev?: PointerEvent) => {
        clearHoldTimer();
        window.removeEventListener("pointermove", onWindowMove);
        window.removeEventListener("pointerup", finishPointer);
        window.removeEventListener("pointercancel", finishPointer);
        window.removeEventListener("blur", onBlur);

        const s = sessionRef.current;
        sessionRef.current = null;
        if (s?.active) {
          const dy = ev ? ev.clientY - s.startY : 0;
          const armed = s.removable && dy < -68;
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
          window.setTimeout(() => {
            if (suppressClickIdRef.current === s.id) {
              suppressClickIdRef.current = null;
            }
          }, 90);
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
    [containerRef, dragX, dragY, mouseX]
  );

  const shouldSuppressClick = useCallback((id?: string) => {
    return Boolean(id && suppressClickIdRef.current === id);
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
  onDoneEditMode,
  onReorder,
  onDragActiveChange,
  onDockContextMenu,
}: {
  items: FloatingDockItem[];
  className?: string;
  editMode?: boolean;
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
  } = useDockDragReorder({ containerRef: navRef, onReorder, onDragActiveChange });

  const isInteracting = Boolean(draggingId);

  return (
    <div className="relative flex md:hidden flex-col items-center">
      <AnimatePresence>
        {draggingId && removeArmed && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            className="mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-[11.5px] font-semibold shadow-lg whitespace-nowrap pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Release to remove from dock</span>
          </motion.div>
        )}
      </AnimatePresence>

      <nav
        ref={navRef}
        aria-label="Dock navigation"
        onContextMenu={(e) => {
          if (e.defaultPrevented) return;
          if (onDockContextMenu) {
            e.preventDefault();
            onDockContextMenu(e);
          }
        }}
        className={cn(
          "flex items-center justify-center gap-1.5 max-w-[calc(100vw-1rem)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-2.5 pt-2 pb-2.5 rounded-2xl bg-neutral-100/92 dark:bg-[#171718]/92 border border-black/[0.08] dark:border-white/[0.09] shadow-[0_14px_34px_rgba(0,0,0,0.38)] backdrop-blur-md select-none",
          draggingId && "overflow-visible",
          className,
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
                  className="w-px h-6 bg-black/12 dark:bg-white/14 shrink-0 mx-1"
                />
              )}
              <motion.div
                data-dock-slot-id={item.id}
                data-dock-reorderable={item.reorderable ? "true" : undefined}
                animate={isDragging || isSettling ? undefined : { x: shiftX }}
                transition={
                  isInteracting
                    ? { type: "spring", stiffness: 520, damping: 36, mass: 0.5 }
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
                    "relative flex size-10 items-center justify-center rounded-full transition-[background-color,transform,color,box-shadow] duration-150 cursor-pointer overflow-hidden select-none",
                    item.reorderable && "touch-none",
                    isDragging ? "scale-115 ring-2 ring-[var(--brand-blue)] shadow-xl cursor-grabbing" : "active:scale-90",
                    removeArmed && isDragging && "ring-rose-500 opacity-75",
                    item.active
                      ? "bg-neutral-300 dark:bg-[#343439] text-neutral-950 dark:text-white"
                      : "bg-neutral-200 dark:bg-[#26262a] text-neutral-700 dark:text-neutral-200",
                  )}
                >
                  <span
                    className={cn(
                      "flex items-center justify-center pointer-events-none",
                      item.rawIcon
                        ? "w-full h-full"
                        : "size-[18px] [&>svg]:w-full [&>svg]:h-full",
                    )}
                  >
                    {item.icon}
                  </span>
                </button>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--brand-blue)] text-white text-[9px] font-semibold tabular-nums flex items-center justify-center shadow-sm">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
                {editMode && item.removable && item.onRemove && (
                  <button
                    type="button"
                    data-dock-remove="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.onRemove?.();
                    }}
                    aria-label={`Remove ${item.title} from dock`}
                    className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center shadow-md cursor-pointer z-20"
                  >
                    <X className="w-2.5 h-2.5" strokeWidth={3} />
                  </button>
                )}
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 size-1 rounded-full transition-opacity duration-150",
                    item.active
                      ? "bg-neutral-800 dark:bg-neutral-200 opacity-100"
                      : "opacity-0",
                  )}
                />
              </motion.div>
            </React.Fragment>
          );
        })}

        {editMode && onDoneEditMode && (
          <button
            type="button"
            onClick={onDoneEditMode}
            className="ml-1 px-2.5 h-8 rounded-xl bg-[var(--brand-blue)] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Check className="w-3 h-3" />
            <span>Done</span>
          </button>
        )}
      </nav>
    </div>
  );
};

const FloatingDockDesktop = ({
  items,
  className,
  editMode,
  onDoneEditMode,
  onReorder,
  onDragActiveChange,
  onDockContextMenu,
}: {
  items: FloatingDockItem[];
  className?: string;
  editMode?: boolean;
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
  } = useDockDragReorder({ containerRef: navRef, onReorder, onDragActiveChange, mouseX });

  return (
    <div className="relative hidden md:flex flex-col items-center">
      <AnimatePresence>
        {draggingId && removeArmed && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            className="mb-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-semibold shadow-xl whitespace-nowrap pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Release to remove from dock</span>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.nav
        ref={navRef}
        aria-label="Dock"
        onMouseMove={(e) => {
          if (!draggingId) mouseX.set(e.clientX);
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
          "mx-auto flex items-center gap-2 rounded-2xl bg-neutral-100/92 dark:bg-[#171718]/92 border border-black/[0.08] dark:border-white/[0.09] px-3 pt-2.5 pb-1.5 shadow-[0_18px_46px_-10px_rgba(0,0,0,0.48)] backdrop-blur-md select-none",
          draggingId && "cursor-grabbing",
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

        {editMode && onDoneEditMode && (
          <button
            type="button"
            onClick={onDoneEditMode}
            className="ml-1 mb-1 px-3 h-8 rounded-xl bg-[var(--brand-blue)] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        )}
      </motion.nav>
    </div>
  );
};

/**
 * Fixed-width slot prevents horizontal sibling jitter and hitbox wobble.
 * Supports smooth glitch-free drag-to-reorder: the dragged icon tracks the pointer 1:1 from its
 * stable DOM anchor while neighbors slide aside with deterministic subpixel springs, committing on drop.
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

  const distance = 140;
  const rawScale = useTransform(distanceCalc, [-distance, 0, distance], [1, 1.34, 1]);
  const rawY = useTransform(distanceCalc, [-distance, 0, distance], [0, -8, 0]);

  // Exact Magic UI Dock spring parameters
  const scale = useSpring(rawScale, { mass: 0.1, stiffness: 150, damping: 12 });
  const y = useSpring(rawY, { mass: 0.1, stiffness: 150, damping: 12 });

  const [hovered, setHovered] = useState(false);

  const visual = (
    <motion.div
      style={
        isDragging
          ? {
              scale: removeArmed ? 0.94 : 1.18,
              y: -8,
              transformOrigin: "bottom center",
            }
          : { scale, y, transformOrigin: "bottom center" }
      }
      whileTap={anyDragging || isSettling ? undefined : { scale: 0.92 }}
      className={cn(
        "relative flex size-[42px] items-center justify-center rounded-full transition-colors duration-150 select-none will-change-transform overflow-hidden",
        isDragging ? "cursor-grabbing ring-2 ring-[var(--brand-blue)] shadow-2xl" : "cursor-pointer",
        removeArmed && "ring-rose-500 opacity-75",
        active
          ? "bg-neutral-300 text-neutral-950 dark:bg-[#35353a] dark:text-white ring-1 ring-black/10 dark:ring-white/15"
          : "bg-neutral-200 text-neutral-700 hover:bg-neutral-300/85 dark:bg-[#26262a] dark:text-neutral-200 dark:hover:bg-[#313136]",
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center pointer-events-none",
          rawIcon ? "w-full h-full" : "size-[19px] [&>svg]:w-full [&>svg]:h-full",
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
          ? { type: "spring", stiffness: 520, damping: 36, mass: 0.5 }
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
      className="relative flex w-[44px] flex-col items-center shrink-0"
    >
      <AnimatePresence>
        {hovered && !anyDragging && !isSettling && !editMode && (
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
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] rounded-full block"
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
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)] rounded-full block",
              reorderable && "touch-none select-none",
            )}
          >
            {visual}
          </button>
        )}

        {typeof badge === "number" && badge > 0 && !editMode && (
          <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand-blue)] text-white text-[9.5px] font-semibold tabular-nums flex items-center justify-center shadow-sm z-10">
            {badge > 99 ? "99+" : badge}
          </span>
        )}

        {editMode && removable && onRemove && (
          <button
            type="button"
            data-dock-remove="true"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            aria-label={`Remove ${title} from dock`}
            title={`Remove ${title}`}
            className="absolute -top-1 -left-1 w-[18px] h-[18px] rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:bg-rose-600 hover:text-white flex items-center justify-center shadow-md cursor-pointer z-20 transition-colors"
          >
            <X className="w-2.5 h-2.5" strokeWidth={3} />
          </button>
        )}
      </div>

      <span
        aria-hidden="true"
        className={cn(
          "mt-1 size-1 rounded-full transition-opacity duration-150",
          active
            ? "bg-neutral-800 dark:bg-neutral-200 opacity-100"
            : "opacity-0",
        )}
      />
    </motion.div>
  );
}
