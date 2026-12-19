import { anyVenueCameraOn } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import { LiveServer, type VenueLiveServer } from './live/liveServer';
import CameraDetailBody from './CameraDetailBody';

export interface VenueSmartCameraProps extends VenueSmartHostProps {
  /** The camera the host's route names. */
  cameraId: string;
  /** The host's Duncit server, for the live picture. */
  live: VenueLiveServer;
}

/**
 * One camera: its live picture, status with pause / resume, its counting line or table zones
 * (drawn with the mouse, a finger or typed), its local AI settings, rename and
 * delete, which goes back to the cameras through `onNavigate`.
 */
export default function VenueSmartCamera({ cameraId, live, logger, onNavigate }: Readonly<VenueSmartCameraProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <LiveServer server={live}>
        <SmartGate on={anyVenueCameraOn} testId="venue-smart-camera">
          {(isOn) => <CameraDetailBody cameraId={cameraId} isOn={isOn} />}
        </SmartGate>
      </LiveServer>
    </SmartHost>
  );
}
