import { LoadStates } from '@/venueSmart/devices/LoadStates';
import { useRuntimeCamera } from '../useRuntimeCameras';
import { CountingView } from './CountingView';

interface Props {
  cameraId: string;
  token: string;
  onStop: () => void;
}

/** One camera, loaded fresh and kept fresh: a door line or table boxes drawn on the owner's phone take effect here by themselves. */
export function CountingPanel({ cameraId, token, onStop }: Readonly<Props>) {
  const camera = useRuntimeCamera(cameraId, token);
  return (
    <LoadStates state={camera} testID="venue-smart-runtime-camera">
      {camera.data ? <CountingView camera={camera.data} token={token} onStop={onStop} /> : null}
    </LoadStates>
  );
}
