import { keyframes } from '@mui/material';

/**
 * Create Pod's motion, in one place. Every animation here is decorative and the
 * theme's CssBaseline collapses it for anyone who asked for less motion
 * (`prefers-reduced-motion`, WCAG 2.3.3), so nothing below checks for it again.
 * Durations come from the theme (`transitions.duration`), never from here.
 * Native twin: components/create-pod/motion.tsx.
 */

/** A check mark or badge arriving: grows from nothing with a slight overshoot. */
export const popIn = keyframes`
  0% { transform: scale(0); opacity: 0; }
  70% { transform: scale(1.15); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
`;

/** A step arriving from the right — the host moved forward. */
export const stepInForward = keyframes`
  from { transform: translateX(24px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
`;

/** A step arriving from the left — the host went back. */
export const stepInBack = keyframes`
  from { transform: translateX(-24px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
`;

/** A blocked Next: the notice nudges sideways once so the eye finds it. */
export const nudge = keyframes`
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
`;
