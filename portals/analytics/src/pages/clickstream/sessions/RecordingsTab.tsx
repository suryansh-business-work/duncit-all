import { useEffect, useMemo, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamRecordingFile } from '@duncit/gql-types';
import { dateColumn, DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { asBytes, asCount, platformLabel, type Translate } from '../common/format';
import { pagedVariables } from '../common/paged';
import QueryState from '../common/QueryState';
import { useReasonPrompt } from '../common/useReasonPrompt';
import FramePlayer from './FramePlayer';
import { CLICKSTREAM_RECORDING, CLICKSTREAM_RECORDINGS_PAGE, type ClickstreamRecordingRow } from './queries';
import { fetchGzipJson, toRecordingFrames, type RecordingFrame } from './replay/replay-data';

const fixed = { sortable: false, filterable: false } as const;

const columns = (t: Translate, when: (at: Date | string) => string): Array<DuncitColumn<ClickstreamRecordingRow>> => [
  dateColumn<ClickstreamRecordingRow>({ field: 'started_at', headerName: t('analytics.clickstream.col.started'), hide: false, width: 180, formatDate: when, ...fixed }),
  { field: 'screen', headerName: t('analytics.clickstream.col.screen'), type: 'text', flex: 1, minWidth: 150, ...fixed },
  { field: 'platform', headerName: t('analytics.clickstream.col.platform'), type: 'text', width: 110, ...fixed, cellRenderer: (row) => platformLabel(row.platform, t) },
  { field: 'frames', headerName: t('analytics.clickstream.recordings.frames'), type: 'number', width: 100, ...fixed, cellRenderer: (row) => asCount(row.frames) },
  { field: 'bytes', headerName: t('analytics.clickstream.col.bytes'), type: 'number', width: 110, ...fixed, cellRenderer: (row) => asBytes(row.bytes) },
  { field: 'trigger', headerName: t('analytics.clickstream.recordings.trigger'), type: 'text', width: 120, ...fixed },
  { field: 'status', headerName: t('analytics.clickstream.col.status'), type: 'text', width: 120, ...fixed },
];

/** Every file of a recording, in order, as frames. */
function useFrames(files: readonly ClickstreamRecordingFile[] | undefined) {
  const [state, setState] = useState<{ frames: RecordingFrame[]; loading: boolean; error: unknown }>({ frames: [], loading: false, error: null });
  useEffect(() => {
    if (!files) return undefined;
    let live = true;
    setState({ frames: [], loading: true, error: null });
    Promise.all([...files].sort((a, b) => a.seq - b.seq).map((file) => fetchGzipJson(file.url)))
      .then((bodies) => {
        if (live) setState({ frames: bodies.flatMap(toRecordingFrames), loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (live) setState({ frames: [], loading: false, error });
      });
    return () => {
      live = false;
    };
  }, [files]);
  return state;
}

function RecordingView({ id, reason }: Readonly<{ id: string; reason: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(CLICKSTREAM_RECORDING, { variables: { id, reason } });
  const recording = data?.getClickstreamRecording;
  const frames = useFrames(recording?.files);
  return (
    <QueryState loading={loading && !recording} error={error} testId="clickstream-recording">
      {recording && (
        <Stack spacing={1.5} data-testid="clickstream-recording">
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Chip label={recording.screen} />
            <Chip variant="outlined" label={t('analytics.clickstream.recordings.fps', { vars: { fps: recording.fps } })} />
            <Chip variant="outlined" label={t('analytics.clickstream.recordings.stopReason', { vars: { reason: recording.stop_reason } })} />
          </Stack>
          {frames.loading && <Loader variant="page" />}
          {Boolean(frames.error) && <Alert severity="error">{parseApiError(frames.error)}</Alert>}
          {!frames.loading && !frames.error && <FramePlayer frames={frames.frames} fps={recording.fps} />}
        </Stack>
      )}
    </QueryState>
  );
}

/** Screen recordings — pixels, so a person only, with a reason each time one is opened. */
export default function RecordingsTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const [open, setOpen] = useState<{ id: string; reason: string } | null>(null);
  const { ask, dialog } = useReasonPrompt();
  const cols = useMemo(() => columns(t, formatDateTime), [t, formatDateTime]);
  const fetchRows = useApolloTableFetch<ClickstreamRecordingRow>(
    client,
    CLICKSTREAM_RECORDINGS_PAGE,
    'listClickstreamRecordings',
    { buildVariables: (q) => ({ ...pagedVariables(q), filter }) },
    [filter]
  );
  const pick = (row: ClickstreamRecordingRow) =>
    ask({
      title: t('analytics.clickstream.recordings.reasonTitle'),
      description: t('analytics.clickstream.recordings.reasonBody'),
      confirmLabel: t('analytics.clickstream.replay.watch'),
      onReason: (reason) => setOpen({ id: row.id, reason }),
    });
  return (
    <Stack spacing={2} data-testid="clickstream-recordings-tab">
      {open && (
        <Stack spacing={1}>
          <Stack direction="row">
            <Chip label={t('analytics.clickstream.recordings.open')} onDelete={() => setOpen(null)} />
          </Stack>
          <RecordingView key={`${open.id}:${open.reason}`} id={open.id} reason={open.reason} />
        </Stack>
      )}
      <DuncitTable
        tableId="clickstream-recordings"
        columns={cols}
        fetchRows={fetchRows}
        getRowId={(row) => row.id}
        onRowClick={pick}
        emptyText={t('analytics.clickstream.state.empty')}
        ariaLabel={t('analytics.clickstream.sessions.tabRecordings')}
      />
      {dialog}
    </Stack>
  );
}
