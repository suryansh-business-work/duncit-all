import { useState } from 'react';

import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { VenueChargesSheet } from '@/components/checkout/VenueChargesSheet';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutPod } from '@/hooks/useCheckout';
import { formatMoney } from '@/utils/checkout-math';
import { hitSlopFor } from '@/utils/hit-slop';

/** Charges paid at the venue — shown for transparency, never added to the
 * online "Total payable" — with the sheet that explains them. */
export function VenueChargesRow({
  charges,
  currency,
}: Readonly<{
  charges: NonNullable<NonNullable<CheckoutPod>['place_charges']>;
  currency: string;
}>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const [infoOpen, setInfoOpen] = useState(false);
  const total = charges.reduce((sum, charge) => sum + charge.amount, 0);

  return (
    <>
      {charges.length > 0 ? (
        <YStack
          testID="venue-charges-row"
          marginTop={8}
          padding={12}
          borderRadius={16}
          backgroundColor="$soft"
          gap={4}
        >
          <XStack justifyContent="space-between" alignItems="center" gap={8}>
            <XStack alignItems="center" gap={6} flexShrink={1}>
              <Text fontSize={13} fontWeight="700" color="$color" flexShrink={1}>
                {t('mweb.checkout.venueCharges')}
              </Text>
              <XStack
                hitSlop={hitSlopFor(16)}
                testID="venue-charges-info"
                role="button"
                tabIndex={0}
                aria-label={t('mweb.checkout.venueChargesAbout')}
                onPress={() => setInfoOpen(true)}
                pressStyle={PRESS_STYLE.inline}
              >
                <MaterialIcons name="info-outline" size={16} color={muted} />
              </XStack>
            </XStack>
            <Text fontSize={13} fontWeight="600" color="$color">
              {formatMoney(currency, total)}
            </Text>
          </XStack>
          <Text fontSize={11.5} color="$muted">
            {t('mweb.checkout.venuePayAtVenue')}
          </Text>
        </YStack>
      ) : null}
      <VenueChargesSheet
        open={infoOpen}
        charges={charges}
        currency={currency}
        onClose={() => setInfoOpen(false)}
      />
    </>
  );
}
