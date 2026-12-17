import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import type { ToolTabControl } from '../pos/shared/useToolTab';
import OwnerKitchenBoard from './OwnerKitchenBoard';

export interface VenueSmartKitchenProps extends VenueSmartHostProps {
  /** The venue the host's picker chose (one that serves food). */
  venueId: string;
  /** The board's tab (active, ready, served) held in the host's URL; without it the tool keeps its own. */
  boardTab?: ToolTabControl;
}

/**
 * Kitchen board: the owner's live view of the venue's kitchen. The counter's
 * kitchen tickets (moved forward here) and the guests' QR food orders (read
 * only), filtered by station, kept fresh while open. The Venue Studio app's
 * Orders tab on the web, behind the same KITCHEN_ORDERS flag.
 */
export default function VenueSmartKitchen({ venueId, logger, onNavigate, boardTab }: Readonly<VenueSmartKitchenProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.KITCHEN_ORDERS)} testId="venue-smart-kitchen">
        {() => <OwnerKitchenBoard venueId={venueId} tab={boardTab} />}
      </SmartGate>
    </SmartHost>
  );
}
