import { Box } from '@mui/material';
import Forward10Icon from '@mui/icons-material/Forward10';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Replay10Icon from '@mui/icons-material/Replay10';
import { scrim } from './learningStyles';

export type FlashKind = 'play' | 'pause' | 'back' | 'forward' | 'fullscreen';

const ICONS = {
  play: <PlayArrowIcon fontSize="large" />,
  pause: <PauseIcon fontSize="large" />,
  back: <Replay10Icon fontSize="large" />,
  forward: <Forward10Icon fontSize="large" />,
  fullscreen: <FullscreenIcon fontSize="large" />,
} as const;

/** Skips show at the edge they act on; the rest in the middle. */
const LEFT: Partial<Record<FlashKind, string>> = { back: '16%', forward: '84%' };

/**
 * The brief mark over the picture after a tap: a disc that grows and fades. It
 * is decoration (the buttons carry the state for assistive technology), and
 * with reduced motion it simply shows for a moment without growing.
 */
export default function LearningTapFlash({ kind }: Readonly<{ kind: FlashKind }>) {
  return (
    <Box
      aria-hidden
      data-testid="learning-tap-flash"
      data-kind={kind}
      sx={{
        position: 'absolute',
        top: '50%',
        left: LEFT[kind] ?? '50%',
        width: (theme) => theme.spacing(8),
        height: (theme) => theme.spacing(8),
        mt: (theme) => theme.spacing(-4),
        ml: (theme) => theme.spacing(-4),
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: (theme) => scrim(theme),
        color: 'common.white',
        pointerEvents: 'none',
        animation: 'learningFlash 600ms ease-out forwards',
        '@keyframes learningFlash': { from: { opacity: 1, transform: 'scale(0.8)' }, to: { opacity: 0, transform: 'scale(1.3)' } },
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      }}
    >
      {ICONS[kind]}
    </Box>
  );
}
