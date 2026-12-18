import type { VenueDeviceRole as DeviceRole } from '@duncit/utils';

import { VenueDeviceRole } from '@/generated/graphql/graphql';

import { DEVICE_ROLE_COPY, type DeviceRoleCopy } from '@/venueSmart/devices/deviceRoles';

/** The shared role list's names, as the API enum spells them. */
const API_ROLE: Readonly<Record<DeviceRole, VenueDeviceRole>> = {
  MANAGER: VenueDeviceRole.Manager,
  REGISTER: VenueDeviceRole.Register,
  KITCHEN: VenueDeviceRole.Kitchen,
  CAMERA: VenueDeviceRole.Camera,
  PROCESSOR: VenueDeviceRole.Processor,
};

/** A job in plain words and its icon: the same copy the owner's Devices screen uses. */
export const roleCopyOf = (role: DeviceRole): DeviceRoleCopy => DEVICE_ROLE_COPY[API_ROLE[role]];
