import { useFloorCopy } from '@duncit/venue-smart/common';
import { VenueSmartInsights } from '@duncit/venue-smart/insights';
import DateField from '../../components/DateField';
import SmartFrame from '../venue-smart-common/SmartFrame';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';

/** /venues/smart/insights: visitors and table use over a period (@duncit/venue-smart/insights), with the console's own date picker. */
export default function VenueSmartInsightsPage() {
  const { t } = useFloorCopy();
  const host = useVenueSmartHost();
  return (
    <SmartFrame title={t('venueSmartWebFloor.nav.insights')} hint={t('venueSmartWebFloor.nav.insightsHint')} testId="venue-smart-insights">
      {(venueId) => <VenueSmartInsights venueId={venueId} DateField={DateField} {...host} />}
    </SmartFrame>
  );
}
