import { OrdersTabBody } from '@/venueSmart/orders/OrdersTabBody';
import { PosTabBody } from '@/venueSmart/pos/PosTabBody';
import { TablesTabBody } from '@/venueSmart/tables/TablesTabBody';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';

/**
 * Venue Smart's tabs: Venue Studio's tab frame (the venue picker, or a paired
 * device's venue, and the bell) around the content the Duncit app shows as its
 * VenueSmartPos / VenueSmartKitchen / VenueSmartFloor screens.
 */
export function PosTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-pos-screen">
      <PosTabBody />
    </StudioTabScreen>
  );
}

export function OrdersTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-orders-screen">
      <OrdersTabBody />
    </StudioTabScreen>
  );
}

export function TablesTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-tables-screen">
      <TablesTabBody />
    </StudioTabScreen>
  );
}
