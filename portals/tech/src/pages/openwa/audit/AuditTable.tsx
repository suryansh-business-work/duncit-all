import { useMemo, type RefObject } from 'react';
import type { OpenWaAuditFilter } from '@duncit/gql-types';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitTable, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { usePagedFetch } from '../components/usePagedFetch';
import { OPENWA_AUDIT, type AuditRow } from '../queries';
import { accessLabel, STATE_COLORS, stateLabel, verificationLabel, viaLabel } from '../shared';

const pick = (data: { openwaAuditLog: { items: AuditRow[]; total: number } }) => data.openwaAuditLog;
const searchOf = (row: AuditRow) => [row.user_name, row.op, row.tool, row.chat_id, row.reason, row.input_summary, row.code].filter(Boolean).join(' ');
const rowId = (row: AuditRow) => row.id;
const NOT_SORTED = { sortable: false, filterable: false } as const;

/** Every gateway call made through Duncit, newest first: who, how, what, and how it ended. */
export default function AuditTable({ filter, refetchRef }: Readonly<{ filter: OpenWaAuditFilter; refetchRef: RefObject<(() => void) | null> }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const fetchRows = usePagedFetch(OPENWA_AUDIT, pick, filter, searchOf);
  const columns = useMemo<DuncitColumn<AuditRow>[]>(
    () => [
      { field: 'at', headerName: t('openwa.audit.at'), type: 'text', width: 180, ...NOT_SORTED, valueGetter: (row) => formatDateTime(row.at) },
      { field: 'user_name', headerName: t('openwa.audit.user'), type: 'text', width: 200, ...NOT_SORTED, valueGetter: (row) => row.user_name },
      { field: 'via', headerName: t('openwa.audit.via'), type: 'text', width: 110, ...NOT_SORTED, valueGetter: (row) => viaLabel(row.via, t) },
      { field: 'op', headerName: t('openwa.audit.op'), type: 'text', width: 260, ...NOT_SORTED, valueGetter: (row) => row.op },
      { field: 'tool', headerName: t('openwa.audit.tool'), type: 'text', width: 220, ...NOT_SORTED, hide: true, valueGetter: (row) => row.tool ?? '' },
      { field: 'access', headerName: t('openwa.audit.access'), type: 'text', width: 120, ...NOT_SORTED, valueGetter: (row) => accessLabel(row.access, t) },
      { field: 'account_id', headerName: t('openwa.filters.account'), type: 'text', width: 130, ...NOT_SORTED, valueGetter: (row) => row.account_id ?? '' },
      { field: 'chat_id', headerName: t('openwa.filters.chat'), type: 'text', width: 200, ...NOT_SORTED, valueGetter: (row) => row.chat_id ?? '' },
      {
        field: 'outcome', headerName: t('openwa.audit.outcome'), type: 'text', width: 130, ...NOT_SORTED, valueGetter: (row) => stateLabel(row.outcome, t),
        cellRenderer: (row) => <StatusChip size="small" status={row.outcome} label={stateLabel(row.outcome, t)} colorMap={STATE_COLORS} />,
      },
      { field: 'code', headerName: t('openwa.audit.code'), type: 'text', width: 160, ...NOT_SORTED, valueGetter: (row) => [row.code, row.http_status].filter((part) => part != null).join(' · ') },
      { field: 'verification', headerName: t('openwa.audit.verification'), type: 'text', width: 170, ...NOT_SORTED, valueGetter: (row) => verificationLabel(row.verification, t) },
      { field: 'reason', headerName: t('openwa.audit.reason'), type: 'text', flex: 1, minWidth: 200, ...NOT_SORTED, valueGetter: (row) => row.reason },
      { field: 'input_summary', headerName: t('openwa.audit.input'), type: 'text', flex: 1, minWidth: 220, ...NOT_SORTED, valueGetter: (row) => row.input_summary },
      { field: 'duration_ms', headerName: t('openwa.audit.duration'), type: 'number', width: 110, ...NOT_SORTED, valueGetter: (row) => t('openwa.milliseconds', { vars: { count: row.duration_ms } }) },
    ],
    [t, formatDateTime]
  );
  return (
    <DuncitTable<AuditRow>
      ariaLabel={t('openwa.audit.title')}
      tableId="tech-openwa-audit"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('openwa.audit.empty')}
      searchPlaceholder={t('openwa.filters.searchPage')}
      refetchRef={refetchRef}
      defaultPageSize={50}
    />
  );
}
