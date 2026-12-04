import { VenueCalendarCard } from '@/components/venue-setup/calendar/VenueCalendarCard';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/** Venue Options → Calendar (/venues/calendar): the picked venue's bookings, blocked dates and holidays. */
export function VenueCalendarScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.venueCalendar')}
      hint={t('mweb.studioOptions.venueCalendarHint')}
      testID="venue-calendar-screen"
    >
      {(venue, refetch) => (
        <VenueCalendarCard
          venueId={venue.id}
          holidays={venue.settings.holidays}
          onVenueChanged={refetch}
        />
      )}
    </VenueSetupFrame>
  );
}
