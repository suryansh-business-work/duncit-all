import { Linking } from 'react-native';
import { foodSellerCopy } from '@duncit/i18n';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack, YStack } from 'tamagui';

import { GrievanceContact } from '@/components/booking-terms/GrievanceContact';
import { useFoodSellerTerms } from '@/hooks/useFoodSellerTerms';
import { useLegalUrls } from '@/hooks/useLegalUrls';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  venueId: string;
  /** Whether this bill carries GST; its own line or note is in the totals. */
  gstCharged: boolean;
}

/**
 * Who sells the food, what happens to the money and what the guest's details
 * are used for — read above the name and mobile number, before paying.
 * Tamagui twin of mWeb's food/FoodBeforePay.
 */
export function FoodBeforePay({ venueId, gstCharged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { privacyUrl } = useLegalUrls();
  const copy = foodSellerCopy(t, useFoodSellerTerms(venueId), gstCharged);

  return (
    <YStack gap={8} testID="food-before-pay">
      <Text role="heading" fontSize={16} fontWeight="600" color="$color">
        {copy.title}
      </Text>
      {copy.parties.map((party) => (
        <YStack key={party.field} gap={1} testID={`food-before-pay-${party.field}`}>
          <Text fontSize={12} color="$muted">
            {party.label}
          </Text>
          <Text fontSize={13.5} color="$color">
            {party.value}
          </Text>
        </YStack>
      ))}
      {copy.rules.map((rule) => (
        <XStack key={rule.key} gap={8} testID={`food-before-pay-${rule.key}`}>
          <YStack width={5} height={5} marginTop={8} borderRadius={999} backgroundColor="$muted" />
          <Text flex={1} fontSize={13.5} color="$color">
            {rule.text}
          </Text>
        </XStack>
      ))}
      <GrievanceContact />
      <Text fontSize={12} color="$muted" testID="food-before-pay-privacy">
        {copy.privacy}
      </Text>
      <XStack
        role="link"
        tabIndex={0}
        minHeight={44}
        alignItems="center"
        onPress={() => fireAndForget(Linking.openURL(privacyUrl))}
        pressStyle={PRESS_STYLE.control}
        testID="food-before-pay-privacy-link"
      >
        <Text fontSize={12} fontWeight="600" color="$accent" textDecorationLine="underline">
          {copy.privacyLink}
        </Text>
      </XStack>
    </YStack>
  );
}
