import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { TablesBoard } from './TablesBoard';

/**
 * Guests calling, the floor's tables and "Add table". Venue Studio shows it as
 * its Tables tab, the Duncit app as the Tables screen (VenueSmartFloor).
 */
export function TablesTabBody() {
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.TABLES)}>
      <TablesBoard />
    </VenueSmartGate>
  );
}
