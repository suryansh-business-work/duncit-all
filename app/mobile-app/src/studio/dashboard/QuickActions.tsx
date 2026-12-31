import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { StudioOptionItem } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { STUDIO_OPTION_ICON } from '@/components/studio-options/studioOptionTarget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

/**
 * Picks an app's quick actions out of its live options, by catalogue key, in
 * the app's order (StudioVariant.quickActions). Any one switched off in Admin
 * (or not in the partner's catalogue) simply drops out — the tiles are
 * filtered from the live Studio menu, never hardcoded in.
 */
export function quickActions(
  items: readonly StudioOptionItem[],
  keys: readonly string[],
): StudioOptionItem[] {
  return keys.flatMap((key) => items.filter((item) => item.key === key));
}

/** A grid of the partner's everyday options, three to a row. */
export function QuickActions({
  actions,
  onOpen,
}: Readonly<{ actions: readonly StudioOptionItem[]; onOpen: (item: StudioOptionItem) => void }>) {
  const { t } = useStudioCopy();
  const { accent } = useThemeColors();
  if (actions.length === 0) return null;
  return (
    <YStack gap={12}>
      <SectionHeader title={t('studioApp.dashboard.quickActions')} />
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
