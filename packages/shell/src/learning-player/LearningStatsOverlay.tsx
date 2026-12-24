import { Box } from '@mui/material';
import { formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { overPicture } from './learningStyles';
import type { LearningStats } from './useLearningStats';

interface Props {
  stats: LearningStats;
  position: number;
  duration: number;
  speed: number;
  /** 0..3. */
  volume: number;
  /** "Auto", "720p" or "Original". */
  quality: string;
  language: string;
}

/** The numbers behind playback, for a viewer with a slow line or a picture that stutters. */
export default function LearningStatsOverlay({ stats, position, duration, speed, volume, quality, language }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows: [string, string][] = [
    [t('learning.player.stats.resolution'), stats.resolution || '-'],
    [t('learning.player.stats.quality'), quality],
    [t('learning.player.stats.language'), language],
    [t('learning.player.stats.position'), `${formatTutorialDuration(position)} / ${formatTutorialDuration(duration)}`],
    [t('learning.player.stats.speed'), `${speed}x`],
    [t('learning.player.stats.volume'), `${Math.round(volume * 100)}%`],
    [t('learning.player.stats.buffer'), `${stats.bufferAhead}s`],
    [t('learning.player.stats.dropped'), `${stats.droppedFrames} / ${stats.totalFrames}`],
  ];
  return (
    <Box component="dl" data-testid="learning-stats" sx={[overPicture, { position: 'absolute', top: (theme) => theme.spacing(1), left: (theme) => theme.spacing(1), m: 0, typography: 'caption', pointerEvents: 'none' }]}>
      {rows.map(([name, value]) => (
        <Box key={name} sx={{ display: 'flex', gap: 1 }}>
          <Box component="dt" sx={{ opacity: 0.8, minWidth: (theme) => theme.spacing(11) }}>
            {name}
          </Box>
          <Box component="dd" sx={{ m: 0 }}>
            {value}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
