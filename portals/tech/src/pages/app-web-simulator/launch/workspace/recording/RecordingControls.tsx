import { Stack } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import StopIcon from '@mui/icons-material/Stop';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { MarkerForm } from './marker';
import type { RecordingState } from './queries';
import type { useRecording } from './useRecording';

interface Props {
  recording: RecordingState;
  control: ReturnType<typeof useRecording>;
}

/** What may be done while something is being recorded. */
export default function RecordingControls({ recording, control }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, pause, resume, stop, restart, mark } = control;

  const restartAfterAsking = async () => {
    const agreed = await confirm({
      title: t('simulator.recording.restartTitle'),
      message: t('simulator.recording.restartBody'),
      confirmLabel: t('simulator.recording.restart'),
      cancelLabel: t('shell.common.cancel'),
      destructive: true,
    });
    if (agreed) await restart();
  };

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} useFlexGap sx={{ flex: 1, flexWrap: 'wrap', alignItems: { md: 'flex-start' } }}>
      {recording.status === 'PAUSED' ? (
        <DuncitButton variant="outlined" startIcon={<PlayArrowIcon />} disabled={busy} onClick={resume}>
          {t('simulator.recording.resume')}
        </DuncitButton>
      ) : (
        <DuncitButton variant="outlined" startIcon={<PauseIcon />} disabled={busy} onClick={pause}>
          {t('simulator.recording.pause')}
        </DuncitButton>
      )}
      <DuncitButton variant="contained" startIcon={<StopIcon />} disabled={busy} onClick={stop}>
        {t('simulator.recording.stop')}
      </DuncitButton>
      <DuncitButton color="error" startIcon={<RestartAltIcon />} disabled={busy} onClick={restartAfterAsking}>
        {t('simulator.recording.restart')}
      </DuncitButton>
      <MarkerForm busy={busy} onSubmit={(label) => mark(label, t('simulator.recording.marked'))} />
    </Stack>
  );
}
