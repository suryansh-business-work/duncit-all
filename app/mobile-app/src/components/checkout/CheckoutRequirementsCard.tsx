import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { CHECKOUT_REQUIREMENT_KEYS, type CheckoutRequirement } from '@duncit/utils';

/**
 * What is stopping this account paying, and where to go and fix it.
 *
 * The profile is where an email address or a WhatsApp number is proved.
 * mWeb twin.
 */
export function CheckoutRequirementsCard({
  missing,
}: Readonly<{ missing: CheckoutRequirement[] }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  if (missing.length === 0) return null;

  return (
    <YStack
      testID="checkout-requirements"
      gap={6}
      padding={16}
      borderRadius={24}
      borderWidth={1}
      borderColor="$danger"
      backgroundColor="$surface"
    >
      <Text fontSize={16} fontWeight="600" color="$color">
        {t('mweb.checkout.needTitle')}
      </Text>
      <Text fontSize={12.5} color="$muted">
        {t('mweb.checkout.needIntro')}
      </Text>
      {missing.map((requirement) => (
        <Text key={requirement} fontSize={13} color="$color">
          {`• ${t(CHECKOUT_REQUIREMENT_KEYS[requirement])}`}
        </Text>
      ))}
      <PrimaryButton
        testID="checkout-requirements-action"
        label={t('mweb.checkout.needAction')}
        onPress={() => navigation.navigate('Profile')}
      />
    </YStack>
  );
}
