import { useMemo } from 'react';
import { DuncitTable, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { formatMoney } from '@duncit/utils';
import { useDateFormat, useTranslation, type DateFormatter, type Translator } from '@duncit/app-settings';
import { coinCount } from '../duncit-coin/queries';
import { StateChip, discountLabel, statusOptions } from './labels';
import type { CommissionOffer } from './queries';

interface Props {
  fetchRows: TableFetch<CommissionOffer>;
  symbol: string;
  onRowClick: (row: CommissionOffer) => void;
}

const getRowId = (row: CommissionOffer) => row.id;

const buildColumns = (
  t: Translator['t'],
  formatDateTime: DateFormatter['formatDateTime'],
  symbol: string
): DuncitColumn<CommissionOffer>[] => [
  { field: 'name', headerName: t('loyalty.commissionOffers.colName'), flex: 1, minWidth: 220, type: 'text', valueGetter: (row) => row.name },
  {
    field: 'status',
    headerName: t('loyalty.commissionOffers.colState'),
    minWidth: 130,
    type: 'enum',
    options: statusOptions(t),
    cellRenderer: (row) => <StateChip state={row.state} t={t} />,
  },
  {
    field: 'discount_pct',
    headerName: t('loyalty.commissionOffers.colDiscount'),
    minWidth: 150,
    type: 'number',
    valueGetter: (row) => discountLabel(row.discount_pct, t),
  },
  { field: 'pods_per_member', headerName: t('loyalty.commissionOffers.colPods'), minWidth: 140, type: 'number', valueGetter: (row) => row.pods_per_member },
  dateColumn<CommissionOffer>({ field: 'starts_at', headerName: t('loyalty.commissionOffers.colStarts'), minWidth: 170, hide: false, formatDate: formatDateTime }),
  dateColumn<CommissionOffer>({ field: 'ends_at', headerName: t('loyalty.commissionOffers.colEnds'), minWidth: 170, hide: false, formatDate: formatDateTime }),
  {
    field: 'members_count',
    headerName: t('loyalty.commissionOffers.colMembers'),
    minWidth: 150,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) =>
      t('loyalty.commissionOffers.usedOfMembers', {
        vars: { used: coinCount(row.members_used_count), members: coinCount(row.members_count) },
      }),
  },
  {
    field: 'pods_count',
    headerName: t('loyalty.commissionOffers.colPodsUsed'),
    minWidth: 110,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) => coinCount(row.pods_count),
  },
  {
    field: 'waived_total',
    headerName: t('loyalty.commissionOffers.colWaived'),
    minWidth: 160,
    type: 'number',
    sortable: false,
    filterable: false,
    valueGetter: (row) => formatMoney(row.waived_total, { symbol, decimals: 2 }),
  },
];

/** Every commission offer campaign, newest first; a row opens it. */
export default function OffersTable({ fetchRows, symbol, onRowClick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo(() => buildColumns(t, formatDateTime, symbol), [t, formatDateTime, symbol]);
  return (
    <DuncitTable
      tableId="loyalty-commission-offers"
      columns={columns}
      fetchRows={fetchRows}
      onRowClick={onRowClick}
      getRowId={getRowId}
      emptyText={t('loyalty.commissionOffers.empty')}
      defaultSort={{ field: 'starts_at', dir: 'desc' }}
      defaultPageSize={10}
      searchPlaceholder={t('loyalty.commissionOffers.search')}
    />
  );
}
