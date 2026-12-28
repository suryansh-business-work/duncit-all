import { VenueTypeSpaces } from '@duncit/availability-calendar';
import ApartmentRoundedIcon from '@mui/icons-material/ApartmentRounded';
import VenueSetupFrame from '../venue-setup-shared/VenueSetupFrame';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Venue Options > Type & Capacity (/venues/type-capacity): what kind of place
 * the picked venue is, and its spaces — the very editor the Partner app shows.
 * Native twin: VenueTypeCapacityScreen.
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
      {(venue) => <VenueTypeSpaces venueId={venue.id} surface="MWEB" />}
    </VenueSetupFrame>
  );
}
