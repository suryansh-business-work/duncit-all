import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useTranslation } from '@/hooks/useTranslation';

import { BOARD_TABS, type BoardTab } from './boardModel';

interface Props {
  value: BoardTab;
  /** How many cards each list holds right now. */
  counts: Readonly<Record<BoardTab, number>>;
  onChange: (tab: BoardTab) => void;
}

/** The board's three lists as one pill strip: Active, Ready and Served, each with its count. */
export function BoardTabs({ value, counts, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack
      gap={6}
      padding={4}
      borderRadius={999}
      backgroundColor="$soft"
      role="tablist"
      aria-label={t('venueSmartOrders.tabs.label')}
    >
      {BOARD_TABS.map((tab) => {
        const selected = value === tab;
        const name = t(`venueSmartOrders.tabs.${tab}`);
        return (
          <XStack
            key={tab}
            testID={`orders-tab-${tab}`}
            role="tab"
            aria-selected={selected}
            aria-label={t('venueSmartOrders.tabs.count', { vars: { name, count: counts[tab] } })}
            tabIndex={0}
            onPress={() => onChange(tab)}
            pressStyle={PRESS_STYLE.control}
            flex={1}
            minHeight={48}
            gap={6}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor={selected ? '$primary' : 'transparent'}
          >
            <Text fontSize={16} fontWeight="700" color={selected ? '$onPrimary' : '$color'}>
              {name}
            </Text>
            <Text fontSize={16} fontWeight="700" color={selected ? '$onPrimary' : '$muted'}>
              {counts[tab]}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
