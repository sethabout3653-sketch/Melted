import { Variants, Transition } from 'motion/react';

// Signature Frosted easing: crisp launch with a silky, decelerating glide
export const glacialEase = [0.19, 1, 0.22, 1] as const;

// Clean dissolve exit curve
export const frostExitEase = [0.4, 0, 0.7, 1] as const;

// Gentle velvety ease for cinematic media fades
export const cinemaEase = [0.22, 1, 0.36, 1] as const;

// Unified alias
export const smoothEase = glacialEase;

// Lively yet zero-overshoot spring for sliding nav pills, bottom bar indicators, and active chips
export const snappySpring: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
  mass: 0.68,
};

// Tactile pop spring for hearts, toggles, badges, and icon morphs
export const popSpring: Transition = {
  type: 'spring',
  stiffness: 540,
  damping: 26,
  mass: 0.56,
};

// Weighted float spring for sheets, modals, and floating panels
export const gentleSpring: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 34,
  mass: 0.78,
};

// Soft drift spring for hero and large media cards
export const driftSpring: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 30,
  mass: 0.9,
};

export const hoverTransition: Transition = {
  type: 'tween',
  duration: 0.2,
  ease: glacialEase,
};

export const cardHover = {
  scale: 1.016,
  y: -3,
  transition: hoverTransition,
};

export const entryVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 12,
    scale: 0.975,
  },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.28,
      ease: glacialEase,
      delay: Math.min(i * 0.024, 0.14),
    },
  }),
};

export const slideInVariants: Variants = {
  hidden: { x: -12, opacity: 0 },
  visible: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.24, ease: glacialEase },
  },
};

export const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.03,
      delayChildren: 0.01,
    },
  },
};

// Staggered list / grid row reveal
export const frostStaggerItem: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.24, ease: glacialEase },
  },
};

// Shared modal backdrop & panel transitions (compositor-only)
export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.18, ease: glacialEase } },
  exit: { opacity: 0, transition: { duration: 0.13, ease: frostExitEase } },
};

export const modalPanelVariants: Variants = {
  hidden: { opacity: 0, scale: 0.955, y: 14 },
  visible: { opacity: 1, scale: 1, y: 0, transition: gentleSpring },
  exit: { opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.13, ease: frostExitEase } },
};

// Shared popover / dropdown motion (origin-aware crisp glass drop)
export const popoverVariants: Variants = {
  hidden: { opacity: 0, y: -6, scale: 0.96 },
  visible: { opacity: 1, y: 0, scale: 1, transition: snappySpring },
  exit: { opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.11, ease: frostExitEase } },
};

// Mobile bottom sheet motion
export const frostSheetVariants: Variants = {
  hidden: { y: '100%', opacity: 0.9 },
  visible: { y: 0, opacity: 1, transition: gentleSpring },
  exit: { y: '100%', opacity: 0.9, transition: { duration: 0.18, ease: frostExitEase } },
};

// Shared floating toast motion (center-bottom safe)
export const toastVariants: Variants = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: { opacity: 1, y: 0, scale: 1, transition: snappySpring },
  exit: { opacity: 0, y: 10, scale: 0.96, transition: { duration: 0.12, ease: frostExitEase } },
};

// Gentle crossfade/slide for switching tabs inside modals or settings
export const frostSectionSwap: Variants = {
  initial: { opacity: 0, x: 8, scale: 0.994 },
  animate: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: { duration: 0.2, ease: glacialEase },
  },
  exit: {
    opacity: 0,
    x: -8,
    scale: 0.994,
    transition: { duration: 0.12, ease: frostExitEase },
  },
};

// Smooth accordion reveal for inline guides, forms, and error feedback
export const frostInlineReveal: Variants = {
  hidden: { opacity: 0, y: -5, scale: 0.988 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.2, ease: glacialEase },
  },
  exit: {
    opacity: 0,
    y: -3,
    scale: 0.988,
    transition: { duration: 0.12, ease: frostExitEase },
  },
};

