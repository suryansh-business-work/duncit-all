import { XStack } from 'tamagui';

import { StatTile, VenueSlotEarningsTiles } from '@/components/studio';
import { UpcomingBookingsCard } from '@/components/venue-pricing/UpcomingBookingsCard';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useVenueOwnerStats } from '@/hooks/useVenueOwnerStats';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { HighlightsSection } from './HighlightsSection';

/** The venue picked at the top: listed venues, capacity, status, today's figures, next bookings. */
export function VenueHighlights() {
  const { t } = useStudioCopy();
  const { venues, venue, venueId } = useMyVenues();
  const { stats } = useVenueOwnerStats(venueId);
  return (
    <HighlightsSection>
      <XStack gap={10}>
        <StatTile label={t('mweb.venueManagePage.listed')} value={venues.length} size="lg" />
        <StatTile label={t('mweb.common.capacity')} value={venue?.capacity || '-'} size="lg" />
        <StatTile label={t('mweb.venueManagePage.status')} value={venue?.status ?? '-'} />
      </XStack>
      {venue ? <VenueSlotEarningsTiles stats={stats} /> : null}
      {venue ? <UpcomingBookingsCard venueId={venue.id} /> : null}
    </HighlightsSection>
  );
}
