import { useVenueSmartCopy } from '@duncit/venue-smart/pos';
import { VenueSmartPosSettings } from '@duncit/venue-smart/pos-settings';
import VenueFoodToolPage from '../../components/venue/VenueFoodToolPage';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { useUrlTab } from '../venue-smart-pos-page/useUrlTab';

/** /venues/smart/pos-settings: the picked food venue's counter set-up — staff and PINs, registers, shifts and today (@duncit/venue-smart/pos-settings). */
export default function VenueSmartPosSettingsPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const settingsTab = useUrlTab();
  return (
    <VenueFoodToolPage title={t('venueSmartWebPos.nav.settings')} hint={t('venueSmartWebPos.nav.settingsHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')} testId="venue-smart-pos-settings">
      {(venueId) => <VenueSmartPosSettings venueId={venueId} {...host} settingsTab={settingsTab} />}
    </VenueFoodToolPage>
  );
}
