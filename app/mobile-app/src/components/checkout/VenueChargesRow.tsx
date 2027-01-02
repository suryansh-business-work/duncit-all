import { useState } from 'react';
import { YStack } from 'tamagui';

import { SummaryNavRow } from '@/components/checkout/SummaryNavRow';
import { VenueChargesSheet } from '@/components/checkout/VenueChargesSheet';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutPod } from '@/hooks/useCheckout';
import { formatMoney } from '@/utils/checkout-math';

/** Charges paid at the venue — shown for transparency, never added to the
 * online "Total payable" — with the sheet that explains them. */
export function VenueChargesRow({
  charges,
  currency,
}: Readonly<{
  charges: NonNullable<NonNullable<CheckoutPod>['place_charges']>;
  currency: string;
}>) {
  const { t } = useTranslation();
  const [infoOpen, setInfoOpen] = useState(false);
  const total = charges.reduce((sum, charge) => sum + charge.amount, 0);

  return (
    <>
      {charges.length > 0 ? (
        <YStack testID="venue-charges-row">
          <SummaryNavRow
            testID="venue-charges-info"
            icon="storefront"
            title={t('mweb.checkout.venueCharges')}
            subtitle={`${formatMoney(currency, total)} · ${t('mweb.checkout.venuePayAtVenue')}`}
            onPress={() => setInfoOpen(true)}
          />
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
