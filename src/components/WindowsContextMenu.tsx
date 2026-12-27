import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';

export interface WindowsContextMenuItem {
  id: string;
  label?: string;
  icon?: LucideIcon;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  onSelect?: () => void;
}

export interface WindowsContextMenuState {
  x: number;
  y: number;
  title?: string;
  items: WindowsContextMenuItem[];
}

interface WindowsContextMenuProps {
  menu: WindowsContextMenuState | null;
  onClose: () => void;
}

const MENU_ESTIMATED_WIDTH = 224;
const CONTEXT_MENU_OPEN_EVENT = 'frosthub:contextmenu-open';

function getFullscreenHost(): Element | null {
  if (typeof document === 'undefined') return null;
  const fsEl =
    document.fullscreenElement ||
    (document as any).webkitFullscreenElement ||
    (document as any).mozFullScreenElement ||
    (document as any).msFullscreenElement;
  return fsEl || document.body;
}

function clampMenuCoords(x: number, y: number, w: number, h: number) {
  if (typeof window === 'undefined') return { left: x, top: y };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    left: Math.max(8, Math.min(vw - w - 8, x)),
    top: Math.max(32, Math.min(vh - h - 8, y)),
  };
}

/**
 * Simple, clean Windows-style right-click context menu.
 * Portals above OS windows, clamps cleanly inside the viewport on frame 1,
 * and enforces single-instance behavior across all panels.
 */
export const WindowsContextMenu: React.FC<WindowsContextMenuProps> = ({ menu, onClose }) => {
  const instanceId = useId();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [portalTarget, setPortalTarget] = useState<Element | null>(() => getFullscreenHost());
  const [measured, setMeasured] = useState<{
    menu: WindowsContextMenuState;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncHost = () => setPortalTarget(getFullscreenHost());
    syncHost();
    document.addEventListener('fullscreenchange', syncHost);
    document.addEventListener('webkitfullscreenchange', syncHost);
    document.addEventListener('mozfullscreenchange', syncHost);
    return () => {
      document.removeEventListener('fullscreenchange', syncHost);
      document.removeEventListener('webkitfullscreenchange', syncHost);
      document.removeEventListener('mozfullscreenchange', syncHost);
    };
  }, []);

  useLayoutEffect(() => {
    if (!menu) {
      setMeasured(null);
      return;
    }
    const rect = menuRef.current?.getBoundingClientRect();
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const estH = Math.min(vh - 44, Math.max(48, menu.items.length * 34 + 16));
    const w = rect?.width || MENU_ESTIMATED_WIDTH;
    const h = rect?.height || estH;
    const next = clampMenuCoords(menu.x, menu.y, w, h);
    setMeasured({ menu, left: next.left, top: next.top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;

    window.dispatchEvent(new CustomEvent(CONTEXT_MENU_OPEN_EVENT, { detail: { instanceId } }));

    const handleOtherOpen = (e: Event) => {
      const custom = e as CustomEvent<{ instanceId?: string }>;
      if (custom.detail?.instanceId && custom.detail.instanceId !== instanceId) {
        onClose();
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleBlur = () => onClose();

    window.addEventListener(CONTEXT_MENU_OPEN_EVENT, handleOtherOpen);
    window.addEventListener('pointerdown', handlePointerDown, { capture: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener(CONTEXT_MENU_OPEN_EVENT, handleOtherOpen);
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleBlur);
    };
  }, [menu, onClose, instanceId]);

  if (!portalTarget) return null;

  const fallbackCoords = menu
    ? clampMenuCoords(
        menu.x,
        menu.y,
        MENU_ESTIMATED_WIDTH,
        Math.min(
          typeof window !== 'undefined' ? window.innerHeight - 44 : 360,
          Math.max(48, menu.items.length * 34 + 16)
        )
      )
    : { left: 0, top: 0 };

  const activeCoords = measured && measured.menu === menu ? measured : fallbackCoords;

  return createPortal(
    <AnimatePresence>
      {menu && (
        <motion.div
          ref={menuRef}
          role="menu"
          aria-label={menu.title || 'Context menu'}
          initial={{ opacity: 0, scale: 0.96, y: -3 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: -2 }}
          transition={{ duration: 0.11, ease: [0.22, 1, 0.36, 1] }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            left: activeCoords.left,
            top: activeCoords.top,
          }}
          className="fixed z-[2147483642] w-56 max-h-[calc(100dvh-44px)] overflow-y-auto p-1.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/95 dark:bg-[#1c1f27]/95 backdrop-blur-xl shadow-[0_18px_48px_-12px_rgba(0,0,0,0.45)] select-none"
        >
          {menu.items.map((item, idx) => {
            if (item.separator) {
              return (
                <div
                  key={item.id || `sep-${idx}`}
                  role="separator"
                  className="my-1 h-px bg-black/[0.08] dark:bg-white/[0.09] mx-1.5"
                />
              );
            }
            const Icon = item.icon;
            return (
              <motion.button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                initial={{ opacity: 0, y: -2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.1,
                  delay: Math.min(idx, 6) * 0.012,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  onClose();
                  item.onSelect?.();
                }}
                className={`group/menu-item w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer text-left disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap ${
                  item.danger
                    ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/12'
                    : 'text-zinc-800 dark:text-zinc-100 hover:bg-[var(--brand-blue)] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {Icon ? (
                    <Icon className="w-3.5 h-3.5 shrink-0 opacity-80 transition-transform duration-150 group-hover/menu-item:scale-110" />
                  ) : (
                    <span className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.shortcut && (
                  <span className="text-[10.5px] opacity-55 shrink-0 tabular-nums">
                    {item.shortcut}
                  </span>
                )}
              </motion.button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
};
