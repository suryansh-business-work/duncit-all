import type { VenueCameraKind, VenueCameraPurpose } from '@duncit/gql-types';
import type { AddCameraValues } from '../add-camera/add-camera.types';

/**
 * Changing a saved network camera's address: the add form's own address rules
 * (@duncit/forms/schemas), checked like the server does; never a username or a password.
 */
export { makeVenueCameraAddressSchema, readdressedVenueCameraInput, venueCameraAddressDefaults } from '@duncit/forms/schemas';

/** The add form's values: only the address part is typed here. */
export type CameraAddressValues = AddCameraValues;

/** The saved camera the form opens on. */
export interface CameraAddressCamera {
  kind: VenueCameraKind;
  purpose: VenueCameraPurpose;
  network?: { host: string; port?: number | null; path?: string | null; channel?: number | null } | null;
}
