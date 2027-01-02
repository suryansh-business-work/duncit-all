import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/** The way from the member's past pods to the feedback they gave the venues of those pods. */
export function VenueFeedbackHistoryLink() {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <XStack paddingHorizontal={spacing.screen} paddingTop={8}>
      <DuncitButton
        testID="venue-feedback-history-link"
        label={t('venueFeedback.history.title')}
        variant="soft"
        size="sm"
        icon={<MaterialIcons name="rate-review" size={18} color={accent} />}
        onPress={() => navigation.navigate('VenueFeedbackHistory')}
      />
    </XStack>
  );
}
