import type { Control } from 'react-hook-form';
import { Text } from 'tamagui';
import type { GiftCardPurchaseTotals, ShipToValues } from '@duncit/forms/schemas';

import { GiftCardDeliveryAddress } from '@/components/gift-cards/GiftCardDeliveryAddress';
import { GiftCardTotalCard } from '@/components/gift-cards/GiftCardTotalCard';
import { GiftCardVisual } from '@/components/gift-cards/GiftCardVisual';
import { GiftCardScopeType } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { formatMoney } from '@/utils/checkout-math';
import type { GiftCardSelection } from '@/utils/gift-cards';

interface Props {
  selection: GiftCardSelection;
  totals: GiftCardPurchaseTotals;
  currency: string;
  deliveryControl: Control<ShipToValues, unknown, ShipToValues>;
}

/** What is being bought, above the checkout form: the card, who it is for, for
 * printed cards where it is sent, and then what it costs. */
export function GiftCardCheckoutSummary({
  selection,
  totals,
  currency,
  deliveryControl,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const printed = selection.delivery_mode === 'PHYSICAL';
  const forWhom = printed
    ? t('mweb.giftCards.checkoutPrinted')
    : selection.recipient_email || t('mweb.giftCards.checkoutSelf');
  return (
    <>
      <GiftCardVisual
        theme={{
          scope_type: GiftCardScopeType.Shop,
          scope_name: '',
          design_name: selection.design_name,
        }}
        imageUrl=""
        artworkFrontUrl={selection.front_url}
        artworkBackUrl={selection.back_url}
        amountLabel={formatMoney(currency, selection.amount)}
        minHeight={180}
      />
      <Text testID="gift-card-checkout-recipient" fontSize={13} color="$muted">
        {t('mweb.giftCards.checkoutFor', { vars: { who: forWhom } })}
      </Text>
      {printed ? <GiftCardDeliveryAddress control={deliveryControl} /> : null}
      <GiftCardTotalCard totals={totals} currency={currency} />
      <Text fontSize={12} color="$muted">
        {printed ? t('mweb.giftCards.checkoutNotePrinted') : t('mweb.giftCards.checkoutNote')}
      </Text>
    </>
  );
}
