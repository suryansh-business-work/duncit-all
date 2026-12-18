import type { PartnerStudioMode } from '@duncit/utils';

import { useMyVenues } from '@/hooks/useMyVenues';
import type { StudioVariant } from '@studio/variant/studioVariants';
import { VenueSmartHome } from '@/venueSmart/home/VenueSmartHome';

import { StudioDashboardBody } from './StudioDashboardBody';

/**
 * Venue Studio's home: the venue picked at the top (the same pick every venue
 * screen shares), handed to the dashboard so its earnings and figures are that
 * venue's. Venue Smart leads it (today's sales, what needs doing, people
 * inside, cameras and quick links), each part only while its feature is on.
 */
export function VenueDashboardBody({
  studio,
  mode,
}: Readonly<{ studio: StudioVariant; mode: PartnerStudioMode }>) {
  const { venue } = useMyVenues();
  return (
    <>
      <VenueSmartHome venueId={venue?.id ?? null} />
      <StudioDashboardBody studio={studio} studioId="venue" mode={mode} venue={venue} />
    </>
  );
}
