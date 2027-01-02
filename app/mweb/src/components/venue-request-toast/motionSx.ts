import { keyframes } from '@mui/material';
import { motion } from '@duncit/auth-tokens';
import { EASE_SPRING, EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';

const enter = keyframes`from { opacity: 0; transform: translateY(calc(100% + 24px)); } to { opacity: 1; transform: none; }`;
const ring = keyframes`from { opacity: 0.6; transform: scale(1); } to { opacity: 0; transform: scale(1.9); }`;
const hop = keyframes`0%, 60%, 100% { transform: none; } 30% { transform: translateY(-6px) scale(1.08); }`;
const rise = keyframes({
  from: { opacity: 0, transform: `translateY(${motion.rise}px)` },
  to: { opacity: 1, transform: 'none' },
});

/** One beat of the icon's attention loop; three of them stay under five seconds (WCAG 2.2.2). */
const BEAT_MS = 1400;
const BEATS = 3;

const still = { [REDUCED_MOTION]: { animation: 'none' } } as const;

/** The card sliding up from under the menu, overshooting a touch. */
export const enterSx = { animation: `${enter} ${motion.slide}ms ${EASE_SPRING} both`, ...still };

/** The icon hops while a ring spreads from it. */
export const hopSx = {
  animation: `${hop} ${BEAT_MS}ms ${EASE_STANDARD} ${motion.slide}ms ${BEATS}`,
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    border: '2px solid',
    borderColor: 'primary.main',
    opacity: 0,
    animation: `${ring} ${BEAT_MS}ms ${EASE_STANDARD} ${motion.slide}ms ${BEATS}`,
    [REDUCED_MOTION]: { animation: 'none' },
  },
  ...still,
} as const;

/** A new count rises into place. */
export const riseSx = { animation: `${rise} ${motion.base}ms ${EASE_STANDARD} both`, ...still };
