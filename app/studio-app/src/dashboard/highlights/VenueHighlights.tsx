import { Text, XStack } from 'tamagui';
import { formatMoney } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { UpcomingBookingsCard } from '@/components/venue-pricing/UpcomingBookingsCard';
import { useVenueOwnerStats } from '@/hooks/useVenueOwnerStats';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { HighlightsSection, type HighlightsProps } from './HighlightsSection';
import { InsightTile, PENDING_VALUE } from './InsightTile';

/**
 * The venue picked at the top: a word when it is not live yet, its pods in
 * the period, what waits on the owner, what is booked ahead, and the next
 * bookings.
 */
export function VenueHighlights({ earnings, venue }: Readonly<HighlightsProps>) {
  const { t } = useStudioCopy();
  const { stats } = useVenueOwnerStats(venue?.id ?? null);
  if (!venue) return null;
  const bookedValue = earnings
    ? formatMoney(stats.booked_earning, { symbol: earnings.currency, compact: true })
    : PENDING_VALUE;
  return (
    <HighlightsSection>
      {venue.status === 'APPROVED' ? null : (
        <SurfaceCard testID="venue-not-live">
          <Text fontSize={14} color="$color">
            {t('studioApp.dashboard.venue.notLive')}
          </Text>
        </SurfaceCard>
      )}
      <XStack gap={10}>
        <InsightTile
          testID="venue-pods"
          label={t('studioApp.dashboard.venue.pods')}
          value={earnings?.pods ?? PENDING_VALUE}
          hint={t('studioApp.dashboard.venue.podsHint')}
        />
        <InsightTile
          testID="venue-requests"
          label={t('studioApp.dashboard.venue.requests')}
          value={stats.pending_requests}
          hint={t('studioApp.dashboard.venue.requestsHint')}
        />
      </XStack>
      <XStack gap={10}>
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
