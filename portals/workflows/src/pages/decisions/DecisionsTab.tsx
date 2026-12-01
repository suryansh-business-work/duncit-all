import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { DECISIONS_TABLE } from '../../graphql/operations';
import { formatRate } from '../../lib/format';
import { DECISION_KIND_KEYS, MAKER_KEYS, optionsFrom, VERDICT_COLORS, VERDICT_KEYS } from '../../lib/labels';
import type { Decision } from '../../lib/types';
import DecisionDrawer from './DecisionDrawer';

const getRowId = (row: Decision) => row.id;

function useColumns(): DuncitColumn<Decision>[] {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return useMemo(
    () => [
      { field: 'question', headerName: t('workflows.decisions.colQuestion'), type: 'text', flex: 1, minWidth: 260, sortable: false, filterable: false },
      { field: 'choice_label', headerName: t('workflows.decisions.colChoice'), type: 'text', width: 200, filterable: false, valueGetter: (row) => row.choice_label || row.choice },
      { field: 'confidence', headerName: t('workflows.decisions.colSure'), type: 'number', width: 110, valueGetter: (row) => formatRate(row.confidence, t) },
      { field: 'kind', headerName: t('workflows.approvals.colKind'), type: 'enum', options: optionsFrom(DECISION_KIND_KEYS, t), width: 130, sortable: false, valueGetter: (row) => t(DECISION_KIND_KEYS[row.kind]) },
      { field: 'made_by', headerName: t('workflows.decisions.colBy'), type: 'enum', options: optionsFrom(MAKER_KEYS, t), width: 140, sortable: false, valueGetter: (row) => t(MAKER_KEYS[row.made_by] ?? row.made_by) },
      {
        field: 'verdict',
        headerName: t('workflows.decisions.colVerdict'),
        type: 'enum',
        options: optionsFrom(VERDICT_KEYS, t),
        width: 130,
        valueGetter: (row) => t(VERDICT_KEYS[row.verdict]),
        cellRenderer: (row) => <StatusChip status={row.verdict} colorMap={VERDICT_COLORS} label={t(VERDICT_KEYS[row.verdict])} />,
      },
      { field: 'workflow_name', headerName: t('workflows.decisions.colWorkflow'), type: 'text', width: 180, filterable: false },
      { field: 'created_at', headerName: t('workflows.decisions.colWhen'), type: 'date', width: 180, valueGetter: (row) => formatDateTime(new Date(row.created_at)) },
    ],
    [t, formatDateTime]
  );
}

/** Every choice AI made by itself. A row opens why, and whether it was right. */
export default function DecisionsTab() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [open, setOpen] = useState<Decision | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<Decision>(client, DECISIONS_TABLE, 'workflowDecisionsTable');
  const columns = useColumns();
  const reviewed = () => {
    setOpen(null);
    refetchRef.current?.();
  };
  return (
    <>
      <DuncitTable<Decision>
        tableId="workflows-decisions"
        ariaLabel={t('workflows.decisions.tableLabel')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setOpen}
        refetchRef={refetchRef}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('workflows.decisions.search')}
        emptyText={t('workflows.decisions.empty')}
      />
      {open ? <DecisionDrawer decision={open} onClose={() => setOpen(null)} onReviewed={reviewed} /> : null}
    </>
  );
}
