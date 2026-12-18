/**
 * Shared animation rules for the whole app (framer-motion).
 *
 * - One easing, short durations (150–300 ms)
 * - Only transform (x / y / scale) and opacity are animated, never width or height,
 *   so nothing on the page moves or reflows while it plays
 * - People who turn on "reduce motion" on their device get none of the movement:
 *   <MotionConfig reducedMotion="user"> in main.jsx
 */
import type { Transition, Variants } from 'framer-motion';

/** Starts quickly and settles softly */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Seconds */
export const DURATION = { fast: 0.15, base: 0.2, slow: 0.3 } as const;

export const transition = (duration: number = DURATION.base): Transition => ({ duration, ease: EASE });

/** Rises 8px while fading in */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: transition(DURATION.base) },
  exit: { opacity: 0, y: -8, transition: transition(DURATION.fast) },
};

/** Grows from 96% while fading in (cards, dialogs, badges) */
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: transition(DURATION.base) },
  exit: { opacity: 0, scale: 0.96, transition: transition(DURATION.fast) },
};

/** A list or grid: its children (using fadeUp / scaleIn) come in one after another */
export const stagger = (gap = 0.04, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
});

/** Route change: the new page fades in and rises 8px in 200 ms; the old one fades out */
export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: transition(DURATION.base) },
  exit: { opacity: 0, y: -8, transition: transition(DURATION.fast) },
};

/** The sliding highlight behind the active sidebar item (layoutId) */
export const navHighlight: Transition = { type: 'tween', duration: DURATION.slow, ease: EASE };

/**
 * Modal size change (Extension tabs): a soft spring with no bounce, so the box glides to its new size
 * and settles gently instead of jumping and then crawling. Everything that moves with the change uses it.
 */
export const modalMorph: Transition = { type: 'spring', stiffness: 280, damping: 34, mass: 1 };
