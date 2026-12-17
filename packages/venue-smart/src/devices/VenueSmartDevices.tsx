import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import DevicesBoard from './DevicesBoard';

export interface VenueSmartDevicesProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
}

/**
 * Phones and tablets: pair a device with a six-digit code (or its QR), see
 * which ones are online, rename them, change what they do, or remove them.
 * The Venue Studio app's Devices screen on the web, behind the same DEVICES flag.
 */
export default function VenueSmartDevices({ venueId, logger, onNavigate }: Readonly<VenueSmartDevicesProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={(isOn) => isOn(VENUE_SMART_FLAGS.DEVICES)} testId="venue-smart-devices">
        {() => <DevicesBoard venueId={venueId} />}
      </SmartGate>
    </SmartHost>
  );
}
