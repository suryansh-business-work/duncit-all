import { OpeningHoursCard } from '@duncit/availability-calendar';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import VenueSetupFrame from '../venue-setup-shared/VenueSetupFrame';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Venue Options > Opening hours (/venues/opening-hours): when the picked venue
 * opens and closes, and its weekly days off — the very card the Partner app
 * shows. Native twin: VenueOpeningHoursScreen.
 */
export default function VenueOpeningHoursPage() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      icon={<ScheduleRoundedIcon fontSize="small" />}
      title={t('mweb.studioOptions.openingHours')}
      hint={t('mweb.studioOptions.openingHoursHint')}
      testId="venue-opening-hours-page"
    >
      {(venue, refetch) => <OpeningHoursCard venueId={venue.id} settings={venue.settings} onSaved={refetch} />}
    </VenueSetupFrame>
  );
}
