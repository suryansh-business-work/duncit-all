import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { StudioOptionItem } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { STUDIO_OPTION_ICON } from '@/components/studio-options/studioOptionTarget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useVenueCopy } from '@venue/i18n/useVenueCopy';

export interface AttentionItem {
  item: StudioOptionItem;
  count: number;
}

/**
 * What is waiting on the owner right now — the options carrying a red count
 * in the Studio menu (requests from hosts, Auto Pods to review), each opening
 * its own screen. A calm line when nothing is waiting.
 */
export function AttentionCard({
  waiting,
  onOpen,
}: Readonly<{ waiting: readonly AttentionItem[]; onOpen: (item: StudioOptionItem) => void }>) {
  const { t } = useVenueCopy();
  const { accent, muted } = useThemeColors();
  return (
    <YStack gap={12}>
      <SectionHeader title={t('venueApp.dashboard.attention')} />
      <SurfaceCard>
        {waiting.length === 0 ? (
          <Text testID="attention-none" fontSize={14} color="$muted">
            {t('venueApp.dashboard.attentionNone')}
          </Text>
        ) : (
          <YStack gap={4}>
            {waiting.map(({ item, count }) => {
              const label = t(item.labelKey);
              return (
                <XStack
                  key={item.key}
                  testID={`attention-${item.key}`}
                  role="button"
                  aria-label={`${label}, ${count}`}
                  tabIndex={0}
                  onPress={() => onOpen(item)}
                  pressStyle={PRESS_STYLE.row}
                  alignItems="center"
                  gap={12}
                  paddingVertical={10}
                >
                  <MaterialIcons name={STUDIO_OPTION_ICON[item.icon]} size={22} color={accent} />
                  <Text flex={1} fontSize={15} fontWeight="600" color="$color">
                    {label}
                  </Text>
                  <YStack
                    minWidth={28}
                    height={24}
                    paddingHorizontal={8}
                    borderRadius={999}
                    backgroundColor="$accent"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <Text fontSize={12} fontWeight="700" color="$onPrimary">
                      {count}
                    </Text>
                  </YStack>
                  <MaterialIcons name="chevron-right" size={20} color={muted} />
                </XStack>
              );
            })}
          </YStack>
        )}
      </SurfaceCard>
    </YStack>
  );
}
