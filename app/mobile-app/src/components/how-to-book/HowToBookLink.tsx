import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/** The row that opens "How to book a pod", on the screens a person reads for help. mWeb twin: HowToBookLink. */
export function HowToBookLink() {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <XStack
      testID="how-to-book-link"
      role="link"
      tabIndex={0}
      aria-label={t('mweb.howToBook.title')}
      alignItems="center"
      gap={12}
      minHeight={64}
      paddingHorizontal={16}
      borderRadius={24}
      backgroundColor="$surface"
      pressStyle={PRESS_STYLE.control}
      onPress={() => navigation.navigate('HowToBook')}
    >
      <MaterialIcons name="confirmation-number" size={22} color={accent} />
      <Text flex={1} fontSize={16} fontWeight="600" color="$color">
        {t('mweb.howToBook.title')}
      </Text>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
