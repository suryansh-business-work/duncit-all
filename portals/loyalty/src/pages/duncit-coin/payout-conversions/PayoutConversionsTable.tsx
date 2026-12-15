import { useMemo } from 'react';
import { Chip } from '@mui/material';
import { DuncitTable, EM_DASH, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { formatMoney } from '@duncit/utils';
import { useDateFormat, useTranslation, type DateFormatter, type Translator } from '@duncit/app-settings';
import type { PayoutConversionRow, PayoutStatus } from './queries';

type T = Translator['t'];

/** Literal keys per value — the localization gate greps for `t('…')`. */
export const payoutStatusLabels = (t: T): Record<PayoutStatus, string> => ({
  PENDING: t('loyalty.coin.statusPending'),
  APPROVED: t('loyalty.coin.statusApproved'),
  REJECTED: t('loyalty.coin.statusRejected'),
});

const STATUS_COLORS: Record<PayoutStatus, 'warning' | 'success' | 'error'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

const getRowId = (row: PayoutConversionRow) => row.id;

const buildColumns = (
  t: T,
  formatDateTime: DateFormatter['formatDateTime'],
  symbol: string
): DuncitColumn<PayoutConversionRow>[] => {
  const money = (value: number) => formatMoney(value, { symbol, decimals: 2 });
  const labels = payoutStatusLabels(t);
  return [
    { field: 'pod_title', headerName: t('loyalty.coin.colPod'), flex: 1, minWidth: 200, type: 'text', valueGetter: (row) => row.pod_title || EM_DASH },
    { field: 'host_name', headerName: t('loyalty.coin.colHost'), minWidth: 180, type: 'text', valueGetter: (row) => row.host_name || EM_DASH },
    { field: 'coins_converted', headerName: t('loyalty.coin.colCoinsConverted'), minWidth: 160, type: 'number', valueGetter: (row) => money(row.coins_converted) },
    {
      field: 'attended_total',
      headerName: t('loyalty.coin.colAttendedTotal'),
      minWidth: 150,
      type: 'number',
      sortable: false,
      filterable: false,
      valueGetter: (row) => money(row.attended_total),
    },
    { field: 'host_payout', headerName: t('loyalty.coin.colHostPayout'), minWidth: 150, type: 'number', valueGetter: (row) => money(row.host_payout) },
    {
      field: 'status',
      headerName: t('loyalty.coin.colStatus'),
      minWidth: 170,
      type: 'enum',
      options: Object.entries(labels).map(([value, label]) => ({ value, label })),
      cellRenderer: (row) => <Chip size="small" color={STATUS_COLORS[row.status]} label={labels[row.status]} />,
    },
    dateColumn<PayoutConversionRow>({ field: 'requested_at', headerName: t('loyalty.coin.colRequested'), minWidth: 170, hide: false, formatDate: formatDateTime }),
    dateColumn<PayoutConversionRow>({
      field: 'reviewed_at',
      headerName: t('loyalty.coin.colReviewed'),
      minWidth: 170,
      hide: false,
      sortable: false,
      filterable: false,
      formatDate: formatDateTime,
    }),
  ];
};

interface Props {
  fetchRows: TableFetch<PayoutConversionRow>;
  symbol: string;
}

/** The completed pods whose payout converted coins, and what Duncit funded on each. */
export default function PayoutConversionsTable({ fetchRows, symbol }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo(() => buildColumns(t, formatDateTime, symbol), [t, formatDateTime, symbol]);
  return (
    <DuncitTable
      tableId="loyalty-coin-payout-conversions"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('loyalty.coin.conversionsEmpty')}
      defaultSort={{ field: 'requested_at', dir: 'desc' }}
      defaultPageSize={10}
      searchPlaceholder={t('loyalty.coin.conversionsSearch')}
    />
  );
}
