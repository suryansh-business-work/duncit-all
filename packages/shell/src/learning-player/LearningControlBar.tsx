import { Box } from '@mui/material';
import { tokens } from '@duncit/theme';
import { formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import LearningPrimaryControls from './LearningPrimaryControls';
import LearningSeekBar from './LearningSeekBar';
import LearningSecondaryControls from './LearningSecondaryControls';
import { scrimFade } from './learningStyles';
import type { LearningPlayerModel } from './useLearningPlayer';

/**
 * The strip over the bottom of the picture: the seek bar, then the buttons. It
 * fades out while the video plays and nothing moves, and stays whenever focus
 * is inside it or a menu is open.
 */
export default function LearningControlBar({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const { video, idle } = m;
  const valueText = (seconds: number) =>
    t('learning.player.seekValue', { vars: { position: formatTutorialDuration(seconds), duration: formatTutorialDuration(video.duration) } });
  return (
    <Box
      data-testid="learning-controls"
      data-visible={idle.visible}
      onFocusCapture={() => m.setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) m.setFocusWithin(false);
      }}
      sx={{
        position: 'absolute',
        insetInline: 0,
        bottom: 0,
        // Phones with a notch or a home bar in full screen: the buttons stay clear of them.
        pt: 5,
        pb: (theme) => `max(${theme.spacing(0.5)}, env(safe-area-inset-bottom))`,
        pl: (theme) => `max(${theme.spacing(1.5)}, env(safe-area-inset-left))`,
        pr: (theme) => `max(${theme.spacing(1.5)}, env(safe-area-inset-right))`,
        backgroundImage: (theme) => scrimFade(theme, 'to top'),
        opacity: idle.visible ? 1 : 0,
        pointerEvents: idle.visible ? 'auto' : 'none',
        transition: (theme) => theme.transitions.create('opacity', { duration: tokens.motion.base }),
        '&:focus-within': { opacity: 1, pointerEvents: 'auto' },
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      <LearningSeekBar
        position={video.position}
        duration={video.duration}
        buffered={video.buffered}
        chapters={m.source.variant.chapters}
        loop={m.loop.loop}
        onSeek={video.seek}
        label={t('learning.player.seekLabel')}
        valueText={valueText}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <LearningPrimaryControls m={m} />
        <LearningSecondaryControls m={m} />
      </Box>
    </Box>
  );
}
