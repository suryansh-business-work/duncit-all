import { OpeningHoursCard } from '@duncit/availability-calendar';
import VenueSetupPage from './VenueSetupPage';

/** Venue Options > Opening hours: when the venue opens, and its weekly days off. */
export default function OpeningHoursPage() {
  return (
    <VenueSetupPage
      titleKey="mweb.studioOptions.openingHours"
      hintKey="mweb.studioOptions.openingHoursHint"
      testId="venue-opening-hours-page"
    >
      {(venue, refetch) => (
        <OpeningHoursCard key={venue.id} venueId={venue.id} settings={venue.settings} onSaved={refetch} />
      )}
    </VenueSetupPage>
  );
}
