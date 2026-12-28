import { VenueTypeSpaces } from '@duncit/availability-calendar';
import VenueSetupPage from './VenueSetupPage';

/** Venue Options > Type & Capacity: what kind of place it is, and its spaces. */
export default function TypeCapacityPage() {
  return (
    <VenueSetupPage
      titleKey="mweb.studioOptions.typeCapacity"
      hintKey="mweb.studioOptions.typeCapacityHint"
      testId="venue-type-capacity-page"
    >
      {(venue) => <VenueTypeSpaces key={venue.id} venueId={venue.id} surface="PORTALS" />}
    </VenueSetupPage>
  );
}
