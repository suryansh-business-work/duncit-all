import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch, type TableFilterValue } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorLogCategory } from '@duncit/gql-types';
import { downloadTextFile } from '@duncit/utils';
import { labelOf } from '../shared/labels';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import LogDrawer from './LogDrawer';
import { buildLogColumns } from './columns';
import { LOG_KEY } from './labels';
import { LOGS_CSV, LOGS_TABLE, type LogEvent } from './queries';

const getRowId = (row: LogEvent) => row.id;

interface Props {
  category: SimulatorLogCategory;
  /** Empty for every session. */
  sessionId: string;
}

/** One log, newest first. Searching, filtering, sorting and paging run on the server. */
export default function LogsTable({ category, sessionId }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { busy, run } = useSimulatorAction('SimulatorLogs');
  const [event, setEvent] = useState<LogEvent | null>(null);
  const columns = useMemo(() => buildLogColumns(t), [t]);
  const pinned = useMemo<TableFilterValue[]>(() => (sessionId ? [{ field: 'session_id', op: 'eq', value: sessionId }] : []), [sessionId]);
  const fetchRows = useApolloTableFetch<LogEvent>(client, LOGS_TABLE, 'simulatorLogsTable', { extraVariables: { category } }, [category]);

  const onExport = () =>
    run('exportLogs', async () => {
      const { data } = await client.query({ query: LOGS_CSV, variables: { category }, fetchPolicy: 'no-cache' });
      if (data) downloadTextFile(data.simulatorLogsCsv, `simulator-${category.toLowerCase()}.csv`, 'text/csv');
    });

  const label = labelOf(LOG_KEY, category, t);
  return (
    <>
      <DuncitTable<LogEvent>
        ariaLabel={label}
        tableId="tech-simulator-logs"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setEvent}
        externalFilters={pinned}
        emptyText={t('simulatorAdmin.logs.empty')}
        defaultSort={{ field: 'at', dir: 'desc' }}
        searchPlaceholder={t('simulatorAdmin.logs.search')}
        toolbarActions={
          <DuncitButton size="small" variant="outlined" startIcon={<DownloadIcon />} loading={busy} onClick={onExport} title={t('simulatorAdmin.logs.exportHint')}>
            {t('simulatorAdmin.logs.export')}
          </DuncitButton>
        }
      />
      {event && <LogDrawer event={event} onClose={() => setEvent(null)} />}
    </>
  );
}
