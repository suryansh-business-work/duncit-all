import { useMemo } from 'react';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { clientTableFetch, DuncitTable, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { DiagnosticsView } from '../queries';
import { flagLabel, STATE_COLORS, stateLabel } from '../shared';

type Account = DiagnosticsView['accounts'][number];
type Webhook = DiagnosticsView['webhooks'][number];
export interface AccountRow extends Account {
  webhook: Webhook | null;
}

const searchOf = (row: AccountRow) => [row.id, row.name, row.phone, row.status].filter(Boolean).join(' ');
const rowId = (row: AccountRow) => row.id;

/** Every linked account, its status and the state of Duncit's webhook on it. */
export default function AccountsTable({ diagnostics }: Readonly<{ diagnostics: DiagnosticsView }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const rows = useMemo<AccountRow[]>(
    () => diagnostics.accounts.map((account) => ({ ...account, webhook: diagnostics.webhooks.find((hook) => hook.account_id === account.id) ?? null })),
    [diagnostics]
  );
  const columns = useMemo<DuncitColumn<AccountRow>[]>(
    () => [
      { field: 'name', headerName: t('openwa.dashboard.colName'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.name ?? row.id },
      { field: 'phone', headerName: t('openwa.dashboard.colPhone'), type: 'text', width: 160, valueGetter: (row) => row.phone ?? '' },
      { field: 'status', headerName: t('openwa.dashboard.colStatus'), type: 'text', width: 150, valueGetter: (row) => row.status, cellRenderer: (row) => <StatusChip size="small" status={row.status} colorMap={STATE_COLORS} fallbackColor="warning" /> },
      { field: 'is_primary', headerName: t('openwa.dashboard.colPrimary'), type: 'text', width: 110, filterable: false, valueGetter: (row) => flagLabel(row.is_primary, t) },
      { field: 'blocked', headerName: t('openwa.dashboard.colBlocked'), type: 'text', width: 110, filterable: false, valueGetter: (row) => flagLabel(row.blocked, t) },
      {
        field: 'webhook.status', headerName: t('openwa.dashboard.colWebhook'), type: 'text', width: 170, valueGetter: (row) => stateLabel(row.webhook?.status, t) || t('openwa.none'),
        cellRenderer: (row) => (row.webhook ? <StatusChip size="small" status={row.webhook.status} label={stateLabel(row.webhook.status, t)} colorMap={STATE_COLORS} fallbackColor="error" /> : t('openwa.none')),
      },
      { field: 'webhook.active', headerName: t('openwa.dashboard.colActive'), type: 'text', width: 110, filterable: false, valueGetter: (row) => flagLabel(row.webhook?.active, t) },
      { field: 'webhook.last_triggered_at', headerName: t('openwa.dashboard.colLastTriggered'), type: 'text', width: 180, filterable: false, valueGetter: (row) => (row.webhook?.last_triggered_at ? formatDateTime(row.webhook.last_triggered_at) : '') },
      { field: 'webhook.message', headerName: t('openwa.dashboard.colMessage'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => row.webhook?.message ?? '' },
    ],
    [t, formatDateTime]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<AccountRow>
      ariaLabel={t('openwa.dashboard.accountsTitle')}
      tableId="tech-openwa-accounts"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('openwa.dashboard.noAccounts')}
      searchPlaceholder={t('openwa.dashboard.searchAccounts')}
    />
  );
}
