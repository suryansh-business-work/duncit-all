import { rentalRefundCopy } from '@duncit/i18n';
import { Text, XStack, YStack } from 'tamagui';

import type { CheckoutRentals } from '@/hooks/useCheckoutRentals';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  rentals: CheckoutRentals;
  /** False on a free pod, where giving up the spot releases the items at once. */
  paidSpot: boolean;
}

/** What comes back of the rental money, read before paying. Twin of mWeb's. */
export function RentalRefundRules({ rentals, paidSpot }: Readonly<Props>) {
  const { t } = useTranslation();
  const { totals, settings } = rentals;
  if (totals.count === 0 || !settings) return null;
  const copy = rentalRefundCopy(t, {
    rentRefundable: settings.rent_refundable_on_backout,
    paidSpot,
  });
  return (
    <YStack gap={6} testID="rental-refund-rules">
      <Text role="heading" fontSize={13.5} fontWeight="700" color="$color">
        {copy.title}
      </Text>
      {copy.rules.map((rule) => (
        <XStack key={rule.key} gap={8} testID={`rental-refund-${rule.key}`}>
          <YStack width={5} height={5} marginTop={7} borderRadius={999} backgroundColor="$muted" />
          <Text flex={1} fontSize={13.5} color="$color">
            {rule.text}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
