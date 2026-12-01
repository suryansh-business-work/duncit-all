import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Stack } from '@mui/material';
import { dateColumn, DuncitTable, EM_DASH, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useTranslation, type Translate } from '@duncit/shell';
import { WA_OPS_POLL_MS, waBroadcastStatusView, waKindKey } from '@duncit/utils';
import CodeChip from '../../../components/wa-shared/CodeChip';
import { useWaTableFetch } from '../../../components/wa-shared/useWaTableFetch';
import { WA_BROADCASTS, type BroadcastRow } from '../waLeads.gql';
import BroadcastProgress from './BroadcastProgress';

const STATUSES = ['DRAFT', 'RUNNING', 'PAUSED', 'DONE', 'CANCELLED'] as const;
const KINDS = ['TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] as const;
const getRowId = (row: BroadcastRow) => row.id;
const NEWEST_FIRST = { field: 'created_at', dir: 'desc' } as const;

const renderStatus = (row: BroadcastRow) => <CodeChip view={waBroadcastStatusView(row.status)} />;
const renderProgress = (row: BroadcastRow) => <BroadcastProgress row={row} />;
/** A number the server works out per row, so it can be neither sorted nor filtered. */
const counted = (field: keyof BroadcastRow, headerName: string): DuncitColumn<BroadcastRow> => ({
  field,
  headerName,
  type: 'number',
  width: 120,
  sortable: false,
  filterable: false,
});

export function buildBroadcastColumns(t: Translate): DuncitColumn<BroadcastRow>[] {
  return [
    { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 200 },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      type: 'enum',
      options: STATUSES.map((value) => ({ value, label: t(waBroadcastStatusView(value).labelKey) })),
      width: 130,
      cellRenderer: renderStatus,
      valueGetter: (row) => t(waBroadcastStatusView(row.status).labelKey),
    },
    {
      field: 'kind',
      headerName: t('shell.common.type'),
      type: 'enum',
      options: KINDS.map((value) => ({ value, label: t(waKindKey(value)) })),
      sortable: false,
      width: 120,
      valueGetter: (row) => t(waKindKey(row.kind)),
    },
    { field: 'sent', headerName: t('crmWaLeads.broadcast.progress'), type: 'number', minWidth: 200, cellRenderer: renderProgress },
    counted('failed', t('crmWaLeads.broadcast.failed')),
    counted('skipped', t('crmWaLeads.broadcast.skipped')),
    counted('replied', t('crmWaLeads.broadcast.replied')),
    counted('days_left', t('crmWaLeads.broadcast.daysLeft')),
    dateColumn<BroadcastRow>({ field: 'next_send_at', headerName: t('crmWaLeads.broadcast.nextSend'), hide: false, sortable: false, filterable: false }),
    {
      field: 'created_by_name',
      headerName: t('crmWaLeads.broadcast.createdBy'),
      type: 'text',
      width: 160,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.created_by_name || EM_DASH,
    },
    dateColumn<BroadcastRow>({ headerName: t('shell.common.created'), hide: false }),
  ];
}

/** Every bulk send, newest first, read again while one is going out. */
export default function BroadcastsTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refetchRef = useRef<(() => void) | null>(null);
  const [running, setRunning] = useState(false);
  const readPage = useWaTableFetch<BroadcastRow>(WA_BROADCASTS, 'waBroadcasts');
  const columns = useMemo(() => buildBroadcastColumns(t), [t]);

  const fetchRows = useMemo<TableFetch<BroadcastRow>>(
    () => async (q) => {
      const page = await readPage(q);
      setRunning(page.rows.some((row) => row.status === 'RUNNING'));
      return page;
    },
    [readPage],
  );

  useEffect(() => {
    if (!running) return undefined;
    const timer = globalThis.setInterval(() => refetchRef.current?.(), WA_OPS_POLL_MS);
    return () => globalThis.clearInterval(timer);
  }, [running]);

  return (
    <Stack spacing={1.5} data-testid="wa-broadcasts-tab">
      <Alert severity="info">{t('crmWaLeads.broadcast.howTo')}</Alert>
      <DuncitTable<BroadcastRow>
        ariaLabel={t('crmWaLeads.page.tabBroadcasts')}
        tableId="crm-wa-broadcasts"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => navigate(`/user-leads/broadcasts/${row.id}`)}
        refetchRef={refetchRef}
        emptyText={t('crmWaLeads.broadcast.empty')}
        searchPlaceholder={t('crmWaLeads.broadcast.search')}
        defaultSort={NEWEST_FIRST}
      />
    </Stack>
  );
}
