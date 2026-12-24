import { useEffect, useRef, useState } from 'react';
import { Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import { useTranslation } from '../i18n/useTranslation';
import { scrim } from './learningStyles';

/** Seconds before the next video starts on its own. */
export const UP_NEXT_SECONDS = 5;

interface Props {
  title?: string;
  thumbnail?: string;
  /** The viewer's "autoplay next" setting: off means the card waits for a tap. */
  autoplay: boolean;
  onPlayNext: () => void;
  onCancel: () => void;
  onReplay: () => void;
}

/** What follows a finished video: the next one with a countdown, Play now, Cancel and Watch again. */
export default function LearningUpNext({ title, thumbnail, autoplay, onPlayNext, onCancel, onReplay }: Readonly<Props>) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(UP_NEXT_SECONDS);
  const fired = useRef(false);

  const counting = autoplay && left > 0;
  useEffect(() => {
    if (!counting) return undefined;
    const timer = setInterval(() => setLeft((seconds) => seconds - 1), 1000);
    return () => clearInterval(timer);
  }, [counting]);

  useEffect(() => {
    if (!autoplay || left > 0 || fired.current) return;
    fired.current = true;
    onPlayNext();
  }, [autoplay, left, onPlayNext]);

  return (
    <Box
      role="dialog"
      aria-label={t('learning.player.upNext')}
      sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: scrim, color: 'common.white', p: 2 }}
    >
      <Stack spacing={1.5} sx={{ alignItems: 'center', maxWidth: (theme) => theme.spacing(50), width: 1, textAlign: 'center' }}>
        <Typography variant="overline">{t('learning.player.upNext')}</Typography>
        {thumbnail && <Box component="img" src={thumbnail} alt="" sx={{ width: (theme) => theme.spacing(24), aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, bgcolor: scrim }} />}
        <Typography variant="subtitle1">{title ?? t('learning.player.nextVideo')}</Typography>
        {autoplay && (
          <Box sx={{ width: 1 }} aria-live="off">
            <LinearProgress variant="determinate" value={((UP_NEXT_SECONDS - Math.max(0, left)) / UP_NEXT_SECONDS) * 100} />
            <Typography variant="caption">{t('learning.player.playingIn', { vars: { seconds: Math.max(0, left) } })}</Typography>
          </Box>
        )}
        <Stack direction="row" spacing={1}>
          <Button variant="contained" onClick={onPlayNext}>
            {t('learning.player.playNow')}
          </Button>
          {autoplay && (
            <Button color="inherit" onClick={onCancel}>
              {t('learning.player.cancel')}
            </Button>
          )}
          <Button color="inherit" startIcon={<ReplayIcon />} onClick={onReplay}>
            {t('learning.player.watchAgain')}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
