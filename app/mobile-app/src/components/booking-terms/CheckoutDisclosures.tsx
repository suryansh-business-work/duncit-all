import { Linking } from 'react-native';
import { bookingPrivacyCopy, payTotalNote } from '@duncit/i18n';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack, YStack } from 'tamagui';

import { useLegalUrls } from '@/hooks/useLegalUrls';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { GrievanceContact } from './GrievanceContact';

/** The last lines above a pod booking's Pay button. Twin of mWeb's. */
export function CheckoutDisclosures({ gstCharged }: Readonly<{ gstCharged: boolean }>) {
  const { t } = useTranslation();
  const { privacyUrl } = useLegalUrls();
  const privacy = bookingPrivacyCopy(t);
  return (
    <YStack gap={8} testID="pay-disclosures">
      <Text fontSize={12} color="$muted" testID="pay-privacy">
        {privacy.text}
      </Text>
      <XStack
        role="link"
        tabIndex={0}
        minHeight={44}
        alignItems="center"
        onPress={() => fireAndForget(Linking.openURL(privacyUrl))}
        pressStyle={PRESS_STYLE.control}
        testID="pay-privacy-link"
      >
        <Text fontSize={12} fontWeight="600" color="$accent" textDecorationLine="underline">
          {privacy.link}
        </Text>
      </XStack>
      <GrievanceContact withLink />
      <Text fontSize={13.5} fontWeight="600" color="$color" testID="pay-total-note">
        {payTotalNote(t, gstCharged)}
      </Text>
    </YStack>
  );
}
