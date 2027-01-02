import { ScrollView } from 'react-native';
import { Text, XStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { POD_HISTORY_TABS, type PodHistoryTab } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  tab: PodHistoryTab;
  counts: Record<PodHistoryTab, number>;
  onChange: (tab: PodHistoryTab) => void;
}

/** The chips over the list; each carries how many bookings it holds. mWeb twin:
 * PodHistoryTabs. */
export function PodHistoryTabs({ tab, counts, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      aria-label={t('mweb.podHistory.tabsAria')}
      style={{ flexGrow: 0, marginRight: -spacing.screen }}
      contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.screen }}
    >
      {POD_HISTORY_TABS.map((value) => {
        const on = tab === value;
        const label = t(`mweb.podHistory.tabs.${value}`, { vars: { count: counts[value] } });
        return (
          <XStack
            key={value}
            testID={`pod-history-tab-${value.toLowerCase()}`}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-pressed={on}
            aria-selected={on}
            onPress={() => onChange(value)}
            alignItems="center"
            height={44}
            paddingHorizontal={spacing.lg}
            borderRadius={radii.pill}
            backgroundColor={on ? '$primary' : '$surface'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={14} fontWeight="600" color={on ? '$onPrimary' : '$color'}>
              {label}
            </Text>
          </XStack>
        );
      })}
    </ScrollView>
  );
}
