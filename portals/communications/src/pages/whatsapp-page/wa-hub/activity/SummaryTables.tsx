import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { DuncitTable, clientTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { waMoney } from '../../helpers';
import { ACTION_LABEL, CHANNEL_LABEL, PROVIDER_LABEL, RECIPIENT_LABEL, labelOf } from '../labels';
import type { Activity } from '../queries';

type Tally = { total: number; sent: number; delivered: number; read: number; failed: number; skipped: number; pending: number };

const tallyColumns = <T extends Tally>(t: Translate): DuncitColumn<T>[] => [
  { field: 'total', headerName: t('marketing.waHub.col.total'), width: 100, type: 'number' },
  { field: 'sent', headerName: t('marketing.waHub.col.sent'), width: 100, type: 'number' },
  { field: 'delivered', headerName: t('marketing.waHub.col.delivered'), width: 110, type: 'number' },
  { field: 'read', headerName: t('marketing.waHub.col.read'), width: 90, type: 'number' },
  { field: 'failed', headerName: t('marketing.waHub.col.failed'), width: 100, type: 'number' },
  { field: 'skipped', headerName: t('marketing.waHub.col.skipped'), width: 110, type: 'number' },
  { field: 'pending', headerName: t('marketing.waHub.col.pending'), width: 100, type: 'number' },
];

type Channel = Activity['by_channel'][number];
type Recipient = Activity['by_recipient'][number];
type Failure = Activity['top_failures'][number];
type GroupAction = Activity['group_actions'][number];
type TopGroup = Activity['top_groups'][number];

interface TableProps<T> {
  id: string;
  title: string;
  rows: readonly T[];
  columns: DuncitColumn<T>[];
  rowId: (row: T) => string;
}

/** A summary row is matched on any of its values. */
const searchOf = (row: object): string => Object.values(row).join(' ');

/** A small table over rows already here, sortable and searchable like every portal table. */
function LocalTable<T extends object>({ id, title, rows, columns, rowId }: Readonly<TableProps<T>>) {
  const { t } = useTranslation();
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  return (
    <SectionCard title={title}>
      <Box data-testid={id}>
        <DuncitTable<T> ariaLabel={title} tableId={id} columns={columns} fetchRows={fetchRows} getRowId={rowId} emptyText={t('marketing.waHub.none')} />
      </Box>
    </SectionCard>
  );
}

const providerColumn = <T extends { provider: string }>(t: Translate): DuncitColumn<T> => ({
  field: 'provider',
  headerName: t('marketing.waHub.col.provider'),
  width: 200,
  type: 'text',
  valueGetter: (row) => labelOf(PROVIDER_LABEL, row.provider, t),
});

const countColumn = <T,>(field: string, header: string, width = 100): DuncitColumn<T> => ({ field, headerName: header, width, type: 'number' });

function columnsOf(t: Translate, currency: string) {
  const channel: DuncitColumn<Channel>[] = [
    providerColumn<Channel>(t),
    { field: 'channel', headerName: t('marketing.waHub.col.channel'), width: 180, type: 'text', valueGetter: (row) => labelOf(CHANNEL_LABEL, row.channel, t) },
    ...tallyColumns<Channel>(t),
    { field: 'cost', headerName: t('marketing.waHub.col.cost'), width: 110, type: 'number', valueGetter: (row) => waMoney(row.cost, currency) },
  ];
  const recipient: DuncitColumn<Recipient>[] = [
    { field: 'recipient_kind', headerName: t('marketing.waHub.col.recipient'), width: 140, type: 'text', valueGetter: (row) => labelOf(RECIPIENT_LABEL, row.recipient_kind, t) },
    ...tallyColumns<Recipient>(t),
  ];
  const failure: DuncitColumn<Failure>[] = [
    providerColumn<Failure>(t),
    { field: 'reason', headerName: t('marketing.waHub.col.reason'), flex: 1, minWidth: 240, type: 'text' },
    countColumn<Failure>('count', t('marketing.waHub.col.count')),
  ];
  const action: DuncitColumn<GroupAction>[] = [
    { field: 'action', headerName: t('marketing.waHub.col.action'), width: 200, type: 'text', valueGetter: (row) => labelOf(ACTION_LABEL, row.action, t) },
    countColumn<GroupAction>('count', t('marketing.waHub.col.count')),
    countColumn<GroupAction>('failed', t('marketing.waHub.col.failed')),
    countColumn<GroupAction>('people', t('marketing.waHub.col.people')),
  ];
  const group: DuncitColumn<TopGroup>[] = [
    { field: 'group_name', headerName: t('marketing.waHub.col.group'), flex: 1, minWidth: 200, type: 'text', valueGetter: (row) => row.group_name || row.group_jid },
    countColumn<TopGroup>('messages', t('marketing.waHub.col.messages'), 120),
    countColumn<TopGroup>('failed', t('marketing.waHub.col.failed')),
  ];
  return { channel, recipient, failure, action, group };
}

/** By provider, where it came from, people or groups, why things failed, what was done to groups, the busiest groups. */
export default function SummaryTables({ activity, currency }: Readonly<{ activity: Activity; currency: string }>) {
  const { t } = useTranslation();
  const cols = useMemo(() => columnsOf(t, currency), [t, currency]);
  return (
    <>
      <LocalTable<Channel> id="wa-hub-by-channel" title={t('marketing.waHub.byChannel')} rows={activity.by_channel} columns={cols.channel} rowId={(row) => `${row.provider}|${row.channel}`} />
      <LocalTable<Recipient> id="wa-hub-by-recipient" title={t('marketing.waHub.byRecipient')} rows={activity.by_recipient} columns={cols.recipient} rowId={(row) => row.recipient_kind} />
      <LocalTable<GroupAction> id="wa-hub-group-actions" title={t('marketing.waHub.groupActions')} rows={activity.group_actions} columns={cols.action} rowId={(row) => row.action} />
      <LocalTable<TopGroup> id="wa-hub-top-groups" title={t('marketing.waHub.topGroups')} rows={activity.top_groups} columns={cols.group} rowId={(row) => row.group_jid} />
      <LocalTable<Failure> id="wa-hub-failures" title={t('marketing.waHub.topFailures')} rows={activity.top_failures} columns={cols.failure} rowId={(row) => `${row.provider}|${row.reason}`} />
    </>
  );
}
