import { useEffect, useState } from 'react';
import { Box, IconButton, Slider, Stack, Tooltip, Typography } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { useTranslation } from '@duncit/app-settings';
import { asDuration } from '../common/format';
import type { RecordingFrame } from './replay/replay-data';

interface Props {
  frames: readonly RecordingFrame[];
  fps: number;
}

/** A screen recording's JPEG frames, played at the recording's own frame rate. */
export default function FramePlayer({ frames, fps }: Readonly<Props>) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = frames.length - 1;
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      setIndex((current) => {
        if (current >= last) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 1000 / Math.max(1, fps));
    return () => clearInterval(timer);
  }, [playing, fps, last]);
  const frame = frames[Math.min(index, last)];
  if (!frame) return null;
  const label = t(playing ? 'analytics.clickstream.replay.pause' : 'analytics.clickstream.replay.play');
  return (
    <Stack spacing={1} data-testid="clickstream-frame-player">
      <Box
        component="img"
        src={`data:image/jpeg;base64,${frame.data_b64}`}
        alt={t('analytics.clickstream.recordings.frameAlt', { vars: { index: index + 1, total: frames.length } })}
        sx={{ maxWidth: '100%', maxHeight: '70vh', border: 1, borderColor: 'divider', borderRadius: 1, alignSelf: 'flex-start' }}
      />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Tooltip title={label}>
          <IconButton
            color="primary"
            aria-label={label}
            data-testid="clickstream-frame-toggle"
            onClick={() => {
              if (!playing && index >= last) setIndex(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <PauseIcon /> : <PlayArrowIcon />}
          </IconButton>
        </Tooltip>
        <Slider
          value={index}
          min={0}
          max={Math.max(last, 0)}
          onChange={(_event, value) => setIndex(Array.isArray(value) ? value[0] : value)}
          aria-label={t('analytics.clickstream.replay.scrub')}
          sx={{ flex: 1 }}
        />
        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }} data-testid="clickstream-frame-time">
          {asDuration(frame.t_ms)}
        </Typography>
      </Stack>
    </Stack>
  );
}
