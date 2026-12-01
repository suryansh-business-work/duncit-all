import { MenuItem, Slider, Stack, TextField, Typography } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { SPEEDS, type Replay } from './useReplay';

/** Plays a run again, step by step, at a chosen speed. */
export default function ReplayBar({ replay }: Readonly<{ replay: Replay }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { moments, position, playing, speed } = replay;
  if (!moments.length) return null;
  const at = position ?? moments.length;
  const moment = moments[Math.max(at - 1, 0)];
  return (
    <Stack
      direction="row"
      spacing={2}
      role="group"
      aria-label={t('workflows.run.replay')}
      sx={{ alignItems: 'center', px: 2, py: 1, borderTop: '1px solid', borderColor: 'divider' }}
      data-testid="workflow-replay"
    >
      <DuncitIconButton aria-label={t(playing ? 'workflows.run.replayPause' : 'workflows.run.replayPlay')} onClick={replay.toggle}>
        {playing ? <PauseIcon /> : <PlayArrowIcon />}
      </DuncitIconButton>
      <Slider
        size="small"
        min={0}
        max={moments.length}
        step={1}
        value={at}
        onChange={(_event, value) => replay.seek(value as number)}
        aria-label={t('workflows.run.replayAt')}
        getAriaValueText={() => formatDateTime(new Date(moment.at))}
        sx={{ flex: 1 }}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', display: { xs: 'none', md: 'block' } }}>
        {formatDateTime(new Date(moment.at))}
      </Typography>
      <TextField select size="small" label={t('workflows.run.replaySpeed')} value={speed} onChange={(event) => replay.setSpeed(Number(event.target.value))} sx={{ minWidth: 92 }}>
        {SPEEDS.map((value) => (
          <MenuItem key={value} value={value}>
            {`${value}x`}
          </MenuItem>
        ))}
      </TextField>
      <DuncitButton size="small" onClick={replay.stop} disabled={position === null}>
        {t('workflows.run.replayLive')}
      </DuncitButton>
    </Stack>
  );
}
