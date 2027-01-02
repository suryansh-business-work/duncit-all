import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded';
import VenueSetupFrame from '../venue-setup-shared/VenueSetupFrame';
import { useTranslation } from '../../i18n/useTranslation';
import VenueLeavesCard from './VenueLeavesCard';

/**
 * Venue Options > Leaves & Holidays (/venues/leaves): the dates the picked
 * venue is closed, at any status — the Partner app's LeavesPage and the
 * native VenueLeavesScreen.
 */
export default function VenueLeavesPage() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      icon={<EventBusyRoundedIcon fontSize="small" />}
      title={t('mweb.studioOptions.leaves')}
      hint={t('partners.venueSetup.leavesIntro')}
      testId="venue-leaves-page"
    >
      {(venue, refetch) => (
        <VenueLeavesCard venueId={venue.id} holidays={venue.settings?.holidays ?? []} onSaved={refetch} />
      )}
    </VenueSetupFrame>
  );
}
