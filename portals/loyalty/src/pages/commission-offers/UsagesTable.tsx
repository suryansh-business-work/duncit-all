import { useMemo } from 'react';
import { DuncitTable, EM_DASH, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { formatMoney } from '@duncit/utils';
import { useDateFormat, useTranslation, type DateFormatter, type Translator } from '@duncit/app-settings';
import { UsageChip, discountLabel, kindLabels, kindOptions, usageOptions } from './labels';
import type { OfferUsage } from './queries';

interface Props {
  /** Saved column layouts are keyed on it. */
  tableId: string;
  fetchRows: TableFetch<OfferUsage>;
  symbol: string;
  /** The campaign column, left out on a campaign's own page. */
  showOffer: boolean;
}

const getRowId = (row: OfferUsage) => row.id;

/** A figure that only exists once the pod settled. */
const settledMoney = (row: OfferUsage, value: number, symbol: string): string =>
  row.status === 'REDEEMED' ? formatMoney(value, { symbol, decimals: 2 }) : EM_DASH;

const buildColumns = (
  t: Translator['t'],
  formatDateTime: DateFormatter['formatDateTime'],
  symbol: string,
  showOffer: boolean
): DuncitColumn<OfferUsage>[] => [
  { field: 'pod_title', headerName: t('loyalty.commissionOffers.colPod'), flex: 1, minWidth: 200, type: 'text', valueGetter: (row) => row.pod_title || EM_DASH },
  ...(showOffer
    ? [
        {
          field: 'offer_name',
          headerName: t('loyalty.commissionOffers.colOffer'),
          minWidth: 180,
          type: 'text',
          sortable: false,
          filterable: false,
          valueGetter: (row: OfferUsage) => row.offer_name || EM_DASH,
        } satisfies DuncitColumn<OfferUsage>,
      ]
    : []),
  {
    field: 'kind',
    headerName: t('loyalty.commissionOffers.colGivenTo'),
    minWidth: 200,
    type: 'enum',
    options: kindOptions(t),
    valueGetter: (row) => `${kindLabels(t)[row.kind]} · ${row.venue_name || row.name || row.user_id}`,
  },
  {
    field: 'discount_pct',
    headerName: t('loyalty.commissionOffers.colDiscount'),
    minWidth: 140,
    type: 'number',
    valueGetter: (row) => discountLabel(row.discount_pct, t),
  },
  {
    field: 'status',
    headerName: t('loyalty.commissionOffers.colStatus'),
    minWidth: 140,
    type: 'enum',
    options: usageOptions(t),
    cellRenderer: (row) => <UsageChip status={row.status} t={t} />,
  },
  {
    field: 'pod_revenue',
    headerName: t('loyalty.commissionOffers.colRevenue'),
    minWidth: 140,
    type: 'number',
    valueGetter: (row) => settledMoney(row, row.pod_revenue, symbol),
  },
  {
    field: 'host_receives',
    headerName: t('loyalty.commissionOffers.colHostEarned'),
    minWidth: 140,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) => settledMoney(row, row.host_receives, symbol),
  },
  {
    field: 'venue_receives',
    headerName: t('loyalty.commissionOffers.colVenueEarned'),
    minWidth: 140,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) => settledMoney(row, row.venue_receives, symbol),
  },
  {
    field: 'waived_duncit',
    headerName: t('loyalty.commissionOffers.colWaived'),
    minWidth: 160,
    type: 'number',
    valueGetter: (row) => settledMoney(row, row.waived_duncit, symbol),
  },
  dateColumn<OfferUsage>({ field: 'reserved_at', headerName: t('loyalty.commissionOffers.colCreated'), minWidth: 170, hide: false, formatDate: formatDateTime }),
  dateColumn<OfferUsage>({ field: 'settled_at', headerName: t('loyalty.commissionOffers.colSettled'), minWidth: 170, hide: false, formatDate: formatDateTime }),
];

/** The pods that used an offer, and what each cost Duncit once it settled. */
export default function UsagesTable({ tableId, fetchRows, symbol, showOffer }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo(() => buildColumns(t, formatDateTime, symbol, showOffer), [t, formatDateTime, symbol, showOffer]);
  return (
    <DuncitTable
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('loyalty.commissionOffers.usageEmpty')}
      defaultSort={{ field: 'reserved_at', dir: 'desc' }}
      defaultPageSize={10}
      searchPlaceholder={t('loyalty.commissionOffers.usageSearch')}
    />
  );
}
