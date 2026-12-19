import { Variants, Transition } from 'motion/react';

// Crisp, natural spring for shared indicators, popovers, and tactile controls
export const snappySpring: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 36,
  mass: 0.72,
};

// Gentle spring for modals, drawers, and larger surface reveals
export const gentleSpring: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

// Humanized easing curve: quick responsive start, calm organic settle
export const smoothEase = [0.22, 1, 0.36, 1] as const;

export const hoverTransition: Transition = {
  type: 'tween',
  duration: 0.2,
  ease: smoothEase,
};

export const cardHover = {
  scale: 1.018,
  y: -3,
  transition: hoverTransition,
};

export const entryVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 10,
  },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.28,
      ease: smoothEase,
      delay: Math.min(i * 0.025, 0.14),
    },
  }),
};

export const slideInVariants: Variants = {
  hidden: { x: -12, opacity: 0 },
  visible: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.24, ease: smoothEase },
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

// Responsive, zero-sluggishness tab transition (130ms exit + 220ms enter)
export const tabTransition: Variants = {
  initial: { opacity: 0, y: 6, scale: 0.994 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.22, ease: smoothEase },
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.996,
    transition: { duration: 0.13, ease: [0.4, 0, 1, 1] },
  },
};
