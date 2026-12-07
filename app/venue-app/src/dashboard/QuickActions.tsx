import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { StudioOptionItem } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { STUDIO_OPTION_ICON } from '@/components/studio-options/studioOptionTarget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useVenueCopy } from '@venue/i18n/useVenueCopy';

/**
 * The options a venue owner opens most, by catalogue key, in this order. Any
 * one switched off in Admin (or not yet in the owner's catalogue) simply drops
 * out — the tiles are filtered from the live Studio menu, never hardcoded in.
 */
export const QUICK_ACTION_KEYS = [
  'slot-requests',
  'pods',
  'calendar',
  'food-orders',
  'earnings',
  'settings',
] as const;

/** Picks the quick actions out of the venue studio's live options. */
export function quickActions(items: readonly StudioOptionItem[]): StudioOptionItem[] {
  return QUICK_ACTION_KEYS.flatMap((key) => items.filter((item) => item.key === key));
}

/** A grid of the owner's everyday Studio options, three to a row. */
export function QuickActions({
  actions,
  onOpen,
}: Readonly<{ actions: readonly StudioOptionItem[]; onOpen: (item: StudioOptionItem) => void }>) {
  const { t } = useVenueCopy();
  const { accent } = useThemeColors();
  if (actions.length === 0) return null;
  return (
    <YStack gap={12}>
      <SectionHeader title={t('venueApp.dashboard.quickActions')} />
      <XStack flexWrap="wrap" gap={12}>
        {actions.map((item) => (
          <YStack
            key={item.key}
            testID={`quick-action-${item.key}`}
            role="button"
            aria-label={t(item.labelKey)}
            tabIndex={0}
            onPress={() => onOpen(item)}
            pressStyle={PRESS_STYLE.surface}
            width="30%"
            flexGrow={1}
            minHeight={92}
            padding={12}
            gap={8}
            borderRadius={20}
            borderWidth={1}
            borderColor="$cardBorder"
            backgroundColor="$surface"
          >
            <YStack
              width={36}
              height={36}
              borderRadius={999}
              backgroundColor="$soft"
              alignItems="center"
              justifyContent="center"
            >
              <MaterialIcons name={STUDIO_OPTION_ICON[item.icon]} size={20} color={accent} />
            </YStack>
            <Text fontSize={13} fontWeight="600" color="$color" numberOfLines={2}>
              {t(item.labelKey)}
            </Text>
          </YStack>
        ))}
      </XStack>
    </YStack>
  );
}
