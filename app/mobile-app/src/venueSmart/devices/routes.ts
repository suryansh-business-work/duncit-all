import type { ComponentType } from 'react';

import { DevicesScreen } from './DevicesScreen';

/**
 * Venue Smart stack screens for pairing and managing the venue's phones and tablets. Each screen takes no props (it reads
 * its params with useRoute) and is registered on both apps' stacks by
 * venueSmart/routes.ts.
 */
export type DevicesStackParamList = {
  VenueSmartDevices: undefined;
};

export const DEVICES_SCREENS: Readonly<Record<keyof DevicesStackParamList, ComponentType>> = {
  VenueSmartDevices: DevicesScreen,
};
