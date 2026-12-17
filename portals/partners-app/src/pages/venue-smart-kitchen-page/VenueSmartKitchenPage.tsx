import { VenueSmartKitchen } from '@duncit/venue-smart/kitchen';
import { useVenueSmartCopy } from '@duncit/venue-smart/pos';
import VenueFoodToolPage from '../../components/venue/VenueFoodToolPage';
import { useVenueSmartHost } from '../venue-smart-common/useVenueSmartHost';
import { useUrlTab } from '../venue-smart-pos-page/useUrlTab';

/**
 * /venues/smart/kitchen: the picked food venue's live kitchen board
 * (@duncit/venue-smart/kitchen). The staff TV screen (/kitchen) is a separate
 * page with its own sign-in.
 */
export default function VenueSmartKitchenPage() {
  const { t } = useVenueSmartCopy();
  const host = useVenueSmartHost();
  const boardTab = useUrlTab();
  return (
    <VenueFoodToolPage title={t('venueSmartWebPos.nav.kitchen')} hint={t('venueSmartWebPos.nav.kitchenHint')} noFoodMessage={t('venueSmartWebPos.common.noFood')} testId="venue-smart-kitchen">
      {(venueId) => <VenueSmartKitchen venueId={venueId} {...host} boardTab={boardTab} />}
    </VenueFoodToolPage>
  );
}
