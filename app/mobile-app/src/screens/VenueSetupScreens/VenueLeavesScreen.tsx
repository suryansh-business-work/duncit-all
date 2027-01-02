import { VenueLeavesCard } from '@/components/venue-setup/leaves/VenueLeavesCard';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/** Venue Options → Leaves & Holidays (/venues/leaves): the dates the picked venue is closed. */
export function VenueLeavesScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.leaves')}
      hint={t('partners.venueSetup.leavesIntro')}
      testID="venue-leaves-screen"
    >
      {(venue, refetch) => (
        <VenueLeavesCard venueId={venue.id} holidays={venue.settings.holidays} onSaved={refetch} />
      )}
    </VenueSetupFrame>
  );
}
