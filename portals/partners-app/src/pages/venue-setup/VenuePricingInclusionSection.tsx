import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, CircularProgress, Stack } from '@mui/material';
import { VenuePricingInclusionCard } from '@duncit/availability-calendar';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { MY_VENUES_PRICING_INCLUSION, type PricingInclusionVenue } from './queries';

/**
 * Fees & Minimum Spend > Venue offer pricing, for the venue picked on the page:
 * whether prices offered for it already include its GST and Duncit's
 * commission. The same card mWeb and the native app show.
 */
export default function VenuePricingInclusionSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ myVenues: PricingInclusionVenue[] }>(MY_VENUES_PRICING_INCLUSION, {
    fetchPolicy: 'cache-and-network',
  });
  const venue = data?.myVenues.find((entry) => entry.id === venueId);
  // Keyed off the stored VALUES: a background refresh hands back a fresh
  // object, and a new `own` would reset the form and wipe an unsaved change.
  const gst = venue?.venue_gst_inclusive ?? null;
  const commission = venue?.venue_commission_inclusive ?? null;
  const own = useMemo(() => ({ venue_gst_inclusive: gst, venue_commission_inclusive: commission }), [gst, commission]);

  let body: ReactNode;
  if (venue) {
    body = <VenuePricingInclusionCard venueId={venueId} own={own} />;
  } else if (loading) {
    body = (
      <Stack sx={{ alignItems: 'center', py: 3 }}>
        <CircularProgress size={24} aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  } else {
    body = (
      <Alert severity="error" data-testid="venue-pricing-inclusion-load-failed">
        {error ? parseApiError(error) : t('partners.venueSetup.loadFailed')}
      </Alert>
    );
  }

  return (
    <Card variant="outlined" data-testid="venue-pricing-inclusion-card">
      <CardContent>{body}</CardContent>
    </Card>
  );
}
