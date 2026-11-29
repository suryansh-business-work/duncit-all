import { Stack } from '@mui/material';
import { VenueBookingOffers } from './booking-offers';
import { VenuePricingPartEditor } from '@duncit/availability-calendar';
import VenueSetupPage from './VenueSetupPage';
import VenuePricingInclusionSection from './VenuePricingInclusionSection';

/**
 * Venue Options > Fees & Minimum Spend — the venue's one pricing setup: its
 * booking offers and minimum spend (the rules a host's offer must meet), then
 * the cleaning and pet fees, deposit and GST added to the price, then whether
 * an offered price already includes the venue's GST and Duncit's commission.
 * Each part saves on its own, so no save can overwrite another.
 */
export default function FeesPage() {
  return (
    <VenueSetupPage titleKey="mweb.studioOptions.venueFees" hintKey="mweb.studioOptions.venueFeesHint" testId="venue-fees-page">
      {(venue) => (
        <Stack spacing={2.5} key={venue.id}>
          <VenueBookingOffers venueId={venue.id} />
          <VenuePricingPartEditor venueId={venue.id} part="fees" />
          <VenuePricingInclusionSection venueId={venue.id} />
        </Stack>
      )}
    </VenueSetupPage>
  );
}
