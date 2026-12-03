import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded';
import VenueSetupBody from '../venue-setup-shared/VenueSetupBody';
import VenueSetupFrame from '../venue-setup-shared/VenueSetupFrame';
import { useTranslation } from '../../i18n/useTranslation';
import AmenitiesCard from './AmenitiesCard';

/**
 * Venue Options > Amenities & Security (/venues/amenities): facilities,
 * amenities and safety for the picked venue, at any status — the Partner
 * app's AmenitiesPage and the native VenueAmenitiesScreen.
 */
export default function VenueAmenitiesPage() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      icon={<ChecklistRoundedIcon fontSize="small" />}
      title={t('mweb.studioOptions.amenities')}
      hint={t('mweb.studioOptions.amenitiesHint')}
      testId="venue-amenities-page"
    >
      {(venue) => (
        <VenueSetupBody venueId={venue.id} testId="venue-amenities">
          {(setup) => <AmenitiesCard {...setup} />}
        </VenueSetupBody>
      )}
    </VenueSetupFrame>
  );
}
