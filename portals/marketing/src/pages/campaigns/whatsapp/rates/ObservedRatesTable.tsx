import { useMemo } from 'react';
import { DuncitTable, EM_DASH, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import { changeOf, useCampaignNumbers, type CampaignNumbers } from '../../rates';
import { useMoney, type Money } from '../cost/useMoney';
import type { WhatsappObservedRate, WhatsappRates } from '../queries';
import { categoryLabel } from '../whatsapp-copy';
import { savedPrice } from './rates-copy';

type Row = WhatsappObservedRate;

const getRowId = (row: Row) => row.category;

interface Args {
  t: T;
  numbers: CampaignNumbers;
  money: Money;
  rates: WhatsappRates;
}

/** How far the bill is from what is saved, as a share of what is saved. */
function driftText({ numbers, rates }: Pick<Args, 'numbers' | 'rates'>, { category, per_message }: Row): string {
  const saved = savedPrice(category, rates);
  const drift = saved === null ? null : changeOf(per_message, saved);
  return drift !== null && drift > 0 ? `+${numbers.percent(drift)}` : numbers.percent(drift);
}

function columnsOf({ t, numbers, money, rates }: Args): DuncitColumn<Row>[] {
  const figure = (field: keyof Row, headerName: string, show: (row: Row) => string, width = 150): DuncitColumn<Row> => ({ field, headerName, type: 'number', width, valueGetter: show });
  return [
    { field: 'category', headerName: t('marketing.whatsappCampaigns.category'), type: 'text', flex: 1, minWidth: 150, valueGetter: (row) => categoryLabel(t, row.category) },
    figure('messages', t('marketing.campaigns.whatsapp.bills.messages'), (row) => numbers.count(row.messages)),
    figure('spent', t('marketing.whatsappCampaigns.spent'), (row) => money.amount(row.spent)),
    figure('per_message', t('marketing.campaigns.whatsapp.bills.billed'), (row) => money.price(row.per_message), 200),
    {
      field: 'saved',
      headerName: t('marketing.campaigns.whatsapp.bills.saved'),
      type: 'number',
      width: 150,
      sortable: false,
      filterable: false,
      valueGetter: (row) => {
        const saved = savedPrice(row.category, rates);
        return saved === null ? EM_DASH : money.price(saved);
      },
    },
    { field: 'drift', headerName: t('marketing.campaigns.whatsapp.bills.drift'), type: 'number', width: 130, sortable: false, filterable: false, valueGetter: (row) => driftText({ numbers, rates }, row) },
  ];
}

interface Props {
  rows: readonly Row[];
  rates: WhatsappRates;
}

/** What each kind of message was really billed at, beside what is saved. */
export default function ObservedRatesTable({ rows, rates }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const money = useMoney(rates.currency_symbol);
  const columns = useMemo(() => columnsOf({ t, numbers, money, rates }), [money, numbers, rates, t]);
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => categoryLabel(t, row.category), columns), [columns, rows, t]);
  return (
    <DuncitTable<Row>
      ariaLabel={t('marketing.campaigns.whatsapp.bills.title')}
      tableId="marketing-whatsapp-bills"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.campaigns.whatsapp.bills.empty')}
      defaultSort={{ field: 'spent', dir: 'desc' }}
    />
  );
}
