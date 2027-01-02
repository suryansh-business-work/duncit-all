import { useQuery } from '@apollo/client/react';
import { Box } from '@mui/material';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import { VenueCalendar } from '@duncit/availability-calendar';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';
import { MY_VENUES_CALENDAR } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';

/**
 * Venue Options > Calendar (/venues/calendar): the picked venue's month — its
 * bookings, blocked dates and holidays, no prices. A date opens a drawer that
 * blocks it or marks it a holiday. The calendar is the one the Partner app's
 * Calendar page mounts; a holiday writes the venue's settings, so the list is
 * re-read and the calendar dims for that round trip.
 */
export default function VenueCalendarPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(MY_VENUES_CALENDAR, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(venues);

  return (
    <VenuePageFrame
      icon={<CalendarMonthRoundedIcon fontSize="small" />}
      title={t('mweb.studioOptions.venueCalendar')}
      venues={venues}
      venue={venue}
      onSelect={selectVenue}
      loading={loading && !data}
      refreshing={loading && !!data}
      error={error}
      noVenuesMessage={t('mweb.venueSettingsPage.noVenues')}
    >
      {venue && (
        <Box key={venue.id} sx={RISE_CHILDREN_SX}>
          <VenueCalendar venueId={venue.id} holidays={venue.settings?.holidays ?? []} onVenueChanged={refetch} />
        </Box>
      )}
    </VenuePageFrame>
  );
}
