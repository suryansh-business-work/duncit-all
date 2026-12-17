import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { PosHome } from './PosHome';
import { PosVenue } from './PosVenue';

/**
 * Venue Smart's POS home: open the till, start a bill, see the open bills,
 * close the shift. Venue Studio shows it as its POS tab, the Duncit app as the
 * POS counter screen (VenueSmartPos).
 */
export function PosTabBody() {
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.POS)}>
      <PosVenue>{(venueId) => <PosHome venueId={venueId} />}</PosVenue>
    </VenueSmartGate>
  );
}
