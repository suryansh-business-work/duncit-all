import { keyframes } from '@mui/material/styles';
import { motion } from '@duncit/auth-tokens';
import { EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';

/** Later places arrive together, so a long list never keeps the reader waiting. */
const LAST_PLACE = 6;

const rise = keyframes({
  from: { opacity: 0, transform: `translateY(${motion.rise}px)` },
  to: { opacity: 1, transform: 'none' },
});

const turns = Object.fromEntries(
  Array.from({ length: LAST_PLACE - 1 }, (_, index) => {
    const place = index + 2;
    const selector = place < LAST_PLACE ? `& > :nth-child(${place})` : `& > :nth-child(n + ${place})`;
    return [selector, { animationDelay: `${(place - 1) * motion.stagger}ms` }];
  }),
);

const entry = `${rise} ${motion.base}ms ${EASE_STANDARD} backwards`;

/** For one block's `sx`: it fades and rises once as it arrives. The app's twin is `PageRise`. */
export const RISE_IN_SX = { animation: entry, [REDUCED_MOTION]: { animation: 'none' } };

/**
 * For a list container's `sx`: its entries fade and rise one after another as
 * they arrive (opacity and transform only). Not for virtualised lists. The
 * app's twin is `Reveal enter={index}` around each entry.
 */
export const RISE_CHILDREN_SX = {
  '& > *': { animation: entry },
  ...turns,
  [REDUCED_MOTION]: { '& > *': { animation: 'none' } },
};
