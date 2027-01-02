import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { grievanceContactCopy } from '@duncit/i18n';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack, YStack } from 'tamagui';

import { useGrievanceContact } from '@/hooks/useGrievanceContact';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

function RaiseLink({ label }: Readonly<{ label: string }>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <XStack
      role="link"
      tabIndex={0}
      minHeight={44}
      alignItems="center"
      onPress={() => navigation.navigate('Grievance')}
      pressStyle={PRESS_STYLE.control}
      testID="pay-grievance-link"
    >
      <Text fontSize={13.5} fontWeight="600" color="$accent" textDecorationLine="underline">
        {label}
      </Text>
    </XStack>
  );
}

/**
 * The Grievance Officer the admin settings name, read before paying. `withLink`
 * adds the way to raise one, outside a dialog. Nothing while unnamed. Twin of mWeb's.
 */
export function GrievanceContact({ withLink = false }: Readonly<{ withLink?: boolean }>) {
  const { t } = useTranslation();
  const copy = grievanceContactCopy(t, useGrievanceContact());
  if (!copy) return null;
  return (
    <YStack gap={1} testID="pay-grievance">
      <Text fontSize={12} color="$muted">
        {copy.label}
      </Text>
      <Text fontSize={13.5} color="$color">
        {copy.value}
      </Text>
      {withLink ? <RaiseLink label={copy.raise} /> : null}
    </YStack>
  );
}
