import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import MovieIcon from '@mui/icons-material/Movie';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import { Player, type PlayerRef } from '@remotion/player';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SimulatorVideo } from '../../../composition/SimulatorVideo';
import { timelineFrames, timelineLength, toMs, type Timeline } from '../../../composition/timeline';
import { preciseClock } from '../../../shared/format';
import { REMOTION_LICENSE } from '../../queries';
import { videoProps, type ProjectMedia } from '../draft/project';
import ToolButton from '../ToolButton';
import { usePlayback } from './usePlayback';
import type { Seek } from './useSeek';

interface Props {
  timeline: Timeline;
  media: ProjectMedia;
  player: PlayerRef | null;
  seek: Seek;
  onPlayer: (player: PlayerRef | null) => void;
}

function Controls({ timeline, player, seek }: Readonly<Pick<Props, 'timeline' | 'player' | 'seek'>>) {
  const { t } = useTranslation();
  const { frame, playing } = usePlayback(player);
  const time = t('simulatorEditor.preview.time', { vars: { now: preciseClock(toMs(frame, timeline.fps)), total: preciseClock(timelineLength(timeline)) } });
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', alignItems: 'center', py: 0.5 }}>
      <ToolButton label={t('simulatorEditor.preview.previousFrame')} onClick={() => seek.step(-1)}>
        <SkipPreviousIcon />
      </ToolButton>
      <ToolButton label={playing ? t('simulatorEditor.preview.pause') : t('simulatorEditor.preview.play')} onClick={seek.toggle}>
        {playing ? <PauseIcon /> : <PlayArrowIcon />}
      </ToolButton>
      <ToolButton label={t('simulatorEditor.preview.nextFrame')} onClick={() => seek.step(1)}>
        <SkipNextIcon />
      </ToolButton>
      <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }} data-testid="simulator-preview-time">
        {time}
      </Typography>
    </Stack>
  );
}

/** The video, drawn by the very component a render uses: what is seen here is what is made. */
export default function PreviewPane({ timeline, media, player, seek, onPlayer }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data } = useQuery(REMOTION_LICENSE, { fetchPolicy: 'cache-first' });
  const inputProps = useMemo(() => videoProps(timeline, media), [media, timeline]);
  const { width, height, fps } = timeline;
  if (timelineLength(timeline) === 0) {
    return <EmptyState icon={<MovieIcon />} title={t('simulatorEditor.preview.emptyTitle')} body={t('simulatorEditor.preview.emptyBody')} />;
  }
  return (
    <Stack component="section" aria-label={t('simulatorEditor.preview.title')} sx={{ height: '100%', minHeight: 0 }}>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', p: 1, bgcolor: 'action.hover' }}>
        <Box sx={{ height: '100%', maxWidth: '100%', aspectRatio: `${width} / ${height}`, overflow: 'hidden', borderRadius: 1 }}>
          <Player
            ref={onPlayer}
            component={SimulatorVideo}
            inputProps={inputProps}
            durationInFrames={timelineFrames(timeline)}
            compositionWidth={width}
            compositionHeight={height}
            fps={fps}
            acknowledgeRemotionLicense={Boolean(data?.publicClientConfig?.remotion_license_key)}
            style={{ width: '100%', height: '100%', backgroundColor: theme.palette.background.default }}
          />
        </Box>
      </Box>
      <Controls timeline={timeline} player={player} seek={seek} />
    </Stack>
  );
}
