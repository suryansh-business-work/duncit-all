import { Box, Typography } from '@mui/material';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import { useTranslation } from '../../i18n/useTranslation';
import { glass } from './glass';

/**
 * Shown while the browser holds the sound back: the video plays muted until the
 * first tap. Only the words — a tap anywhere on the video does it, and the video's
 * own button carries the same name for a screen reader. The app needs no twin.
 */
export default function LearningSoundPill() {
  const { t } = useTranslation();
  return (
    <Box
      aria-hidden
      data-testid="learning-tap-for-sound"
      sx={(theme) => ({ ...glass(theme), position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, borderRadius: 99, color: 'common.white', pointerEvents: 'none' })}
    >
      <VolumeOffIcon fontSize="small" />
      <Typography component="span" variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
        {t('mweb.tutorials.tapForSound')}
      </Typography>
    </Box>
  );
}
