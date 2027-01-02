import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { StudioOptionItem } from '@duncit/utils';

import { Reveal } from '@/animations/Reveal';
import { SectionHeader } from '@/components/SectionHeader';
import { STUDIO_OPTION_ICON } from '@/components/studio-options/studioOptionTarget';
import { IconDisc } from '@/studio/components/IconDisc';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

/** A grid of the partner's everyday options, three to a row. */
export function QuickActions({
  actions,
  onOpen,
}: Readonly<{ actions: readonly StudioOptionItem[]; onOpen: (item: StudioOptionItem) => void }>) {
  const { t } = useStudioCopy();
  if (actions.length === 0) return null;
  return (
    <Reveal enter={5}>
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
              minHeight={96}
              paddingVertical={16}
              paddingHorizontal={8}
              alignItems="center"
              gap={8}
              borderRadius={20}
              borderWidth={1}
              borderColor="$cardBorder"
              backgroundColor="$surface"
            >
              <IconDisc name={STUDIO_OPTION_ICON[item.icon]} />
              <Text
                fontSize={13}
                fontWeight="600"
                color="$color"
                textAlign="center"
                numberOfLines={2}
              >
                {t(item.labelKey)}
              </Text>
            </YStack>
          ))}
        </XStack>
      </YStack>
    </Reveal>
  );
}
