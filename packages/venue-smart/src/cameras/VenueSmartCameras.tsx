import { anyVenueCameraOn } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import { LiveServer, type VenueLiveServer } from './live/liveServer';
import CamerasBoard from './CamerasBoard';

export interface VenueSmartCamerasProps extends VenueSmartHostProps {
  /** The venue the host's picker chose. */
  venueId: string;
  /** The host's Duncit server, for the live picture. */
  live: VenueLiveServer;
}

/**
 * Cameras: the venue's live view, its cameras and their state, and adding one:
 * another phone by one QR, or a network camera by its address on the venue's network (never its username or password, which
 * stay on the phone that runs it). The Venue Studio app's Cameras screen on
 * the web, shown while any camera kind is on. A camera opens through `onNavigate`.
 */
export default function VenueSmartCameras({ venueId, live, logger, onNavigate }: Readonly<VenueSmartCamerasProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <LiveServer server={live}>
        <SmartGate on={anyVenueCameraOn} testId="venue-smart-cameras">
          {(isOn) => <CamerasBoard venueId={venueId} isOn={isOn} />}
        </SmartGate>
      </LiveServer>
    </SmartHost>
  );
}
