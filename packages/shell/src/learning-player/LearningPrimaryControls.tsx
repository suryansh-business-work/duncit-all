import { Box, Typography } from '@mui/material';
import Forward10Icon from '@mui/icons-material/Forward10';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import Replay10Icon from '@mui/icons-material/Replay10';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import { formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { SEEK_LONG_SEC } from './learningCommands';
import LearningIconButton from './LearningIconButton';
import LearningVolume from './LearningVolume';
import type { LearningPlayerModel } from './useLearningPlayer';

/** Replay once it has ended, Pause while it plays, Play otherwise. */
function playIconFor(ended: boolean, playing: boolean) {
  if (ended) return <ReplayIcon />;
  return playing ? <PauseIcon /> : <PlayArrowIcon />;
}

/** The left of the control bar: previous, play / pause, next, 10 seconds back and forward, volume and the time. */
export default function LearningPrimaryControls({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const { video, commands, prefs, props } = m;
  const playLabel = t(video.playing ? 'learning.player.pause' : 'learning.player.play');
  const playIcon = playIconFor(video.ended, video.playing);
  const seconds = SEEK_LONG_SEC;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap' }}>
      {props.onPrevious && (
        <LearningIconButton label={t('learning.player.previousVideo')} onClick={commands.previous}>
          <SkipPreviousIcon />
        </LearningIconButton>
      )}
      <LearningIconButton label={playLabel} onClick={video.toggle}>
        {playIcon}
      </LearningIconButton>
      <LearningIconButton label={t('learning.player.nextVideo')} onClick={commands.next} disabled={!props.onNext}>
        <SkipNextIcon />
      </LearningIconButton>
      <LearningIconButton label={t('learning.player.back10', { vars: { seconds } })} onClick={() => commands.seekBy(-seconds)} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
        <Replay10Icon />
      </LearningIconButton>
      <LearningIconButton label={t('learning.player.forward10', { vars: { seconds } })} onClick={() => commands.seekBy(seconds)} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
        <Forward10Icon />
      </LearningIconButton>
      <LearningVolume
        volume={prefs.volume}
        muted={prefs.muted}
        onVolume={(volume) => m.update({ volume, muted: volume === 0 })}
        onToggleMute={commands.toggleMute}
      />
      <Typography variant="caption" sx={{ color: 'common.white', mx: 1, whiteSpace: 'nowrap' }}>
        {t('learning.player.seekValue', { vars: { position: formatTutorialDuration(video.position), duration: formatTutorialDuration(video.duration) } })}
      </Typography>
    </Box>
  );
}
