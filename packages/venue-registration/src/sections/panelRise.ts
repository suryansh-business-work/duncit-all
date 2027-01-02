import { keyframes } from '@mui/material/styles';
import { motion } from '@duncit/auth-tokens';

const rise = keyframes({
  from: { opacity: 0, transform: `translateY(${motion.rise}px)` },
  to: { opacity: 1, transform: 'none' },
});

/** For `sx`: one section of the form fades and rises as it opens. Native twin: `Reveal enter={0}`. */
export const PANEL_RISE_SX = {
  animation: `${rise} ${motion.base}ms cubic-bezier(${motion.standard.join(', ')}) backwards`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
};
