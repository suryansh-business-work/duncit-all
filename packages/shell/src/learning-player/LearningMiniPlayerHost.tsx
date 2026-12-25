import type { ReactNode, RefObject } from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { useTranslation } from '../i18n/useTranslation';
import LearningIconButton from './LearningIconButton';
import { scrim } from './learningStyles';

export interface LearningMiniPlayerHostProps {
  /** The player's place on the page: it keeps its size, so nothing jumps when the video floats. */
  placeRef: RefObject<HTMLDivElement | null>;
  /** The box that holds the video. It is the same element in both states, so playback never restarts. */
  frameRef: RefObject<HTMLDivElement | null>;
  /** Floating in the bottom right corner instead of sitting in its place. */
  mini: boolean;
  playing: boolean;
  onToggle: () => void;
  /** Closes the floating player (and pauses the video). */
  onClose: () => void;
  /** Scrolls back up to the player's place. */
  onBack: () => void;
  /** Theater mode: the player may be taller. */
  theater?: boolean;
  /** The video, its overlays and its controls. */
  children: ReactNode;
}

/**
 * Where the video lives. In the page it fills its place; once that place has
 * scrolled out of view the very same box is pinned to the bottom right corner
 * as a small player with play / pause, close and back to the player. Only CSS
 * changes, so the `<video>` is never remounted and keeps playing.
 */
export default function LearningMiniPlayerHost({ placeRef, frameRef, mini, playing, onToggle, onClose, onBack, theater = false, children }: Readonly<LearningMiniPlayerHostProps>) {
  const { t } = useTranslation();
  // Read here, not in an sx callback: MUI never calls a callback given for one breakpoint.
  const { spacing } = useTheme();
  return (
    <Box
      ref={placeRef}
      sx={{ position: 'relative', width: 1, aspectRatio: '16 / 9', maxHeight: theater ? '80vh' : undefined, bgcolor: 'common.black', borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      {mini && (
        <Typography variant="body2" sx={{ color: 'common.white' }} data-testid="learning-mini-note">
          {t('learning.player.miniActive')}
        </Typography>
      )}
      <Box
        ref={frameRef}
        role={mini ? 'region' : undefined}
        aria-label={mini ? t('learning.player.miniPlayer') : undefined}
        data-mini={mini}
        sx={[
          { bgcolor: 'common.black', overflow: 'hidden', borderRadius: 'inherit' },
          mini
            ? {
                position: 'fixed',
                // Clear of the Agent tab on the right edge, and above the shell's taskbar.
                right: (theme) => `max(${theme.spacing(6)}, env(safe-area-inset-right))`,
                bottom: (theme) => `calc(var(--duncit-footer-height, 0px) + ${theme.spacing(2)} + env(safe-area-inset-bottom))`,
                width: { xs: '60vw', sm: spacing(44) },
                aspectRatio: '16 / 9',
                zIndex: (theme) => theme.zIndex.fab,
                boxShadow: (theme) => theme.shadows[8],
              }
            : { position: 'absolute', inset: 0 },
        ]}
      >
        {children}
        {mini && (
          <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: scrim, opacity: 0, '&:hover, &:focus-within': { opacity: 1 }, '@media (hover: none)': { opacity: 1 } }}>
            <LearningIconButton label={t(playing ? 'learning.player.pause' : 'learning.player.play')} onClick={onToggle}>
              {playing ? <PauseIcon fontSize="large" /> : <PlayArrowIcon fontSize="large" />}
            </LearningIconButton>
            <LearningIconButton label={t('learning.player.backToPlayer')} onClick={onBack} sx={{ position: 'absolute', top: 0, left: 0 }}>
              <OpenInFullIcon fontSize="small" />
            </LearningIconButton>
            <LearningIconButton label={t('learning.player.closeMini')} onClick={onClose} sx={{ position: 'absolute', top: 0, right: 0 }}>
              <CloseIcon fontSize="small" />
            </LearningIconButton>
          </Box>
        )}
      </Box>
    </Box>
  );
}
