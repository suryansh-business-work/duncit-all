import { motion, type Bezier } from '@duncit/auth-tokens';

const curve = (points: Bezier) => `cubic-bezier(${points.join(', ')})`;

/** The app's two curves, as CSS: a calm settle, and one that overshoots a touch. */
export const EASE_STANDARD = curve(motion.standard);
export const EASE_SPRING = curve(motion.spring);

/** For `sx`: whatever moves holds still for a reader who asked for less motion. */
export const REDUCED_MOTION = '@media (prefers-reduced-motion: reduce)';

/** A `transform` transition on the app's settle curve. */
export const transformEase = (ms: number) => ['transform', `${ms}ms`, EASE_STANDARD].join(' ');
