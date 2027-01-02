import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { bookingTermsCopy } from '@duncit/i18n';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { REFUND_POLICY_SLUG, backoutRefundPerSpot } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useBookingTerms } from '@/hooks/useBookingTerms';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { formatMoney } from '@/utils/checkout-math';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  podId?: string;
  productIds?: string[];
  /** One spot's price. Left out when no spot is paid for. */
  spotPrice?: number;
  currency: string;
  /** Beside the Pay button, where paying is agreeing. */
  atCheckout?: boolean;
}

/** Who the guest deals with and what they get back, read before paying. Twin of mWeb's card. */
export function BookingTermsCard({
  podId,
  productIds,
  spotPrice,
  currency,
  atCheckout,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const terms = useBookingTerms(podId, productIds);
  if (!terms) return null;
  const spot = spotPrice
    ? {
        price: formatMoney(currency, spotPrice),
        refund: formatMoney(currency, backoutRefundPerSpot(spotPrice, terms.backout_deduction_pct)),
        minimumCheckedAt: terms.min_guests_checked_at
          ? formatDateTime(terms.min_guests_checked_at)
          : '',
      }
    : null;
  const copy = bookingTermsCopy(t, terms, spot);

  return (
    <SurfaceCard testID="booking-terms" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="600" color="$color">
        {copy.title}
      </Text>
      {copy.rules.map((rule) => (
        <XStack key={rule.key} gap={8} testID={`booking-terms-${rule.key}`}>
          <YStack width={5} height={5} marginTop={7} borderRadius={999} backgroundColor="$muted" />
          <Text flex={1} fontSize={13.5} color="$color">
            {rule.text}
          </Text>
        </XStack>
      ))}
      {copy.parties.map((party) => (
        <YStack key={party.field} gap={1} testID={`booking-terms-${party.field}`}>
          <Text fontSize={12} color="$muted">
            {party.label}
          </Text>
          <Text fontSize={13.5} color="$color">
            {party.value}
          </Text>
        </YStack>
      ))}
      <XStack
        hitSlop={hitSlopFor(20)}
        role="link"
        tabIndex={0}
        onPress={() => navigation.navigate('Policy', { slug: REFUND_POLICY_SLUG })}
        pressStyle={PRESS_STYLE.control}
        testID="booking-terms-policy"
      >
        <Text fontSize={13.5} fontWeight="600" color="$accent" textDecorationLine="underline">
          {copy.policyLink}
        </Text>
      </XStack>
      {atCheckout ? (
        <Text fontSize={13.5} color="$color" testID="booking-terms-agree">
          {copy.agree}
        </Text>
      ) : null}
    </SurfaceCard>
  );
}
