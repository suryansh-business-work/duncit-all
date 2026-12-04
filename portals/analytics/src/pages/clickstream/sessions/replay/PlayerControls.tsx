import type { Dispatch } from 'react';
import { FormControlLabel, IconButton, Stack, Switch, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import { useTranslation } from '@duncit/app-settings';
import { asDuration } from '../../common/format';
import { SPEEDS, type PlayerAction, type PlayerState, type Speed } from './player-state';

interface Props {
  state: PlayerState;
  dispatch: Dispatch<PlayerAction>;
  eventTimes: readonly number[];
}

/** Play and pause, previous and next event, speed and skipping quiet stretches. */
export default function PlayerControls({ state, dispatch, eventTimes }: Readonly<Props>) {
  const { t } = useTranslation();
  const playLabel = t(state.playing ? 'analytics.clickstream.replay.pause' : 'analytics.clickstream.replay.play');
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ alignItems: { md: 'center' }, flexWrap: 'wrap' }} data-testid="clickstream-player-controls">
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <Tooltip title={t('analytics.clickstream.replay.previous')}>
          <IconButton onClick={() => dispatch({ type: 'previous', eventTimes })} aria-label={t('analytics.clickstream.replay.previous')} data-testid="clickstream-player-previous">
            <SkipPreviousIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title={playLabel}>
          <IconButton color="primary" onClick={() => dispatch({ type: 'toggle' })} aria-label={playLabel} data-testid="clickstream-player-toggle">
            {state.playing ? <PauseIcon /> : <PlayArrowIcon />}
          </IconButton>
        </Tooltip>
        <Tooltip title={t('analytics.clickstream.replay.next')}>
          <IconButton onClick={() => dispatch({ type: 'next', eventTimes })} aria-label={t('analytics.clickstream.replay.next')} data-testid="clickstream-player-next">
            <SkipNextIcon />
          </IconButton>
        </Tooltip>
        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }} data-testid="clickstream-player-time">
          {t('analytics.clickstream.replay.time', { vars: { at: asDuration(state.at), total: asDuration(state.duration) } })}
        </Typography>
      </Stack>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={state.speed}
        onChange={(_event, speed: Speed | null) => {
          if (speed) dispatch({ type: 'speed', speed });
        }}
        aria-label={t('analytics.clickstream.replay.speed')}
      >
        {SPEEDS.map((speed) => (
          <ToggleButton key={speed} value={speed} data-testid={`clickstream-player-speed-${speed}`}>
            {t('analytics.clickstream.replay.speedValue', { vars: { speed } })}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <FormControlLabel
        control={<Switch checked={state.skipInactive} onChange={(event) => dispatch({ type: 'skipInactive', on: event.target.checked })} />}
        label={t('analytics.clickstream.replay.skipInactive')}
      />
    </Stack>
  );
}
