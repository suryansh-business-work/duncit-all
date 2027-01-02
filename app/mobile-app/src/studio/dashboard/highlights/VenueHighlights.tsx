import { Text, XStack } from 'tamagui';
import { STUDIO_PENDING_VALUE, formatMoney } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { UpcomingBookingsCard } from '@/components/venue-pricing/UpcomingBookingsCard';
import { useVenueOwnerStats } from '@/hooks/useVenueOwnerStats';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { HighlightsSection, type HighlightsProps } from './HighlightsSection';
import { InsightTile } from './InsightTile';
import { useVenueEvents } from './useVenueEvents';

/**
 * The venue picked at the top: a word when it is not live yet, its events
 * (conducted, upcoming, live now), what waits on the owner, what is booked
 * ahead, and the next bookings.
 */
export function VenueHighlights({ earnings, venue }: Readonly<HighlightsProps>) {
  const { t } = useStudioCopy();
  const { stats } = useVenueOwnerStats(venue?.id ?? null);
  const events = useVenueEvents(venue?.id ?? null);
  if (!venue) return null;
  const bookedValue = earnings
    ? formatMoney(stats.booked_earning, { symbol: earnings.currency, compact: true })
    : STUDIO_PENDING_VALUE;
  return (
    <HighlightsSection>
      {venue.status === 'APPROVED' ? null : (
        <SurfaceCard testID="venue-not-live">
          <Text fontSize={14} color="$color">
            {t('studioApp.dashboard.venue.notLive')}
          </Text>
        </SurfaceCard>
      )}
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="venue-events-conducted"
          label={t('mweb.studioPods.eventsConducted')}
          value={events?.events_conducted ?? STUDIO_PENDING_VALUE}
          hint={t('mweb.studioPods.eventsConductedHint')}
        />
        <InsightTile
          testID="venue-events-upcoming"
          label={t('mweb.studioPods.bucketUpcoming')}
          value={events?.upcoming ?? STUDIO_PENDING_VALUE}
          hint={t('mweb.studioPods.eventsUpcomingHint')}
        />
      </XStack>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="venue-events-live"
          label={t('mweb.studioPods.bucketLive')}
          value={events?.ongoing ?? STUDIO_PENDING_VALUE}
          hint={t('mweb.studioPods.eventsLiveHint')}
        />
        <InsightTile
          testID="venue-requests"
          label={t('studioApp.dashboard.venue.requests')}
          value={stats.pending_requests}
          hint={t('studioApp.dashboard.venue.requestsHint')}
        />
      </XStack>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="venue-booked"
          label={t('studioApp.dashboard.venue.booked')}
          value={stats.booked_slots}
          hint={t('studioApp.dashboard.venue.bookedHint')}
        />
        <InsightTile
          testID="venue-booked-amount"
          label={t('studioApp.dashboard.venue.bookedValue')}
          value={bookedValue}
          hint={t('studioApp.dashboard.venue.bookedValueHint')}
        />
      </XStack>
      <UpcomingBookingsCard venueId={venue.id} />
    </HighlightsSection>
  );
}
