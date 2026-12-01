import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { aiTokens } from '@duncit/utils';
import type { SubscriptionPerson } from '../queries';
import { personColumn } from '../shared/columns';

const getRowId = (row: SubscriptionPerson) => row.id;
const searchOf = (row: SubscriptionPerson) => `${row.name} ${row.email} ${row.client_name}`;

/** Who used which AI app of their own, and how much passed through Duncit's tools. */
export default function SubscriptionsTable({ rows }: Readonly<{ rows: readonly SubscriptionPerson[] }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<SubscriptionPerson>[]>(
    () => [
      personColumn<SubscriptionPerson>(t, (row) => row),
      { field: 'client_name', headerName: t('ai.limits.subscriptions.app'), width: 160, type: 'text', valueGetter: (row) => row.client_name },
      { field: 'calls', headerName: t('ai.limits.subscriptions.requests'), width: 120, type: 'number', valueGetter: (row) => aiTokens(row.calls) },
      { field: 'failed_calls', headerName: t('ai.limits.subscriptions.failed'), width: 110, type: 'number', valueGetter: (row) => aiTokens(row.failed_calls) },
      { field: 'tools_used', headerName: t('ai.limits.subscriptions.tools'), width: 120, type: 'number', valueGetter: (row) => aiTokens(row.tools_used) },
      { field: 'estimated_tokens', headerName: t('ai.limits.subscriptions.size'), width: 150, type: 'number', valueGetter: (row) => aiTokens(row.estimated_tokens) },
      dateColumn<SubscriptionPerson>({ field: 'last_at', headerName: t('ai.limits.people.lastUsed'), width: 165, hide: false }),
    ],
    [t]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<SubscriptionPerson>
      ariaLabel={t('ai.limits.subscriptions.title')}
      tableId="ai-own-subscriptions"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('ai.limits.subscriptions.empty')}
      defaultSort={{ field: 'calls', dir: 'desc' }}
      searchPlaceholder={t('ai.limits.subscriptions.search')}
    />
  );
}
