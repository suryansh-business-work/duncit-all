import { Box } from '@mui/material';
import { motion } from '@duncit/auth-tokens';
import { REDUCED_MOTION } from '../../theme/motion';

const SIZE = 8;
const FAINT = 0.3;

/** The green dot beside a live line: it breathes, unless less motion is asked for. */
export default function LiveDot() {
  return (
    <Box
      component="span"
      aria-hidden
      data-testid="live-dot-pulse"
      sx={{
        width: SIZE,
        height: SIZE,
        flexShrink: 0,
        borderRadius: '50%',
        bgcolor: 'success.main',
        '@keyframes duncit-live-dot': { '50%': { opacity: FAINT } },
        animation: ['duncit-live-dot', `${motion.slide * 2}ms`, 'ease-in-out infinite'].join(' '),
        [REDUCED_MOTION]: { animation: 'none' },
      }}
    />
  );
}
