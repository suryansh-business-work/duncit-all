import { Stack } from '@mui/material';
import { VenueFoodOrders, VenueKitchenScreens } from '@duncit/venue-food';
import { useTranslation } from '@duncit/shell';
import VenueFoodToolPage from '../../components/venue/VenueFoodToolPage';

/** The staff screens live on this console, so its own origin keeps a staging link on staging. */
const screenUrl = (path: string) => `${globalThis.location.origin}${path}`;

/**
 * Food Orders — the paid orders guests placed by scanning the selected venue's
 * QR. The owner moves each one through the kitchen, or cancels it with a full
 * refund. The board is @duncit/venue-food's, the same one mWeb and the Venues
 * console mount. Below it, Order screens: a link and a login for each staff
 * role, opened on this console's /kitchen route.
 */
export default function VenueFoodOrdersPage() {
  const { t } = useTranslation();
  return (
    <VenueFoodToolPage
      title={t('mweb.studioOptions.foodOrders')}
      hint={t('mweb.studioOptions.foodOrdersHint')}
      noFoodMessage={t('venueFoodOwner.orders.noFood')}
      testId="venue-food-orders"
    >
      {(venueId) => (
        <Stack spacing={2.5}>
          <VenueFoodOrders venueId={venueId} surface="partners-app" />
          <VenueKitchenScreens venueId={venueId} screenUrl={screenUrl} />
        </Stack>
      )}
    </VenueFoodToolPage>
  );
}
