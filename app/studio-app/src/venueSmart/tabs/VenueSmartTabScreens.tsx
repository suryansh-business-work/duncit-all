import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { OrdersTabBody } from '@/venueSmart/orders/OrdersTabBody';
import { PlanGate } from '@/venueSmart/plans/PlanGate';
import { PosTabBody } from '@/venueSmart/pos/PosTabBody';
import { TablesTabBody } from '@/venueSmart/tables/TablesTabBody';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';

/**
 * Venue Smart's tabs: Venue Studio's tab frame (the venue picker, or a paired
 * device's venue, and the bell) around the content the Duncit app shows as its
 * VenueSmartPos / VenueSmartKitchen / VenueSmartFloor screens, each behind the
 * venue's plan.
 */
export function PosTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-pos-screen">
      <PlanGate flags={[VENUE_SMART_FLAGS.POS]}>
        <PosTabBody />
      </PlanGate>
    </StudioTabScreen>
  );
}

export function OrdersTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-orders-screen">
      <PlanGate flags={[VENUE_SMART_FLAGS.KITCHEN_ORDERS]}>
        <OrdersTabBody />
      </PlanGate>
    </StudioTabScreen>
  );
}

export function TablesTabScreen() {
  return (
    <StudioTabScreen testID="venue-smart-tables-screen">
      <PlanGate flags={[VENUE_SMART_FLAGS.TABLES]}>
        <TablesTabBody />
      </PlanGate>
    </StudioTabScreen>
  );
}
