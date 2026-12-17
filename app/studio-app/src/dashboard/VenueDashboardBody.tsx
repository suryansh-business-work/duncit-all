import type { PartnerStudioMode } from '@duncit/utils';

import { useMyVenues } from '@/hooks/useMyVenues';
import type { StudioVariant } from '@studio/variant/studioVariants';
import { VenueSmartLiveCard } from '@/venueSmart/insights/VenueSmartLiveCard';

import { StudioDashboardBody } from './StudioDashboardBody';

/**
 * Venue Studio's home: the venue picked at the top (the same pick every venue
 * screen shares), handed to the dashboard so its earnings and figures are that
 * venue's. Venue Smart's live card (people inside, tables in use) leads it, and
 * shows only when one of its features is switched on.
 */
export function VenueDashboardBody({
  studio,
  mode,
}: Readonly<{ studio: StudioVariant; mode: PartnerStudioMode }>) {
  const { venue } = useMyVenues();
  return (
    <>
      <VenueSmartLiveCard venueId={venue?.id ?? null} />
      <StudioDashboardBody studio={studio} studioId="venue" mode={mode} venue={venue} />
    </>
  );
}
