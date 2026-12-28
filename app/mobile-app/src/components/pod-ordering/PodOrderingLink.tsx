import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/** Beside every pod, search and Pod Shop list: what decides its order. mWeb twin: PodOrderingLink. */
export function PodOrderingLink() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <XStack
      testID="pod-ordering-link"
      role="link"
      tabIndex={0}
      alignSelf="flex-start"
      alignItems="center"
      paddingVertical={6}
      hitSlop={8}
      pressStyle={PRESS_STYLE.control}
      onPress={() => navigation.navigate('PodOrdering')}
    >
      <Text fontSize={13} color="$primary" textDecorationLine="underline">
        {t('mweb.podOrdering.title')}
      </Text>
    </XStack>
  );
}
