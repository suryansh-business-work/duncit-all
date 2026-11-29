import { useMemo } from 'react';
import { Card, CardContent } from '@mui/material';
import { VenuePricingInclusionCard } from '@duncit/availability-calendar';
import type { FeesVenue } from './queries';

/**
 * Fees & Minimum Spend > Venue offer pricing: whether prices offered for this
 * venue already include its GST and Duncit's commission. The save answers with
 * the venue, so the page's own read updates in place.
 */
export default function PricingInclusionSection({ venue }: Readonly<{ venue: FeesVenue }>) {
  // Keyed off the stored VALUES, not the object a refetch hands back fresh —
  // a new object would reset the form and wipe an unsaved change.
  const gst = venue.venue_gst_inclusive ?? null;
  const commission = venue.venue_commission_inclusive ?? null;
  const own = useMemo(() => ({ venue_gst_inclusive: gst, venue_commission_inclusive: commission }), [gst, commission]);
  return (
    <Card sx={{ overflow: 'visible' }} data-testid="venue-pricing-inclusion-card">
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <VenuePricingInclusionCard venueId={venue.id} own={own} />
      </CardContent>
    </Card>
  );
}
