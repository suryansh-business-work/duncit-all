import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import EnvironmentChip from '../../shared/EnvironmentChip';
import { clock } from '../../shared/format';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../../shared/labels';
import { PRIVACY_KEY } from '../labels';
import { PICK_RECORDINGS_TABLE, type RecordingRow } from '../queries';
import { pickColumn } from './pickColumn';

interface Props {
  picked: readonly string[];
  busy?: boolean;
  onPick: (recording: RecordingRow) => void;
}

const getRowId = (row: RecordingRow) => row.id;

const nameOf = (row: RecordingRow) => row.title;

/** Only a finished recording can be put in a video. */
const READY = [{ field: 'status', op: 'eq' as const, value: 'READY' }];

const columnsFor = (t: Translate): DuncitColumn<RecordingRow>[] => [
  { field: 'title', headerName: t('simulatorEditor.pick.recording'), type: 'text', flex: 2, minWidth: 180 },
  { field: 'application_name', headerName: t('simulatorEditor.pick.application'), type: 'text', filterable: false, flex: 1, minWidth: 140 },
  {
    field: 'environment',
    headerName: t('simulatorEditor.pick.environment'),
    type: 'enum',
    options: optionsOf(ENVIRONMENT_KEY, t),
    width: 130,
    cellRenderer: (row) => <EnvironmentChip environment={row.environment} />,
    valueGetter: (row) => labelOf(ENVIRONMENT_KEY, row.environment, t),
  },
  { field: 'duration_ms', headerName: t('simulatorEditor.pick.length'), type: 'number', filterable: false, width: 100, valueGetter: (row) => clock(row.duration_ms) },
  {
    field: 'privacy_status',
    headerName: t('simulatorEditor.pick.privacy'),
    type: 'enum',
    options: optionsOf(PRIVACY_KEY, t),
    width: 130,
    valueGetter: (row) => labelOf(PRIVACY_KEY, row.privacy_status, t),
  },
  { field: 'created_at', headerName: t('simulatorEditor.pick.recorded'), type: 'date', width: 180, valueGetter: (row) => formatDateTime(row.created_at) },
];

/** Every finished recording the person may see. */
export default function RecordingPicker({ picked, busy = false, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<RecordingRow>(client, PICK_RECORDINGS_TABLE, 'simulatorRecordingsTable', { extraFilters: READY });
  const columns = useMemo(() => [...columnsFor(t), pickColumn<RecordingRow>(t, { nameOf, onPick, picked, busy })], [busy, onPick, picked, t]);
  return (
    <DuncitTable<RecordingRow>
      ariaLabel={t('simulatorEditor.pick.recordings')}
      tableId="tech-simulator-pick-recordings"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      defaultPageSize={10}
      emptyText={t('simulatorEditor.pick.noRecordings')}
      searchPlaceholder={t('simulatorEditor.pick.searchRecordings')}
    />
  );
}
