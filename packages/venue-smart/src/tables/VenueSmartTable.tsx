import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import TableDetailBody from './TableDetailBody';

export interface VenueSmartTableProps extends VenueSmartHostProps {
  /** The table the host's route names. */
  tableId: string;
}

/**
 * One table, the Venue Studio app's table screen on the web: its details and
 * Edit, its status, its open bill while POS is on (View order opens it on the
 * counter), its QR (download, print, a new one) and its automations while
 * Table QR is on, its history and Delete, which goes back to the tables
 * through `onNavigate`.
 */
export default function VenueSmartTable({ tableId, logger, onNavigate }: Readonly<VenueSmartTableProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.TABLES)} testId="venue-smart-table">
        {(isOn) => <TableDetailBody tableId={tableId} isOn={isOn} />}
      </SmartGate>
    </SmartHost>
  );
}
