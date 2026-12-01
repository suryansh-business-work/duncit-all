import { Alert, Stack, Typography } from '@mui/material';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../../shared/access';
import { RECORDING_STATUS_COLOR, RECORDING_STATUS_KEY } from '../../../recordings/labels';
import { clock } from '../../../shared/format';
import { labelOf } from '../../../shared/labels';
import type { WorkspaceSession } from '../queries';
import type { Rights } from '../rights';
import EditVideoButton from './EditVideoButton';
import type { RecordingState } from './queries';
import RecordingControls from './RecordingControls';
import { StartRecordingForm, toStartInput } from './start';
import { useRecording } from './useRecording';

interface Props {
  session: WorkspaceSession;
  rights: Rights;
}

const IN_HAND: ReadonlySet<string> = new Set(['RECORDING', 'PAUSED']);

/** How the recording stands: its state, its length, its chapters. */
function RecordingFacts({ recording }: Readonly<{ recording: RecordingState }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <span role="status">
        <StatusChip status={recording.status} colorMap={RECORDING_STATUS_COLOR} label={labelOf(RECORDING_STATUS_KEY, recording.status, t)} />
      </span>
      <Typography variant="subtitle2" data-testid="simulator-recording-time">
        {clock(recording.duration_ms)}
      </Typography>
      <Typography variant="caption">{t('simulator.recording.markers', { vars: { count: String(recording.markers.length) } })}</Typography>
      {recording.pause_reason === 'PRIVACY_GUARD' && <Typography variant="caption">{t('simulator.recording.pausedByGuard')}</Typography>}
    </Stack>
  );
}

/** Why a recording cannot be started now, as a translation key; empty when it can. */
function startBlock(session: WorkspaceSession, rights: Rights): string {
  if (!session.live) return 'simulator.workspace.blocked.ended';
  if (!rights.mine) return 'simulator.workspace.blocked.notYours';
  if (!rights.record) return 'simulator.recording.noPermission';
  return session.status === 'ACTIVE' ? '' : 'simulator.recording.signInFirst';
}

/** Records the session. It sits outside the picture, so it is never in the recording. */
export default function RecordingBar({ session, rights }: Readonly<Props>) {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const control = useRecording(session);
  const { recording, busy, start } = control;
  const inHand = recording ? IN_HAND.has(recording.status) : false;
  const block = startBlock(session, rights);

  return (
    <SectionCard title={t('simulator.recording.barTitle')} subtitle={t('simulator.recording.barSubtitle')}>
      <Stack spacing={1.5}>
        {recording && <RecordingFacts recording={recording} />}
        {recording?.status === 'FAILED' && <Alert severity="error">{recording.error_message || recording.error_code}</Alert>}
        {recording && inHand && rights.record && <RecordingControls recording={recording} control={control} />}
        {recording?.status === 'READY' && can('simulator.video.edit') && (
          <span>
            <EditVideoButton recording={recording} />
          </span>
        )}
        {!inHand && recording?.status !== 'FINALIZING' && (
          <>
            {block !== '' && <Alert severity="info">{t(block)}</Alert>}
            {block === '' && <StartRecordingForm busy={busy} disabled={busy} onSubmit={(values) => start(toStartInput(values), t('simulator.recording.started'))} />}
          </>
        )}
      </Stack>
    </SectionCard>
  );
}
