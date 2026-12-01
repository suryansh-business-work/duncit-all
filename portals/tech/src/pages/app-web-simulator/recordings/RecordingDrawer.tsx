import { useCallback, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { DetailsDrawer, QueryGuard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import EnvironmentChip from '../shared/EnvironmentChip';
import { labelOf } from '../shared/labels';
import { useSimulatorAccess } from '../shared/access';
import { usePolling } from '../studio/usePolling';
import VideoPlayer from '../studio/VideoPlayer';
import { PAUSE_KEY, RECORDING_PENDING, RECORDING_STATUS_COLOR, RECORDING_STATUS_KEY } from './labels';
import MarkerList from './MarkerList';
import PrivacyReview from './PrivacyReview';
import { RECORDING, type RecordingDetail } from './queries';
import RecordingActions from './RecordingActions';
import RecordingFacts from './RecordingFacts';
import VoiceNotes from './VoiceNotes';

interface Props {
  onClose: () => void;
  /** Something the list shows was changed. */
  onChanged: () => void;
}

function RecordingView({ recording, onClose, onChanged }: Readonly<Props & { recording: RecordingDetail }>) {
  const { t } = useTranslation();
  const { access, isAdmin, can } = useSimulatorAccess();
  const video = useRef<HTMLVideoElement>(null);
  const seek = useCallback((ms: number) => {
    if (!video.current) return;
    video.current.currentTime = ms / 1000;
  }, []);
  const place = useCallback(() => Math.round((video.current?.currentTime ?? 0) * 1000), []);
  const ready = recording.status === 'READY';
  const canEdit = can('simulator.recordings.create') && (isAdmin || recording.owner_id === access?.user_id);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} role="status">
        <StatusChip status={recording.status} colorMap={RECORDING_STATUS_COLOR} label={labelOf(RECORDING_STATUS_KEY, recording.status, t)} />
        <EnvironmentChip environment={recording.environment} />
      </Stack>
      {recording.error_code && (
        <Alert severity="error">
          {recording.error_code}: {recording.error_message}
        </Alert>
      )}
      {recording.pause_reason && <Alert severity="info">{labelOf(PAUSE_KEY, recording.pause_reason, t)}</Alert>}
      {recording.url && (
        <VideoPlayer
          ref={video}
          src={recording.url}
          poster={recording.poster_url}
          label={t('simulatorStudio.recordings.player', { vars: { title: recording.title } })}
        />
      )}
      {recording.url && <MarkerList markers={recording.markers} onSeek={seek} />}
      <RecordingActions recording={recording} canEdit={canEdit} onClose={onClose} onChanged={onChanged} />
      <RecordingFacts recording={recording} />
      {ready && <PrivacyReview recording={recording} onChanged={onChanged} />}
      {ready && <VoiceNotes recording={recording} canAdd={canEdit} onSeek={seek} place={place} />}
    </Stack>
  );
}

function RecordingBody({ id, ...rest }: Readonly<Props & { id: string }>) {
  const query = useQuery(RECORDING, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const recording = query.data?.simulatorRecording;
  usePolling(query, recording !== undefined && RECORDING_PENDING.has(recording.status));
  return (
    <QueryGuard loading={query.loading && !recording} error={query.error} notFound={!recording}>
      {recording && <RecordingView recording={recording} {...rest} />}
    </QueryGuard>
  );
}

/** One recording: the player, what was really recorded, its privacy review and its voice notes. */
export default function RecordingDrawer({ id, onClose, onChanged }: Readonly<Props & { id: string | null }>) {
  const { t } = useTranslation();
  if (!id) return null;
  return (
    <DetailsDrawer open title={t('simulatorStudio.recordings.drawerTitle')} closeLabel={t('shell.common.close')} onClose={onClose}>
      <RecordingBody key={id} id={id} onClose={onClose} onChanged={onChanged} />
    </DetailsDrawer>
  );
}
