import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useTranslation } from '@/hooks/useTranslation';

/** The screen's sections, in the web page's order; `venueReputation.tabs.<key>` names each. */
export const REPUTATION_TABS = [
  'overview',
  'reviews',
  'approvals',
  'feedback',
  'links',
  'settings',
] as const;
export type ReputationTab = (typeof REPUTATION_TABS)[number];

interface Props {
  value: ReputationTab;
  onChange: (tab: ReputationTab) => void;
}

/** The six sections as pills that wrap onto a second line on a phone. */
export function ReputationTabs({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack
      role="tablist"
      aria-label={t('venueReputation.title')}
      flexWrap="wrap"
      gap={8}
      testID="reputation-tabs"
    >
      {REPUTATION_TABS.map((tab) => {
        const selected = tab === value;
        return (
          <XStack
            key={tab}
            testID={`reputation-tab-${tab}`}
            role="tab"
            aria-label={t(`venueReputation.tabs.${tab}`)}
            aria-selected={selected}
            tabIndex={0}
            onPress={() => onChange(tab)}
            pressStyle={PRESS_STYLE.control}
            minHeight={44}
            paddingHorizontal={16}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor={selected ? '$primary' : '$soft'}
          >
            <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
              {t(`venueReputation.tabs.${tab}`)}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
