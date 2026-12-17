import type { ComponentType } from 'react';

import { PhoneCameraScreen } from './screens/PhoneCameraScreen';

/**
 * The camera runtime's stack screen: "Use this phone as a camera". It takes
 * no params (the paired phone's session says which venue). On a camera
 * device the same screen is the Camera tab (device/cameraScreen.ts).
 */
export type RuntimeStackParamList = {
  VenueSmartPhoneCamera: undefined;
};

export const RUNTIME_SCREENS: Readonly<Record<keyof RuntimeStackParamList, ComponentType>> = {
  VenueSmartPhoneCamera: PhoneCameraScreen,
};
