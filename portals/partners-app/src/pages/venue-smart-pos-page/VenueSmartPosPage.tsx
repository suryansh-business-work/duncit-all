import { useNavigate, useSearchParams } from 'react-router';
import { venueSmartBillOf } from '@duncit/venue-smart/common';
import { useVenueSmartCopy, VenueSmartPos } from '@duncit/venue-smart/pos';
import VenueFoodToolPage from '../../components/venue/VenueFoodToolPage';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { POS_SETTINGS_PATH } from './posPaths';
import { useTabParamValue } from '@duncit/tabs';

/**
 * /venues/smart/pos: the picked food venue's counter POS (@duncit/venue-smart/pos)
 * — menu, bill and payment, the same server operations and rules as the Venue
 * Studio app's POS tab. The bills tab lives in the URL, and so does the bill a
 * table's View order opens.
 */
export default function VenueSmartPosPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const navigate = useNavigate();
  const billsTab = useTabParamValue();
  const [params] = useSearchParams();
  return (
    <VenueFoodToolPage title={t('venueSmartWebPos.nav.pos')} hint={t('venueSmartWebPos.nav.posHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')} testId="venue-smart-pos">
      {(venueId) => <VenueSmartPos venueId={venueId} {...host} onOpenSettings={() => navigate(POS_SETTINGS_PATH)} billsTab={billsTab} openBillId={venueSmartBillOf(params, venueId)} />}
    </VenueFoodToolPage>
  );
}
