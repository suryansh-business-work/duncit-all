import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useTranslation } from '@/hooks/useTranslation';

import { OrdersTabBody } from '../orders/OrdersTabBody';
import { PosTabBody } from '../pos/PosTabBody';
import { TablesTabBody } from '../tables/TablesTabBody';

/**
 * A Venue Smart home as a stack screen: the back bar and the Studio option's
 * name, then the same content Venue Studio shows in its tab, scrolling and
 * pull-to-refresh.
 */
function EntryFrame({
  title,
  testID,
  children,
}: Readonly<{ title: string; testID: string; children: ReactNode }>) {
  return (
    <StackScreen title={title} testID={testID}>
      <RefreshScrollView
        flex={1}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
      >
        <YStack gap={24}>{children}</YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}

/** Studio → POS counter (/venues/smart/pos): Venue Studio's POS tab. */
export function VenueSmartPosScreen() {
  const { t } = useTranslation();
  return (
    <EntryFrame title={t('mweb.studioOptions.smartPos')} testID="venue-smart-pos-screen">
      <PosTabBody />
    </EntryFrame>
  );
}

/** Studio → Kitchen orders (/venues/smart/kitchen): Venue Studio's Orders tab. */
export function VenueSmartKitchenScreen() {
  const { t } = useTranslation();
  return (
    <EntryFrame title={t('mweb.studioOptions.smartKitchen')} testID="venue-smart-orders-screen">
      <OrdersTabBody />
    </EntryFrame>
  );
}

/** Studio → Tables (/venues/smart/tables): Venue Studio's Tables tab. */
export function VenueSmartFloorScreen() {
  const { t } = useTranslation();
  return (
    <EntryFrame title={t('mweb.studioOptions.smartTables')} testID="venue-smart-tables-screen">
      <TablesTabBody />
    </EntryFrame>
  );
}
