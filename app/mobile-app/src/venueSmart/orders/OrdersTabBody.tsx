import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { OrdersBoard } from './OrdersBoard';

/**
 * The kitchen board of QR food orders and counter tickets. Venue Studio shows
 * it as its Orders tab, the Duncit app as the Kitchen orders screen
 * (VenueSmartKitchen).
 */
export function OrdersTabBody() {
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.KITCHEN_ORDERS)}>
      <OrdersBoard />
    </VenueSmartGate>
  );
}
