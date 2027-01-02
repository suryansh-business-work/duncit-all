import { Text, YStack } from 'tamagui';

import { SheetRow } from '@/components/checkout/SheetRow';
import { SummaryRow as Row } from '@/components/checkout/SummaryRow';
import { useTranslation } from '@/hooks/useTranslation';
import { formatMoney, round2, type CheckoutBreakup } from '@/utils/checkout-math';

/**
 * What the ticket price is made of: the pod, Duncit's platform fee and the GST.
 * All of it is inside the price already, so the rows add up to it and to nothing
 * more. RN twin of mWeb's IncludedInTicket.
 */
export function IncludedInTicket({ breakup }: Readonly<{ breakup: CheckoutBreakup }>) {
  const { t } = useTranslation();
  if (!(breakup.fee > 0)) return null;
  const fmt = (value: number) => formatMoney(breakup.currency, value);
  const podPrice = t('mweb.checkout.includedPodPrice');
  const platformFee = t('mweb.checkout.includedPlatformFee', { vars: { pct: breakup.feePct } });
  return (
    <SheetRow
      id="included"
      icon="info-outline"
      title={t('mweb.checkout.includedTitle', { vars: { amount: fmt(breakup.total) } })}
      subtitle={[podPrice, platformFee].join(', ')}
    >
      <YStack testID="order-summary-included" gap={4}>
        <Row
          testID="included-pod-price"
          label={podPrice}
          value={fmt(round2(breakup.subtotal - breakup.fee))}
        />
        <Row testID="included-platform-fee" label={platformFee} value={fmt(breakup.fee)} />
        {breakup.gstPct > 0 ? (
          <Row
            testID="included-gst"
            label={t('mweb.checkout.gst', { vars: { pct: breakup.gstPct } })}
            value={fmt(breakup.gst)}
          />
        ) : null}
        <Text fontSize={11.5} color="$muted">
          {t('mweb.checkout.includedNote')}
        </Text>
      </YStack>
    </SheetRow>
  );
}
