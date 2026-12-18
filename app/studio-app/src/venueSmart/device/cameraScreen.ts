import type { ComponentType } from 'react';

import { PhoneCameraScreen } from '../runtime/screens/PhoneCameraScreen';

/**
 * What a CAMERA or PROCESSOR device's Camera tab shows: the camera runtime's
 * "Count with this phone" (pick the camera this phone is, then count).
 */
export const DEVICE_CAMERA_SCREEN: ComponentType = PhoneCameraScreen;
