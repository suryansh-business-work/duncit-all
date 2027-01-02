import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { useTranslation } from '@/hooks/useTranslation';
import { inclusiveGst } from '@/utils/checkout-math';

/** Customer payment details — GST + total only (mirrors mWeb's
 * PodPaymentDetailsSection). Internal fee/host/venue splits are never shown. */
export function PaymentDetails({
  amount,
  isFree,
  gstPct,
  currency,
  venueDue = 0,
}: Readonly<{
  amount: number;
  isFree: boolean;
  gstPct: number;
  currency: string;
  /** What every guest also pays at the venue; 0 when nothing is mandatory. */
  venueDue?: number;
}>) {
  const { t } = useTranslation();
  if (isFree || amount <= 0) {
    return (
      <Text fontSize={13.5} color="$muted">
        {venueDue > 0
          ? t('mweb.podDetails.freeToJoinPayAtVenue', {
              vars: { amount: `${currency}${venueDue}` },
            })
          : t('mweb.podDetails.freeToJoin')}
      </Text>
    );
  }
  const money = (v: number) => `${currency}${v.toFixed(2)}`;
  // No GST is charged while Duncit is not GST-registered: no tax line, no "inclusive of GST".
  const taxed = gstPct > 0;
  return (
    <YStack gap={8}>
      {taxed ? (
        <XStack gap={spacing.sm} testID="pod-payment-gst-row" justifyContent="space-between">
          <Text flexShrink={1} fontSize={13.5} color="$muted">
            {t('mweb.checkout.gst', { vars: { pct: gstPct } })}
          </Text>
          <Text fontSize={13.5} color="$color">
            {money(inclusiveGst(amount, gstPct))}
          </Text>
        </XStack>
      ) : null}
      <XStack gap={spacing.sm} justifyContent="space-between">
        {/*
          Per SEAT, and it has to say so. This prices one ticket, while the bar
          on the same screen prices however many the seat picker holds — calling
          this "Total payable" put two different totals in front of the buyer
          and only one of them was what they would be charged.
        */}
        <Text flexShrink={1} fontSize={14} fontWeight="600" color="$color">
          {t('mweb.podDetails.pricePerSeat')}
        </Text>
        <Text fontSize={14} fontWeight="600" color="$color">
          {money(amount)}
        </Text>
      </XStack>
      {taxed ? (
        <Text fontSize={11.5} color="$muted">
          {t('mweb.podDetails.inclusiveOfGst')}
        </Text>
      ) : null}
      {venueDue > 0 ? (
        <Text testID="pod-payment-venue-due" fontSize={13.5} color="$color">
          {t('mweb.podDetails.plusPayAtVenue', { vars: { amount: `${currency}${venueDue}` } })}
        </Text>
      ) : null}
    </YStack>
  );
}
