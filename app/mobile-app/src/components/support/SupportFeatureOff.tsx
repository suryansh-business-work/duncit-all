import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * The note shown in place of a Support feature an admin switched off (Tech ›
 * Feature Flags › Support): a deep link or an old stack still lands somewhere
 * that says so, and points back to the other ways in Support.
 */
export function SupportFeatureOff() {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack
      testID="support-feature-off"
      role="alert"
      gap={12}
      margin={16}
      padding={16}
      borderRadius={18}
      backgroundColor="$soft"
      alignItems="center"
    >
      <MaterialIcons name="info-outline" size={22} color={muted} aria-hidden />
      <Text flex={1} fontSize={14} color="$color">
        {t('mweb.support.featureOff')}
      </Text>
    </XStack>
  );
}
