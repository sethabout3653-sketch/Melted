import React, { createContext, useContext, useMemo } from 'react';
import type { Transition } from 'motion/react';

interface AnimateUIContextValue {
  tempo: number;
}

const AnimateUIContext = createContext<AnimateUIContextValue>({ tempo: 1 });

export interface AnimateUIProviderProps {
  /** Scales all primitive transitions (e.g. 1 = normal, 0.5 = 2x slower, 2 = 2x faster). */
  tempo?: number;
  children: React.ReactNode;
}

export const AnimateUIProvider: React.FC<AnimateUIProviderProps> = ({
  tempo = 1,
  children,
}) => {
  const safeTempo = Number.isFinite(tempo) && tempo > 0 ? tempo : 1;
  const value = useMemo(() => ({ tempo: safeTempo }), [safeTempo]);
  return (
    <AnimateUIContext.Provider value={value}>{children}</AnimateUIContext.Provider>
  );
};

export function useAnimateUITempo(): number {
  return useContext(AnimateUIContext).tempo;
}

export function scaleTransition(
  transition: Transition | undefined,
  tempo: number
): Transition | undefined {
  if (!transition || tempo === 1) return transition;
  const factor = 1 / tempo;
  const next: Record<string, any> = { ...transition };
  if (typeof next.duration === 'number') {
    next.duration = next.duration * factor;
  }
  if (typeof next.delay === 'number') {
    next.delay = next.delay * factor;
  }
  if (next.type === 'spring' && typeof next.stiffness === 'number') {
    next.stiffness = next.stiffness * tempo * tempo;
    if (typeof next.damping === 'number') {
      next.damping = next.damping * tempo;
    }
  }
  return next as Transition;
}

export function getFullscreenPortalHost(): Element | null {
  if (typeof document === 'undefined') return null;
  const fsEl =
    document.fullscreenElement ||
    (document as any).webkitFullscreenElement ||
    (document as any).mozFullScreenElement ||
    (document as any).msFullscreenElement;
  return fsEl || document.body;
}
