import { Box, Stack, Typography } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import type { BookingPayment } from '../queries';
import { AMOUNT_SX } from '../../../utils/lineSx';
import RollingNumber from '../../../components/motion/RollingNumber';

function Line({ label, value, strong = false }: Readonly<{ label: string; value: string; strong?: boolean }>) {
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
      <Typography
        sx={{
          fontSize: 15,
          color: strong ? 'text.primary' : 'text.secondary',
          fontWeight: strong ? 700 : 500,
        }}
      >
        {label}
      </Typography>
      <Typography sx={{ ...AMOUNT_SX, fontSize: 15, fontWeight: 700 }}>
        {/* Only the paid total is strong: its digits roll. */}
        {strong ? <RollingNumber value={value} /> : value}
      </Typography>
    </Stack>
  );
}

/** What was taken off and what was paid, exactly as the payment recorded it —
 * no sum is worked out here. Native twin: PaymentCard. */
export default function PaymentCard({ payment }: Readonly<{ payment: BookingPayment }>) {
  const { t } = useTranslation();
  const money = (amount: number) => formatMoney(amount, { symbol: payment.currency_symbol });
  return (
    <Box
      data-testid="ph-payment"
      sx={{
        ...SURFACE_SX,
        borderRadius: `${radii.xl}px`,
        p: `${spacing.card}px`,
      }}
    >
      <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700, mb: `${spacing.md}px` }}>
        {t('mweb.podHistory.paymentHeading')}
      </Typography>
      <Stack sx={{ gap: `${spacing.md}px` }}>
        {payment.coupon_discount > 0 && (
          <Line label={t('mweb.podHistory.discountLabel')} value={`− ${money(payment.coupon_discount)}`} />
        )}
        {payment.coins_redeemed > 0 && (
          <Line label={t('mweb.podHistory.coinsUsedLabel')} value={String(payment.coins_redeemed)} />
        )}
        <Box sx={{ borderTop: '1px dashed', borderColor: 'divider' }} />
        <Line strong label={t('mweb.podHistory.paidLabel')} value={money(payment.total)} />
      </Stack>
    </Box>
  );
}
