import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import { motion } from '@duncit/auth-tokens';
import { EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';

/** Later places arrive together, so a long list never keeps the reader waiting. */
const LAST_STEP = 5;

const rise = keyframes({
  from: { opacity: 0, transform: `translateY(${motion.rise}px)` },
  to: { opacity: 1, transform: 'none' },
});

/** The fade-and-rise of one piece of a page, in its turn. Native twin: Reveal's `enter`. */
export default function Entrance({ enter, children }: Readonly<{ enter: number; children: ReactNode }>) {
  const delay = Math.min(enter, LAST_STEP) * motion.stagger;
  return (
    <Box
      data-enter={enter}
      sx={{
        // `backwards` only: nothing is left transformed once it has arrived.
        animation: `${rise} ${motion.base}ms ${EASE_STANDARD} ${delay}ms backwards`,
        [REDUCED_MOTION]: { animation: 'none' },
      }}
    >
      {children}
    </Box>
  );
}
