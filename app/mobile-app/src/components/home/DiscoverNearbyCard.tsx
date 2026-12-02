import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Home's way into Discover pods near you: one compact row — the radar mark in
 * the accent, the title and what it does, a chevron. One flat tint, no
 * gradient. mWeb twin: home-page/DiscoverNearbyCard.
 */
export function DiscoverNearbyCard({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  const { onPrimary, muted } = useThemeColors();
  const title = t('discoverNearby.entryTitle');
  return (
    <XStack
      testID="discover-nearby-card"
      role="button"
      aria-label={title}
      tabIndex={0}
      onPress={onPress}
      alignItems="center"
      gap={12}
      marginHorizontal={16}
      paddingHorizontal={12}
      paddingVertical={10}
      borderRadius={16}
      borderWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.row}
    >
      <YStack
        width={40}
        height={40}
        borderRadius={20}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$primary"
      >
        <MaterialIcons name="radar" size={22} color={onPrimary} />
      </YStack>
      <YStack flex={1} minWidth={0}>
        <Text fontSize={14} fontWeight="700" color="$color">
          {title}
        </Text>
        <Text fontSize={12} color="$muted">
          {t('discoverNearby.entryHint')}
        </Text>
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}
