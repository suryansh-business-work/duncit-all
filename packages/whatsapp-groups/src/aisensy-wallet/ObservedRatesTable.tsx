import { useMemo } from 'react';
import { DuncitTable, EM_DASH, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { categoryLabel, changeOf, savedPrice } from './copy';
import { useTranslation, type T } from './i18n';
import type { ObservedRate, SavedRates } from './queries';
import { useWalletNumbers, type WalletNumbers } from './useWalletNumbers';

const getRowId = (row: ObservedRate) => row.category;

interface Args {
  t: T;
  numbers: WalletNumbers;
  rates: SavedRates;
}

/** How far the bill is from what is saved, as a share of what is saved. */
function driftText(numbers: WalletNumbers, rates: SavedRates, { category, per_message }: ObservedRate): string {
  const saved = savedPrice(category, rates);
  const drift = saved === null ? null : changeOf(per_message, saved);
  return drift !== null && drift > 0 ? `+${numbers.percent(drift)}` : numbers.percent(drift);
}

function columnsOf({ t, numbers, rates }: Args): DuncitColumn<ObservedRate>[] {
  const figure = (field: keyof ObservedRate, headerName: string, show: (row: ObservedRate) => string, width = 150): DuncitColumn<ObservedRate> => ({ field, headerName, type: 'number', width, valueGetter: show });
  return [
    { field: 'category', headerName: t('marketing.whatsappCampaigns.category'), type: 'text', flex: 1, minWidth: 150, valueGetter: (row) => categoryLabel(t, row.category) },
    figure('messages', t('marketing.campaigns.whatsapp.bills.messages'), (row) => numbers.count(row.messages)),
    figure('spent', t('marketing.whatsappCampaigns.spent'), (row) => numbers.amount(row.spent)),
    figure('per_message', t('marketing.campaigns.whatsapp.bills.billed'), (row) => numbers.price(row.per_message), 200),
    {
      field: 'saved',
      headerName: t('marketing.campaigns.whatsapp.bills.saved'),
      type: 'number',
      width: 150,
      sortable: false,
      filterable: false,
      valueGetter: (row) => {
        const saved = savedPrice(row.category, rates);
        return saved === null ? EM_DASH : numbers.price(saved);
      },
    },
    { field: 'drift', headerName: t('marketing.campaigns.whatsapp.bills.drift'), type: 'number', width: 130, sortable: false, filterable: false, valueGetter: (row) => driftText(numbers, rates, row) },
  ];
}

export interface ObservedRatesTableProps {
  rows: readonly ObservedRate[];
  rates: SavedRates;
}

/** What each kind of message was really billed at, beside what is saved. */
export default function ObservedRatesTable({ rows, rates }: Readonly<ObservedRatesTableProps>) {
  const { t } = useTranslation();
  const numbers = useWalletNumbers(rates.currency_symbol);
  const columns = useMemo(() => columnsOf({ t, numbers, rates }), [numbers, rates, t]);
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => categoryLabel(t, row.category), columns), [columns, rows, t]);
  return (
    <DuncitTable<ObservedRate>
      ariaLabel={t('marketing.campaigns.whatsapp.bills.title')}
      tableId="aisensy-wallet-bills"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.campaigns.whatsapp.bills.empty')}
      defaultSort={{ field: 'spent', dir: 'desc' }}
    />
  );
}