// Icon morph swap (e.g., Sun <-> Moon, Menu <-> X, Play <-> Pause)
export const frostIconSwap: Variants = {
  initial: { opacity: 0, scale: 0.72, rotate: -24 },
  animate: { opacity: 1, scale: 1, rotate: 0, transition: popSpring },
  exit: { opacity: 0, scale: 0.72, rotate: 24, transition: { duration: 0.11, ease: frostExitEase } },
};

// Directional slide variants for Hero Spotlight carousel
export const heroSlideImageVariants: Variants = {
  enter: (direction: number = 1) => ({
    opacity: 0,
    x: direction > 0 ? 28 : -28,
    scale: 1.035,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: { duration: 0.42, ease: cinemaEase },
  },
  exit: (direction: number = 1) => ({
    opacity: 0,
    x: direction > 0 ? -20 : 20,
    scale: 1.01,
    transition: { duration: 0.24, ease: frostExitEase },
  }),
};

export const heroSlideTextVariants: Variants = {
  enter: (direction: number = 1) => ({
    opacity: 0,
    y: 10,
    x: direction > 0 ? 12 : -12,
  }),
  center: {
    opacity: 1,
    y: 0,
    x: 0,
    transition: { duration: 0.3, ease: glacialEase, delay: 0.04 },
  },
  exit: (direction: number = 1) => ({
    opacity: 0,
    y: -8,
    x: direction > 0 ? -8 : 8,
    transition: { duration: 0.14, ease: frostExitEase },
  }),
};

export const TAB_ORDER = [
  'games',
  'movies',
  'music',
  'files',
  'notepad',
  'tv',
  'chat',
  'assistant',
  'mod',
  'ranks',
] as const;

export function getTabDirection(fromTab: string, toTab: string): number {
  const fromIdx = TAB_ORDER.indexOf(fromTab as (typeof TAB_ORDER)[number]);
  const toIdx = TAB_ORDER.indexOf(toTab as (typeof TAB_ORDER)[number]);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return 1;
  return toIdx > fromIdx ? 1 : -1;
}

// Smooth directional slide + depth glide for main app tab switching
export const directionalTabVariants: Variants = {
  initial: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? '5%' : '-5%',
    scale: 0.978,
    zIndex: 2,
  }),
  animate: {
    opacity: 1,
    x: 0,
    scale: 1,
    zIndex: 2,
    transition: {
      x: { type: 'spring', stiffness: 360, damping: 34, mass: 0.82 },
      scale: { type: 'spring', stiffness: 360, damping: 34, mass: 0.82 },
      opacity: { duration: 0.22, ease: glacialEase },
    },
  },
  exit: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? '-5%' : '5%',
    scale: 0.978,
    zIndex: 1,
    pointerEvents: 'none',
    transition: {
      x: { duration: 0.24, ease: frostExitEase },
      scale: { duration: 0.24, ease: frostExitEase },
      opacity: { duration: 0.16, ease: frostExitEase },
    },
  }),
};

// Default tab transition (backwards compatible)
export const tabTransition: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.99 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.26, ease: glacialEase },
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.994,
    transition: { duration: 0.12, ease: frostExitEase },
  },
};

// Distinct, ultra-clean tab choreography so every destination feels effortless
export const tabTransitionsByView: Record<string, Variants> = {
  games: directionalTabVariants,
  movies: directionalTabVariants,
  music: directionalTabVariants,
  files: directionalTabVariants,
  notepad: directionalTabVariants,
  tv: directionalTabVariants,
  chat: directionalTabVariants,
  assistant: directionalTabVariants,
  mod: directionalTabVariants,
  ranks: directionalTabVariants,
};

export function getTabTransition(tab: string): Variants {
  return tabTransitionsByView[tab] || directionalTabVariants;
}
