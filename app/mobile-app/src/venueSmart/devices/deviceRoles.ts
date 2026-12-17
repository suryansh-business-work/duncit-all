import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import {
  inVenueSmartOrder,
  VENUE_DEVICE_ROLE_COPY,
  VENUE_DEVICE_ROLE_ORDER,
  type VenueDeviceRoleCopy,
} from '@duncit/utils';

import { VenueDeviceRole, type VenueSmartDeviceRowFragment } from '@/generated/graphql/graphql';

import type { ChoiceRowOption } from './ChoiceRows';

export type VenueSmartDevice = VenueSmartDeviceRowFragment;

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** A role in plain words (the shared keys) and its icon. */
export interface DeviceRoleCopy extends VenueDeviceRoleCopy {
  icon: IconName;
}

/** The roles as this app's own values, in the shared order: the everyday ones first. */
export const DEVICE_ROLES: readonly VenueDeviceRole[] = inVenueSmartOrder(
  Object.values(VenueDeviceRole),
  VENUE_DEVICE_ROLE_ORDER,
);

export const DEVICE_ROLE_COPY: Readonly<Record<VenueDeviceRole, DeviceRoleCopy>> = {
  [VenueDeviceRole.Register]: { ...VENUE_DEVICE_ROLE_COPY.REGISTER, icon: 'point-of-sale' },
  [VenueDeviceRole.Kitchen]: { ...VENUE_DEVICE_ROLE_COPY.KITCHEN, icon: 'restaurant' },
  [VenueDeviceRole.Camera]: { ...VENUE_DEVICE_ROLE_COPY.CAMERA, icon: 'videocam' },
  [VenueDeviceRole.Manager]: { ...VENUE_DEVICE_ROLE_COPY.MANAGER, icon: 'admin-panel-settings' },
  [VenueDeviceRole.Processor]: { ...VENUE_DEVICE_ROLE_COPY.PROCESSOR, icon: 'memory' },
};

/** The roles as big choice rows, in plain words. */
export const deviceRoleOptions = (t: (key: string) => string): ChoiceRowOption<VenueDeviceRole>[] =>
  DEVICE_ROLES.map((role) => ({
    value: role,
    label: t(DEVICE_ROLE_COPY[role].labelKey),
    hint: t(DEVICE_ROLE_COPY[role].hintKey),
    icon: DEVICE_ROLE_COPY[role].icon,
  }));
