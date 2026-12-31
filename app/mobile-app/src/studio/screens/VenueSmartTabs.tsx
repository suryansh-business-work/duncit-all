import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { OrdersTabBody } from '@/venueSmart/orders/OrdersTabBody';
import { PlanGate } from '@/venueSmart/plans/PlanGate';
import { PosTabBody } from '@/venueSmart/pos/PosTabBody';
import { TablesTabBody } from '@/venueSmart/tables/TablesTabBody';

/*
  Venue Smart's tabs: the content the Duncit app also shows as its
  VenueSmartPos / VenueSmartKitchen / VenueSmartFloor screens, each behind the
  venue's plan.
*/
export function PosTab() {
  return (
    <PlanGate flags={[VENUE_SMART_FLAGS.POS]}>
      <PosTabBody />
    </PlanGate>
  );
}

export function OrdersTab() {
  return (
    <PlanGate flags={[VENUE_SMART_FLAGS.KITCHEN_ORDERS]}>
      <OrdersTabBody />
    </PlanGate>
  );
}

export function TablesTab() {
  return (
    <PlanGate flags={[VENUE_SMART_FLAGS.TABLES]}>
      <TablesTabBody />
    </PlanGate>
  );
}
