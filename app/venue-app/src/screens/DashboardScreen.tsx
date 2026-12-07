import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import type { StudioOptionItem } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { StatTile, VenueSlotEarningsTiles } from '@/components/studio';
import { UpcomingBookingsCard } from '@/components/venue-pricing/UpcomingBookingsCard';
import { useMe } from '@/hooks/useMe';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { useVenueOwnerStats } from '@/hooks/useVenueOwnerStats';
import type { RootStackParamList } from '@/navigation/types';
import { VenueTabScreen } from '@venue/components/VenueTabScreen';
import { AttentionCard, type AttentionItem } from '@venue/dashboard/AttentionCard';
import { QuickActions, quickActions } from '@venue/dashboard/QuickActions';
import { useVenueCopy } from '@venue/i18n/useVenueCopy';
import type { VenueTabParamList } from '@venue/navigation/tabs';
import { useVenueStudioMenu, venueEntry } from '@venue/studio/useVenueStudioMenu';

type Navigation = NativeStackNavigationProp<RootStackParamList & VenueTabParamList>;

/**
 * Venue Studio's home: a short, calm read of the venue picked at the top —
 * what is waiting on the owner, the everyday actions, today's figures and the
 * next bookings — with the complete dashboard and every option one tap away.
 * Nothing here is new data: each figure is the member app's own card.
 */
export function DashboardScreen() {
  const { t } = useVenueCopy();
  const navigation = useNavigation<Navigation>();
  const firstName = useMe().data?.me?.first_name?.trim();
  const { venues, venue, venueId } = useMyVenues();
  const { stats } = useVenueOwnerStats(venueId);
  const menu = useVenueStudioMenu();
  const emailGate = useStudioEmailGate();

  // The same "verify your email first" gate the Studio menu applies to every option.
  const open = (item: StudioOptionItem) =>
    emailGate.guard('VENUE', () => menu.open(venueEntry(item)));
  const waiting: AttentionItem[] = menu.items
    .map((item) => ({ item, count: menu.countFor(item, 'VENUE') }))
    .filter((entry) => entry.count > 0);

  return (
    <VenueTabScreen testID="venue-dashboard-screen">
      <Text
        testID="venue-dashboard-greeting"
        role="heading"
        fontSize={24}
        fontWeight="700"
        color="$color"
      >
        {firstName
          ? t('venueApp.dashboard.greeting', { vars: { name: firstName } })
          : t('venueApp.dashboard.greetingNoName')}
      </Text>
      <AttentionCard waiting={waiting} onOpen={open} />
      <QuickActions actions={quickActions(menu.items)} onOpen={open} />
      <XStack gap={10}>
        <StatTile label={t('mweb.venueManagePage.listed')} value={venues.length} size="lg" />
        <StatTile label={t('mweb.common.capacity')} value={venue?.capacity || '-'} size="lg" />
        <StatTile label={t('mweb.venueManagePage.status')} value={venue?.status ?? '-'} />
      </XStack>
      {venue ? <VenueSlotEarningsTiles stats={stats} /> : null}
      {venue ? <UpcomingBookingsCard venueId={venue.id} /> : null}
      <YStack gap={12}>
        <SectionHeader
          title={t('venueApp.dashboard.fullDashboard')}
          actionLabel={t('venueApp.dashboard.open')}
          onAction={() => navigation.navigate('VenueManage')}
          testID="venue-dashboard-full"
          actionTestID="venue-dashboard-full-open"
        />
        <SectionHeader
          title={t('venueApp.dashboard.allOptions')}
          actionLabel={t('venueApp.dashboard.open')}
          onAction={() => navigation.navigate('StudioTab')}
          testID="venue-dashboard-options"
          actionTestID="venue-dashboard-options-open"
        />
      </YStack>
      {emailGate.dialog}
    </VenueTabScreen>
  );
}
