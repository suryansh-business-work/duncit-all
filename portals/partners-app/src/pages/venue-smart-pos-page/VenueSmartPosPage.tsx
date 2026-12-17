import { useNavigate } from 'react-router';
import { useVenueSmartCopy, VenueSmartPos } from '@duncit/venue-smart/pos';
import VenueFoodToolPage from '../../components/venue/VenueFoodToolPage';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { POS_SETTINGS_PATH } from './posPaths';
import { useUrlTab } from './useUrlTab';

/**
 * /venues/smart/pos: the picked food venue's counter POS (@duncit/venue-smart/pos)
 * — menu, bill and payment, the same server operations and rules as the Venue
 * Studio app's POS tab. The bills tab lives in the URL.
 */
export default function VenueSmartPosPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const navigate = useNavigate();
  const billsTab = useUrlTab();
  return (
    <VenueFoodToolPage title={t('venueSmartWebPos.nav.pos')} hint={t('venueSmartWebPos.nav.posHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')} testId="venue-smart-pos">
      {(venueId) => <VenueSmartPos venueId={venueId} {...host} onOpenSettings={() => navigate(POS_SETTINGS_PATH)} billsTab={billsTab} />}
    </VenueFoodToolPage>
  );
}
