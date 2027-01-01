import { Variants, Transition } from 'motion/react';

// Signature Frosted easing: crisp launch with a silky, decelerating glide
export const glacialEase = [0.19, 1, 0.22, 1] as const;

// Clean dissolve exit curve
export const frostExitEase = [0.4, 0, 0.7, 1] as const;

// Gentle velvety ease for cinematic media fades
export const cinemaEase = [0.22, 1, 0.36, 1] as const;

// Soft "refraction" curve — a barely-perceptible settle that reads as glass flexing
export const frostRefractionEase = [0.16, 1, 0.3, 1] as const;

// Unified alias
export const smoothEase = glacialEase;

// App-wide default spring injected into <MotionConfig transition={...}>
export const globalMotionTransition: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 32,
  mass: 0.72,
  restDelta: 0.001,
};

// Shared tactile button feedback presets
export const frostButtonHover = { scale: 1.02, y: -1 };
export const frostButtonTap = { scale: 0.965 };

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

// ---------------------------------------------------------------------------
// Frosted motion vocabulary — organic, glass-weighted springs.
// These add a touch of settle/oversoot so movement reads as physical glass
// rather than a linear, robotic tween. All are compositor-only (transform/opacity).
// ---------------------------------------------------------------------------

// Signature frosted spring: a whisper of overshoot, like ice settling on a table.
export const frostSpring: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 24,
  mass: 0.9,
  restDelta: 0.001,
};

// Heavier, slower frosted spring for large panels and modals (weighty glass).
export const frostHeavySpring: Transition = {
  type: 'spring',
  stiffness: 220,
  damping: 26,
  mass: 1.1,
  restDelta: 0.001,
};

// Light, quick frosted spring for chips, badges, and small controls.
export const frostLightSpring: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 30,
  mass: 0.5,
  restDelta: 0.001,
};

// Silky, near-zero-overshoot glide for sheens, shimmer sweeps, and light refraction.
export const frostSheenSpring: Transition = {
  type: 'spring',
  stiffness: 180,
  damping: 30,
  mass: 0.7,
  restDelta: 0.002,
};

// Ambient drift spring — very soft, for floating frost particles and idle motion.
export const frostDriftSpring: Transition = {
  type: 'spring',
  stiffness: 120,
  damping: 22,
  mass: 1.2,
  restDelta: 0.004,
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

// Frosted card hover — a touch more lift + a hint of tilt for a "glass slab" feel.
export const frostCardHover = {
  scale: 1.02,
  y: -4,
  transition: frostLightSpring,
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

// ---------------------------------------------------------------------------
// Frosted glass variants — organic entrance/exit motion tuned for glass panels.
// ---------------------------------------------------------------------------

// Frosted card entrance: rises like a pane of glass catching light, with a whisper of settle.
export const frostCardIn: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: frostSpring,
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.985,
    transition: { duration: 0.16, ease: frostExitEase },
  },
};

// Frosted staggered grid — cards cascade in like frost crystals forming.
export const frostGridContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.02,
    },
  },
};

export const frostGridItem: Variants = {
  hidden: { opacity: 0, y: 14, scale: 0.975 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: frostSpring,
  },
};

// Frosted modal — a weighty glass slab dropping into place with a soft landing.
export const frostModalVariants: Variants = {
  hidden: { opacity: 0, scale: 0.94, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: frostHeavySpring,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 10,
    transition: { duration: 0.15, ease: frostExitEase },
  },
};

// Frosted backdrop — a slow, cinematic blur-in that feels like frost spreading.
export const frostBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.24, ease: glacialEase } },
  exit: { opacity: 0, transition: { duration: 0.16, ease: frostExitEase } },
};

// Frosted popover — a light glass chip dropping in with a gentle bounce.
export const frostPopoverVariants: Variants = {
  hidden: { opacity: 0, y: -8, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: frostLightSpring,
  },
  exit: {
    opacity: 0,
    y: -5,
    scale: 0.97,
    transition: { duration: 0.12, ease: frostExitEase },
  },
};

// Frosted toast — a small glass pill sliding up with a soft settle.
export const frostToastVariants: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.94 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: frostSpring,
  },
  exit: {
    opacity: 0,
    y: 12,
    scale: 0.96,
    transition: { duration: 0.14, ease: frostExitEase },
  },
};

// Frosted sheen sweep — light refracting across a glass surface on hover.
export const frostSheenVariants: Variants = {
  initial: { x: '-120%', skewX: '-20deg', opacity: 0 },
  hover: {
    x: '220%',
    skewX: '-20deg',
    opacity: [0, 1, 1, 0],
    transition: {
      x: { duration: 0.7, ease: frostRefractionEase },
      opacity: { duration: 0.7, times: [0, 0.15, 0.85, 1] },
    },
  },
};

// Frosted icon morph — a crystalline swap with a hint of rotation (ice forming).
export const frostCrystalSwap: Variants = {
  initial: { opacity: 0, scale: 0.7, rotate: -30 },
  animate: {
    opacity: 1,
    scale: 1,
    rotate: 0,
    transition: frostLightSpring,
  },
  exit: {
    opacity: 0,
    scale: 0.7,
    rotate: 30,
    transition: { duration: 0.12, ease: frostExitEase },
  },
};

// Frosted float — ambient idle drift for decorative glass elements.
export const frostFloat: Variants = {
  animate: {
    y: [0, -6, 0],
    transition: {
      duration: 4,
      ease: 'easeInOut',
      repeat: Infinity,
      repeatType: 'loop',
    },
  },
};

// Frosted reveal — content emerging from frost (opacity + slight blur-free scale).
export const frostReveal: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.32, ease: frostRefractionEase },
  },
};
