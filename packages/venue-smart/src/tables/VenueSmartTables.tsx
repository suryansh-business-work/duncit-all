import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import TablesBoard from './TablesBoard';

export interface VenueSmartTablesProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
}

/**
 * Tables: a venue's floor plan from the web. Add, edit and delete tables, see
 * them by floor with their status, and the guests calling for staff. The same
 * server operations, rules and words as the Venue Studio app's Tables tab,
 * behind the same TABLES flag. A table opens through `onNavigate`.
 */
export default function VenueSmartTables({ venueId, logger, onNavigate }: Readonly<VenueSmartTablesProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.TABLES)} testId="venue-smart-tables">
        {(isOn) => <TablesBoard venueId={venueId} isOn={isOn} />}
      </SmartGate>
    </SmartHost>
  );
}
