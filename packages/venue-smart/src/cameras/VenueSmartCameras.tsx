import { anyVenueCameraOn } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import CamerasBoard from './CamerasBoard';

export interface VenueSmartCamerasProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
}

/**
 * Cameras: the venue's cameras, their state, and adding a network camera by
 * its address on the venue's network (never its username or password, which
 * stay on the phone that runs it). The Venue Studio app's Cameras screen on
 * the web, shown while any camera kind is on. A camera opens through `onNavigate`.
 */
export default function VenueSmartCameras({ venueId, logger, onNavigate }: Readonly<VenueSmartCamerasProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={anyVenueCameraOn} testId="venue-smart-cameras">
        {(isOn) => <CamerasBoard venueId={venueId} isOn={isOn} />}
      </SmartGate>
    </SmartHost>
  );
}
