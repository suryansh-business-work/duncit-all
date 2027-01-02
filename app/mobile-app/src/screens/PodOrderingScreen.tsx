import { useState } from 'react';
import { podOrderingSections, type OrderingSection } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';
import { Text, XStack, YStack } from 'tamagui';

import { Accordion } from '@/components/details/Accordion';
import { OrderingIconDisc, type OrderingIcon } from '@/components/pod-ordering/OrderingIconDisc';
import { OrderingReasons } from '@/components/pod-ordering/OrderingReasons';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useTranslation } from '@/hooks/useTranslation';

const ICONS: Record<OrderingSection['key'], OrderingIcon> = {
  pods: 'home',
  clubs: 'groups',
  map: 'map',
  search: 'search',
  explore: 'smart-display',
  shop: 'shopping-bag',
  ads: 'campaign',
};

/** What decides the order of each list, one open answer at a time. mWeb twin: PodOrderingPage. */
export function PodOrderingScreen() {
  const { t } = useTranslation();
  const [openKey, setOpenKey] = useState<OrderingSection['key'] | null>('pods');
  const sections = podOrderingSections(t);

  return (
    <StackScreen title={t('mweb.podOrdering.title')} testID="pod-ordering-screen">
      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <Text fontSize={15} color="$muted" marginBottom={16}>
          {t('mweb.podOrdering.intro')}
        </Text>
        {sections
          .filter((section) => section.key !== 'ads')
          .map((section) => (
            <Accordion
              key={section.key}
              testID={`pod-ordering-${section.key}`}
              title={section.title}
              icon={ICONS[section.key]}
              open={openKey === section.key}
              onToggle={() => setOpenKey(openKey === section.key ? null : section.key)}
            >
              <OrderingReasons points={section.points} />
            </Accordion>
          ))}
        {/* Ads are not a list a person opens: the promise stays on screen. */}
        {sections
          .filter((section) => section.key === 'ads')
          .map((section) => (
            <XStack
              key={section.key}
              testID="pod-ordering-ads"
              gap={12}
              padding={16}
              borderRadius={24}
              backgroundColor="$soft"
            >
              <OrderingIconDisc name={ICONS.ads} />
              <YStack flex={1}>
                <Text role="heading" fontSize={15} fontWeight="600" color="$color">
                  {section.title}
                </Text>
                <Text fontSize={14} lineHeight={19} color="$muted">
                  {section.points.join(' ')}
                </Text>
              </YStack>
            </XStack>
          ))}
      </RefreshScrollView>
    </StackScreen>
  );
}
