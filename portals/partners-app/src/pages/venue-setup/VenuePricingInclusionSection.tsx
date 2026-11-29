import { useMemo } from 'react';
import { Card, CardContent } from '@mui/material';
import { VenuePricingInclusionCard } from '@duncit/availability-calendar';
import type { SetupVenue } from './VenueSetupPage';

/**
 * Fees & Minimum Spend > Venue offer pricing, for the venue picked on the page:
 * whether prices offered for it already include its GST and Duncit's
 * commission. The switches come from the page's own venue read (MY_VENUES), so
 * the page holds one `myVenues` query; the save answers with the Venue, which
 * updates that read in place. The same card mWeb and the native app show.
 */
export default function VenuePricingInclusionSection({
  venue,
}: Readonly<{ venue: Pick<SetupVenue, 'id' | 'venue_gst_inclusive' | 'venue_commission_inclusive'> }>) {
  // Keyed off the stored VALUES: a background refresh hands back a fresh
  // object, and a new `own` would reset the form and wipe an unsaved change.
  const gst = venue.venue_gst_inclusive ?? null;
  const commission = venue.venue_commission_inclusive ?? null;
  const own = useMemo(() => ({ venue_gst_inclusive: gst, venue_commission_inclusive: commission }), [gst, commission]);

  return (
    <Card variant="outlined" data-testid="venue-pricing-inclusion-card">
      <CardContent>
        <VenuePricingInclusionCard venueId={venue.id} own={own} />
      </CardContent>
    </Card>
  );
}
