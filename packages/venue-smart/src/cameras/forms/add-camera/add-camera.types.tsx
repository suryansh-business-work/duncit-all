import type { VenueCameraKind, VenueCameraPurpose } from '@duncit/gql-types';
import type { AddVenueCameraValues } from '@duncit/forms/schemas';

/**
 * Adding a camera: the shared Venue Smart rules (@duncit/forms/schemas), with
 * a LAN address only and never a username or a password, as the app and the
 * server's saveVenueCameraSource check.
 */
export { addVenueCameraDefaults, makeAddVenueCameraSchema, toVenueCameraInputs, VENUE_CAMERA_TEXT_MAX } from '@duncit/forms/schemas';

export type AddCameraValues = AddVenueCameraValues<VenueCameraKind, VenueCameraPurpose>;

/** What an unpicked kind and purpose are sent as: a door phone. */
export const CAMERA_INPUT_DEFAULTS = { phone: 'PHONE', entry: 'ENTRY' } as const;
