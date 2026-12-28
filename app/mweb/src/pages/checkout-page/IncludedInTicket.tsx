import { Box, Stack, Typography } from '@mui/material';
import { round2 } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney, type buildBreakup } from './checkoutMath';
import Row from './SummaryRow';

type Breakup = NonNullable<ReturnType<typeof buildBreakup>>;

/**
 * What the ticket price is made of: the pod, Duncit's platform fee and the GST.
 * All of it is inside the price already, so the rows add up to it and to nothing
 * more. Native twin: components/checkout/IncludedInTicket.
 */
export default function IncludedInTicket({ breakup }: Readonly<{ breakup: Breakup }>) {
  const { t } = useTranslation();
  if (!(breakup.fee > 0)) return null;
  const fmt = (value: number) => formatMoney(breakup.currency, value);
  return (
    <Box data-testid="order-summary-included" sx={{ p: 1.5, borderRadius: '16px', bgcolor: 'action.hover' }}>
      <Stack spacing={0.5}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {t('mweb.checkout.includedTitle', { vars: { amount: fmt(breakup.total) } })}
        </Typography>
        <Row testId="included-pod-price" label={t('mweb.checkout.includedPodPrice')} value={fmt(round2(breakup.subtotal - breakup.fee))} />
        <Row
          testId="included-platform-fee"
          label={t('mweb.checkout.includedPlatformFee', { vars: { pct: breakup.feePct } })}
          value={fmt(breakup.fee)}
        />
        {breakup.gstPct > 0 && (
          <Row testId="included-gst" label={t('mweb.checkout.gst', { vars: { pct: breakup.gstPct } })} value={fmt(breakup.gst)} />
        )}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.checkout.includedNote')}
        </Typography>
      </Stack>
    </Box>
  );
}
