import { useNavigate, useSearchParams } from 'react-router';
import { venueSmartBillOf } from '@duncit/venue-smart/common';
import { VenueSmartKitchen } from '@duncit/venue-smart/kitchen';
import { useVenueSmartCopy, VenueSmartPos } from '@duncit/venue-smart/pos';
import { VenueSmartPosSettings } from '@duncit/venue-smart/pos-settings';
import SmartFrame from './SmartFrame';
import { POS_SETTINGS_PATH } from './smartOptions';
import { useTabParamValue } from '@duncit/tabs';
import { useVenueSmartHost } from './useVenueSmartHost';

/**
 * /venues/smart/pos: the picked food venue's counter POS (@duncit/venue-smart/pos)
 * — menu, bill and payment, as on the Partners console. The bills tab lives in
 * the URL, and so does the bill a table's View order opens.
 */
export function VenueSmartPosPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const navigate = useNavigate();
  const billsTab = useTabParamValue();
  const [params] = useSearchParams();
  return (
    <SmartFrame option="smart-pos" info={t('venueSmartWebPos.nav.posHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')}>
      {(venueId) => <VenueSmartPos venueId={venueId} {...host} onOpenSettings={() => navigate(POS_SETTINGS_PATH)} billsTab={billsTab} openBillId={venueSmartBillOf(params, venueId)} />}
    </SmartFrame>
  );
}

/** /venues/smart/kitchen: the picked food venue's live kitchen board (@duncit/venue-smart/kitchen); its board tab lives in the URL. */
export function VenueSmartKitchenPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const boardTab = useTabParamValue();
  return (
    <SmartFrame option="smart-kitchen" info={t('venueSmartWebPos.nav.kitchenHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')}>
      {(venueId) => <VenueSmartKitchen venueId={venueId} {...host} boardTab={boardTab} />}
    </SmartFrame>
  );
}

/** /venues/smart/pos-settings: the picked food venue's counter set-up — staff and PINs, registers, shifts and today (@duncit/venue-smart/pos-settings). */
export function VenueSmartPosSettingsPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const settingsTab = useTabParamValue();
  return (
    <SmartFrame option="smart-pos-settings" info={t('venueSmartWebPos.nav.settingsHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')}>
      {(venueId) => <VenueSmartPosSettings venueId={venueId} {...host} settingsTab={settingsTab} />}
    </SmartFrame>
  );
}
