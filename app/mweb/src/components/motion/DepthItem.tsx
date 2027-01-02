import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import { motion } from '@duncit/auth-tokens';
import { REDUCED_MOTION } from '../../theme/motion';

const away = { opacity: motion.depthFade, transform: `scale(${motion.depthScale})` };
const here = { opacity: 1, transform: 'none' };

// Across the row's view: in from the side, full size while it is read, then out.
const depth = keyframes({ '0%': away, '35%, 65%': here, '100%': away });

/**
 * One entry of a sideways row with depth. It is driven by the browser's own
 * scroll timeline, so a browser without one simply shows the entry as it is.
 * Native twin: ScrollRail's DepthItem.
 */
export default function DepthItem({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box
      data-depth
      sx={{
        flexShrink: 0,
        // The card keeps the row's height.
        display: 'flex',
        '@supports (animation-timeline: view())': {
          animation: `${depth} linear both`,
          animationTimeline: 'view(inline)',
        },
        [REDUCED_MOTION]: { animation: 'none' },
      }}
    >
      {children}
    </Box>
  );
}
