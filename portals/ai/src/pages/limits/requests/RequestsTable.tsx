import { useMemo, type MutableRefObject } from 'react';
import { Chip } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { AI_REQUEST_STATUS_KEYS, aiLimitUsd } from '@duncit/utils';
import type { LimitRequest } from '../queries';
import { personColumn } from '../shared/columns';

const TONE = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'default' } as const;
const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
const getRowId = (row: LimitRequest) => row.id;

interface Props {
  fetchRows: TableFetch<LimitRequest>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onAnswer: (request: LimitRequest) => void;
}

export default function RequestsTable({ fetchRows, refetchRef, onAnswer }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<LimitRequest>[]>(
    () => [
      dateColumn<LimitRequest>({ field: 'created_at', headerName: t('ai.limits.requests.when'), width: 165, hide: false }),
      // The table sorts and filters stored fields only, and a person's name is read from their account.
      personColumn<LimitRequest>(t, (row) => ({ name: row.user_name, email: row.user_email }), { field: 'user_name', sortable: false, filterable: false }),
      { field: 'requested_usd', headerName: t('ai.limits.requests.asked'), width: 110, type: 'number', valueGetter: (row) => aiLimitUsd(row.requested_usd) },
      { field: 'reason', headerName: t('ai.limits.requests.reason'), flex: 1, minWidth: 220, type: 'text', sortable: false, filterable: false, valueGetter: (row) => row.reason },
      { field: 'app', headerName: t('ai.limits.requests.from'), width: 130, type: 'text', filterable: false, valueGetter: (row) => row.app_name },
      {
        field: 'status',
        headerName: t('ai.limits.people.state'),
        width: 120,
        type: 'enum',
        options: STATUSES.map((status) => ({ value: status, label: t(AI_REQUEST_STATUS_KEYS[status]) })),
        cellRenderer: (row) => <Chip size="small" color={TONE[row.status]} label={t(AI_REQUEST_STATUS_KEYS[row.status])} />,
        valueGetter: (row) => row.status,
      },
      { field: 'granted_usd', headerName: t('ai.limits.requests.given'), width: 110, type: 'number', valueGetter: (row) => (row.granted_usd === null ? '' : aiLimitUsd(row.granted_usd)) },
      { field: 'decided_by_name', headerName: t('ai.limits.requests.answeredBy'), width: 160, type: 'text', sortable: false, filterable: false, valueGetter: (row) => row.decided_by_name },
      {
        field: 'answer',
        headerName: '',
        width: 110,
        type: 'text',
        sortable: false,
        filterable: false,
        cellRenderer: (row) =>
          row.status === 'PENDING' ? (
            <DuncitButton size="small" variant="contained" onClick={() => onAnswer(row)} aria-label={t('ai.limits.requests.answerTitle', { vars: { name: row.user_name || row.user_email } })}>
              {t('ai.limits.requests.answer')}
            </DuncitButton>
          ) : null,
        valueGetter: () => '',
      },
    ],
    [onAnswer, t]
  );
  return (
    <DuncitTable<LimitRequest>
      ariaLabel={t('ai.limits.requests.title')}
      tableId="ai-limit-requests"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('ai.limits.requests.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('ai.limits.requests.search')}
      refetchRef={refetchRef}
    />
  );
}
