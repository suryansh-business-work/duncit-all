import { useMemo } from 'react';
import { Chip } from '@mui/material';
import { DuncitTable, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useDateFormat, useTranslation, type DateFormatter, type Translator } from '@duncit/app-settings';
import { audienceLabel } from './labels';
import type { TimedOffer } from './queries';

interface Props {
  fetchRows: TableFetch<TimedOffer>;
  onRowClick: (row: TimedOffer) => void;
}

const getRowId = (row: TimedOffer) => row.id;

const buildColumns = (t: Translator['t'], formatDateTime: DateFormatter['formatDateTime']): DuncitColumn<TimedOffer>[] => [
  { field: 'title', headerName: t('loyalty.offerNotifications.colTitle'), flex: 1, minWidth: 220, type: 'text', valueGetter: (row) => row.title },
  { field: 'code', headerName: t('loyalty.offerNotifications.colCode'), minWidth: 140, type: 'text', valueGetter: (row) => row.code },
  {
    field: 'discount_pct',
    headerName: t('loyalty.offerNotifications.colDiscount'),
    minWidth: 130,
    type: 'number',
    valueGetter: (row) => t('loyalty.offerNotifications.percent', { vars: { pct: row.discount_pct } }),
  },
  {
    field: 'audience',
    headerName: t('loyalty.offerNotifications.colAudience'),
    minWidth: 150,
    type: 'text',
    sortable: false,
    filterable: false,
    valueGetter: (row) => audienceLabel(row.audience, t),
  },
  dateColumn<TimedOffer>({ field: 'sent_at', headerName: t('loyalty.offerNotifications.colSent'), minWidth: 170, hide: false, formatDate: formatDateTime }),
  dateColumn<TimedOffer>({ field: 'expires_at', headerName: t('loyalty.offerNotifications.colEnds'), minWidth: 170, hide: false, formatDate: formatDateTime }),
  {
    field: 'is_running',
    headerName: t('loyalty.offerNotifications.colStatus'),
    minWidth: 120,
    type: 'text',
    sortable: false,
    filterable: false,
    cellRenderer: (row) => (
      <Chip
        size="small"
        color={row.is_running ? 'success' : 'default'}
        label={t(row.is_running ? 'loyalty.offerNotifications.running' : 'loyalty.offerNotifications.ended')}
      />
    ),
  },
  {
    field: 'recipient_count',
    headerName: t('loyalty.offerNotifications.colMembers'),
    minWidth: 120,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) => row.recipient_count,
  },
  {
    field: 'delivered_count',
    headerName: t('loyalty.offerNotifications.colDelivered'),
    minWidth: 130,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) => row.delivered_count,
  },
  { field: 'used_count', headerName: t('loyalty.offerNotifications.colUsed'), minWidth: 100, type: 'number', valueGetter: (row) => row.used_count },
];

/** The offers that were sent, newest first; a row opens its coupon. */
export default function OfferNotificationsTable({ fetchRows, onRowClick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo(() => buildColumns(t, formatDateTime), [t, formatDateTime]);
  return (
    <DuncitTable
      tableId="loyalty-offer-notifications"
      columns={columns}
      fetchRows={fetchRows}
      onRowClick={onRowClick}
      getRowId={getRowId}
      emptyText={t('loyalty.offerNotifications.empty')}
      defaultSort={{ field: 'sent_at', dir: 'desc' }}
      defaultPageSize={10}
      searchPlaceholder={t('loyalty.offerNotifications.search')}
    />
  );
}
