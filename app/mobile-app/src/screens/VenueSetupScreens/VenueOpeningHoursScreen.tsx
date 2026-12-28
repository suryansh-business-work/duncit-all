import { OpeningHoursCard } from '@/components/venue-setup/opening-hours/OpeningHoursCard';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/** Venue Options → Opening hours (/venues/opening-hours): when the picked venue opens, closes and takes its weekly day off. */
export function VenueOpeningHoursScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.openingHours')}
      hint={t('mweb.studioOptions.openingHoursHint')}
      testID="venue-opening-hours-screen"
    >
      {(venue, refetch) => (
        <OpeningHoursCard venueId={venue.id} settings={venue.settings} onSaved={refetch} />
      )}
    </VenueSetupFrame>
  );
}
