import { useMutation } from '@apollo/client/react';
import { renamedVenueCameraInput } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SAVE_CAMERA, type CameraDetail } from './cameras.documents';
import { readdressedVenueCameraInput, type CameraAddressValues } from './forms/camera-address';

/**
 * The two changes an owner makes to a saved camera, its name and its address;
 * everything else is sent back as the server holds it. Each resolves true when
 * the server took it, and a refusal is in `action.error`.
 */
export function useCameraSave(camera: CameraDetail) {
  const { t } = useFloorCopy();
  const [save] = useMutation(WEB_SAVE_CAMERA);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'manageCamera');
  const rename = async ({ name }: { name: string }) =>
    (await action.run(() => save({ variables: { input: renamedVenueCameraInput(camera, name.trim()) } }))) !== null;
  const readdress = async (values: CameraAddressValues) =>
    (await action.run(() => save({ variables: { input: readdressedVenueCameraInput(camera, values) } }))) !== null;
  return { action, rename, readdress };
}
