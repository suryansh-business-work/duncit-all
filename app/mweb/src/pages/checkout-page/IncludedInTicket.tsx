import { Stack, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { round2 } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney, type buildBreakup } from './checkoutMath';
import SheetRow from './SheetRow';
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
  const podPrice = t('mweb.checkout.includedPodPrice');
  const platformFee = t('mweb.checkout.includedPlatformFee', { vars: { pct: breakup.feePct } });
  return (
    <SheetRow
      id="included"
      icon={<InfoOutlinedIcon />}
      title={t('mweb.checkout.includedTitle', { vars: { amount: fmt(breakup.total) } })}
      subtitle={[podPrice, platformFee].join(', ')}
    >
      <Stack spacing={0.5} data-testid="order-summary-included">
        <Row testId="included-pod-price" label={podPrice} value={fmt(round2(breakup.subtotal - breakup.fee))} />
        <Row testId="included-platform-fee" label={platformFee} value={fmt(breakup.fee)} />
        {breakup.gstPct > 0 && (
          <Row testId="included-gst" label={t('mweb.checkout.gst', { vars: { pct: breakup.gstPct } })} value={fmt(breakup.gst)} />
        )}
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.checkout.includedNote')}
        </Typography>
      </Stack>
    </SheetRow>
  );
}
