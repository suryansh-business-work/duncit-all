import { anyVenueCameraOn } from '@duncit/utils';
import { SmartHost, type VenueSmartHostProps } from '../common/host';
import SmartGate from '../common/SmartGate';
import CameraDetailBody from './CameraDetailBody';

export interface VenueSmartCameraProps extends VenueSmartHostProps {
  /** The camera the host's route names. */
  cameraId: string;
}

/**
 * One camera: status with pause / resume, its counting line or table zones
 * (drawn with the mouse, a finger or typed), its local AI settings, rename and
 * delete, which goes back to the cameras through `onNavigate`.
 */
export default function VenueSmartCamera({ cameraId, logger, onNavigate }: Readonly<VenueSmartCameraProps>) {
  return (
    <SmartHost logger={logger} onNavigate={onNavigate}>
      <SmartGate on={anyVenueCameraOn} testId="venue-smart-camera">
        {(isOn) => <CameraDetailBody cameraId={cameraId} isOn={isOn} />}
      </SmartGate>
    </SmartHost>
  );
}
