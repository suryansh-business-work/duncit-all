import { Alert, Chip, Stack, Typography } from '@mui/material';
import CurrencyExchangeIcon from '@mui/icons-material/CurrencyExchange';
import { useQuery } from '@apollo/client/react';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import TablePageHeader from '../../../components/TablePageHeader';
import { useTableRows } from '../../../lib/useTableRows';
import PayoutConversionsTable from './PayoutConversionsTable';
import {
  COIN_PAYOUT_CONVERSION_STATS,
  COIN_PAYOUT_CONVERSIONS_TABLE,
  type PayoutConversionRow,
  type PayoutConversionStats,
} from './queries';

/**
 * Loyalty › Duncit Coin › Payout Conversions — the coins Duncit turned into pod
 * payouts. Coins are Duncit's to pay for: at completion every coin the attended
 * bookings spent counts as money, so the host and the venue are paid in full.
 */
export default function PayoutConversionsPage() {
  const { t } = useTranslation();
  const { total, fetchRows } = useTableRows<PayoutConversionRow>(COIN_PAYOUT_CONVERSIONS_TABLE, 'coinPayoutConversionsTable');
  const stats = useQuery<{ coinPayoutConversionStats: PayoutConversionStats }>(COIN_PAYOUT_CONVERSION_STATS, {
    fetchPolicy: 'cache-and-network',
  });
  const data = stats.data?.coinPayoutConversionStats;
  const symbol = data?.currency_symbol ?? '';
  const money = (value: number) => formatMoney(value, { symbol, decimals: 2 });

  return (
    <Stack spacing={2.5}>
      <TablePageHeader icon={<CurrencyExchangeIcon color="primary" />} title={t('shell.nav.payoutConversions')} total={total} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('loyalty.coin.conversionsSubtitle', { vars: { symbol } })}
      </Typography>
      {stats.error && <Alert severity="error">{t('loyalty.common.loadError')}</Alert>}
      {data && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} data-testid="payout-conversion-totals">
          <Chip
            color="success"
            variant="outlined"
            label={`${t('loyalty.coin.conversionsPaid')}: ${money(data.converted_paid)} · ${t('loyalty.coin.conversionsPods', { vars: { n: data.pods_paid } })}`}
          />
          <Chip
            color="warning"
            variant="outlined"
            label={`${t('loyalty.coin.conversionsPending')}: ${money(data.converted_pending)} · ${t('loyalty.coin.conversionsPods', { vars: { n: data.pods_pending } })}`}
          />
        </Stack>
      )}
      <PayoutConversionsTable fetchRows={fetchRows} symbol={symbol} />
    </Stack>
  );
}
