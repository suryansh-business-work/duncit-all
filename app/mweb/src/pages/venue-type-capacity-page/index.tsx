import ApartmentRoundedIcon from '@mui/icons-material/ApartmentRounded';
import VenueSetupBody from '../venue-setup-shared/VenueSetupBody';
import VenueSetupFrame from '../venue-setup-shared/VenueSetupFrame';
import { useTranslation } from '../../i18n/useTranslation';
import { OpeningHoursForm } from './opening-hours-form';
import { TypeCapacityForm } from './type-capacity-form';

/**
 * Venue Options > Type, Capacity & Hours (/venues/type-capacity): the venue
 * type and its spaces (`updateVenueSetup`), then its daily hours and weekly
 * off days (`updateVenueSettings`), for the picked venue at any status. Each
 * card saves on its own — the Partner app's TypeCapacityPage and the native
 * VenueTypeCapacityScreen.
 */
export default function VenueTypeCapacityPage() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      icon={<ApartmentRoundedIcon fontSize="small" />}
      title={t('mweb.studioOptions.typeCapacity')}
      hint={t('mweb.studioOptions.typeCapacityHint')}
      testId="venue-type-capacity-page"
    >
      {(venue, refetch) => (
        <>
          <VenueSetupBody venueId={venue.id} testId="venue-type-capacity">
            {(setup) => <TypeCapacityForm {...setup} />}
          </VenueSetupBody>
          <OpeningHoursForm venueId={venue.id} settings={venue.settings} onSaved={refetch} />
        </>
      )}
    </VenueSetupFrame>
  );
}
