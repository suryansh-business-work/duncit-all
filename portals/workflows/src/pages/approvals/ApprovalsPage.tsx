import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, EM_DASH, useApolloTableFetch, type DuncitColumn, type TableFilterValue } from '@duncit/table';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader, StatusChip } from '@duncit/ui';
import { APPROVALS_TABLE } from '../../graphql/operations';
import { APPROVAL_KIND_KEYS, APPROVAL_STATUS_COLORS, APPROVAL_STATUS_KEYS, optionsFrom } from '../../lib/labels';
import type { Approval } from '../../lib/types';
import ApprovalDrawer from './ApprovalDrawer';

const getRowId = (row: Approval) => row.id;
const WAITING: TableFilterValue[] = [{ field: 'status', op: 'eq', value: 'PENDING' }];
const NONE: TableFilterValue[] = [];
const PREFIX = 'workflow-approvals';

function useColumns(): DuncitColumn<Approval>[] {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return useMemo(
    () => [
      { field: 'title', headerName: t('workflows.approvals.colTitle'), type: 'text', flex: 1, minWidth: 260, filterable: false },
      { field: 'workflow_name', headerName: t('workflows.approvals.colWorkflow'), type: 'text', width: 200, filterable: false },
      { field: 'kind', headerName: t('workflows.approvals.colKind'), type: 'enum', options: optionsFrom(APPROVAL_KIND_KEYS, t), width: 120, valueGetter: (row) => t(APPROVAL_KIND_KEYS[row.kind]) },
      {
        field: 'status',
        headerName: t('workflows.approvals.colStatus'),
        type: 'enum',
        options: optionsFrom(APPROVAL_STATUS_KEYS, t),
        width: 120,
        valueGetter: (row) => t(APPROVAL_STATUS_KEYS[row.status]),
        cellRenderer: (row) => <StatusChip status={row.status} colorMap={APPROVAL_STATUS_COLORS} label={t(APPROVAL_STATUS_KEYS[row.status])} />,
      },
      { field: 'created_at', headerName: t('workflows.approvals.colAsked'), type: 'date', width: 180, valueGetter: (row) => formatDateTime(new Date(row.created_at)) },
      { field: 'expires_at', headerName: t('workflows.approvals.colExpires'), type: 'date', width: 180, valueGetter: (row) => formatDateTime(new Date(row.expires_at)) },
      { field: 'decided_by_name', headerName: t('workflows.approvals.colBy'), type: 'text', width: 150, sortable: false, filterable: false, valueGetter: (row) => row.decided_by_name || EM_DASH },
    ],
    [t, formatDateTime]
  );
}

/** What runs may not do until a person says so. Route: /approvals */
export default function ApprovalsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [open, setOpen] = useState<Approval | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<Approval>(client, APPROVALS_TABLE, 'workflowApprovalsTable');
  const columns = useColumns();
  const items = useMemo(
    () => [
      { value: 'waiting' as const, label: t('workflows.approvals.waiting') },
      { value: 'all' as const, label: t('workflows.approvals.all') },
    ],
    [t]
  );
  const tabs = useTabParam<'waiting' | 'all'>({ items, fallback: 'waiting' });
  const answered = () => {
    setOpen(null);
    refetchRef.current?.();
  };
  return (
    <Stack spacing={2}>
      <PageHeader title={t('workflows.approvals.title')} subtitle={t('workflows.approvals.subtitle')} />
      <DuncitTabs {...tabs} idPrefix={PREFIX} searchable={false} />
      <div {...tabPanelProps(PREFIX, tabs.value)}>
        <DuncitTable<Approval>
          tableId="workflows-approvals"
          ariaLabel={t('workflows.approvals.tableLabel')}
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          onRowClick={setOpen}
          refetchRef={refetchRef}
          externalFilters={tabs.value === 'waiting' ? WAITING : NONE}
          defaultSort={{ field: 'created_at', dir: 'desc' }}
          searchPlaceholder={t('workflows.approvals.search')}
          emptyText={t('workflows.approvals.empty')}
        />
      </div>
      {open ? <ApprovalDrawer approval={open} onClose={() => setOpen(null)} onAnswered={answered} /> : null}
    </Stack>
  );
}
