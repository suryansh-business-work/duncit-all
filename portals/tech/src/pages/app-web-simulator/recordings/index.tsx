import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useOpenParam } from '../studio/useOpenParam';
import { buildRecordingColumns } from './columns';
import { RECORDINGS_TABLE, type RecordingRow } from './queries';
import RecordingDrawer from './RecordingDrawer';

const getRowId = (row: RecordingRow) => row.id;

/**
 * Tech → App Web Simulator → Screen Recordings: the private originals. A row
 * opens the player, its facts and its privacy review; `?recording=` opens one.
 */
export default function RecordingsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const { id, open, close } = useOpenParam('recording');
  const fetchRows = useApolloTableFetch<RecordingRow>(client, RECORDINGS_TABLE, 'simulatorRecordingsTable');
  const columns = useMemo(() => buildRecordingColumns(t), [t]);
  const openRow = useCallback((row: RecordingRow) => open(row.id), [open]);
  const reload = useCallback(() => refetchRef.current?.(), []);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.recordings')} subtitle={t('simulatorStudio.recordings.subtitle')} />
      <DuncitTable<RecordingRow>
        ariaLabel={t('simulator.nav.recordings')}
        tableId="tech-simulator-recordings"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        onRowClick={openRow}
        emptyText={t('simulatorStudio.recordings.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('simulatorStudio.recordings.search')}
      />
      <RecordingDrawer id={id} onClose={close} onChanged={reload} />
    </Stack>
  );
}
