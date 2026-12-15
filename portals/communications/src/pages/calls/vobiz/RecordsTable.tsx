import { useCallback, useMemo, type MutableRefObject } from 'react';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, dateColumn, EM_DASH, type DuncitColumn, type TableFetch } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { crmFormatDuration } from '@duncit/utils';
import { costText, orDash } from '../labels';
import type { VobizRecordRow } from '../queries';

interface Props {
  fetchRows: TableFetch<VobizRecordRow>;
  refetchRef: MutableRefObject<(() => void) | null>;
  onOpenCall: (record: VobizRecordRow) => void;
}

const getRowId = (row: VobizRecordRow) => row.uuid;

/** Vobiz can neither sort nor filter its records, so no column offers to. */
const fixed = { sortable: false, filterable: false } as const;

/** Vobiz's call records for the window, a page at a time as Vobiz serves them. */
export default function RecordsTable({ fetchRows, refetchRef, onOpenCall }: Readonly<Props>) {
  const { t } = useTranslation();
  // A record that is one of our calls opens it; any other row has nothing to open.
  const onRowClick = useCallback((row: VobizRecordRow) => {
    if (row.log_id) onOpenCall(row);
  }, [onOpenCall]);
  const columns = useMemo<DuncitColumn<VobizRecordRow>[]>(
    () => [
      dateColumn<VobizRecordRow>({
        field: 'started_at',
        headerName: t('tech.calls.colStarted'),
        hide: false,
        width: 175,
        formatDate: formatDateTime,
        ...fixed,
      }),
      { field: 'from', headerName: t('tech.calls.colFrom'), width: 150, type: 'text', ...fixed, valueGetter: (row) => row.from },
      { field: 'to', headerName: t('tech.calls.colTo'), width: 150, type: 'text', ...fixed, valueGetter: (row) => row.to },
      { field: 'direction', headerName: t('tech.calls.colDirection'), width: 110, type: 'text', ...fixed, valueGetter: (row) => orDash(row.direction) },
      { field: 'duration', headerName: t('tech.calls.colDuration'), width: 100, type: 'number', ...fixed, valueGetter: (row) => crmFormatDuration(row.duration) },
      { field: 'billsec', headerName: t('tech.calls.colBillsec'), width: 100, type: 'number', ...fixed, valueGetter: (row) => crmFormatDuration(row.billsec) },
      { field: 'total_cost', headerName: t('tech.calls.colCost'), width: 120, type: 'number', ...fixed, valueGetter: (row) => costText(row.total_cost, row.currency) },
      { field: 'hangup_cause', headerName: t('tech.calls.colHangup'), minWidth: 170, flex: 1, type: 'text', ...fixed, valueGetter: (row) => orDash(row.hangup_cause) },
      {
        field: 'log_id',
        headerName: t('tech.calls.colCrmCall'),
        width: 140,
        type: 'actions',
        cellRenderer: (row) =>
          row.log_id ? (
            <DuncitButton size="small" onClick={() => onOpenCall(row)} aria-label={t('tech.calls.openCallFor', { vars: { id: row.uuid } })}>
              {t('tech.calls.openCall')}
            </DuncitButton>
          ) : (
            EM_DASH
          ),
      },
    ],
    [t, onOpenCall]
  );

  return (
    <DuncitTable<VobizRecordRow>
      tableId="communications-vobiz-records"
      ariaLabel={t('tech.calls.recordsTitle')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      refetchRef={refetchRef}
      onRowClick={onRowClick}
      emptyText={t('tech.calls.noRecords')}
      searchPlaceholder={t('tech.calls.searchRecords')}
    />
  );
}
