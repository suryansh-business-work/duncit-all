import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { StudioOptionItem } from '@duncit/utils';

import { Reveal } from '@/animations/Reveal';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { STUDIO_OPTION_ICON } from '@/components/studio-options/studioOptionTarget';
import { IconDisc } from '@/studio/components/IconDisc';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

export interface AttentionItem {
  item: StudioOptionItem;
  count: number;
}

/**
 * What is waiting on the partner right now — the options carrying a red count
 * in the Studio menu (requests, Auto Pods to review), each opening
 * its own screen. The dashboard shows it only while something is waiting.
 */
export function AttentionCard({
  waiting,
  onOpen,
}: Readonly<{ waiting: readonly AttentionItem[]; onOpen: (item: StudioOptionItem) => void }>) {
  const { t } = useStudioCopy();
  const { muted } = useThemeColors();
  return (
    <Reveal enter={1}>
      <YStack gap={12}>
        <SectionHeader title={t('studioApp.dashboard.attention')} />
        <SurfaceCard paddingVertical={8}>
          <YStack>
            {waiting.map(({ item, count }, index) => {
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
                  gap={16}
                  minHeight={68}
                  paddingVertical={12}
                  borderTopWidth={index === 0 ? 0 : 1}
                  borderColor="$borderColor"
                >
                  <IconDisc name={STUDIO_OPTION_ICON[item.icon]} />
                  <Text flex={1} fontSize={15} fontWeight="600" color="$color">
                    {label}
                  </Text>
                  <YStack
                    minWidth={26}
                    height={26}
                    paddingHorizontal={8}
                    borderRadius={999}
                    backgroundColor="$danger"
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
        </SurfaceCard>
      </YStack>
    </Reveal>
  );
}
