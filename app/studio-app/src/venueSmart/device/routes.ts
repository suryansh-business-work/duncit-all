import type { ComponentType } from 'react';

import { PairDeviceScreen } from './PairDeviceScreen';

/**
 * The signed-out pairing screen (Venue Studio only). `code` is what a scanned
 * QR (`duncitvenue://pair?code=XXXXXX`) brings; the screen checks it at once.
 */
export type DeviceStackParamList = {
  PairDevice: { code?: string } | undefined;
};

export const DEVICE_PAIRING_SCREENS: Readonly<Record<keyof DeviceStackParamList, ComponentType>> = {
  PairDevice: PairDeviceScreen,
};

/** The pairing screen's path under the app's scheme: the QR's `duncitvenue://pair?code=…`. */
export const PAIR_DEVICE_PATH = 'pair';
