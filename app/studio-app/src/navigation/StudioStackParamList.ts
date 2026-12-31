import type { NavigatorScreenParams } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';
import type { DeviceStackParamList } from '@studio/venueSmart/device/routes';
import type { RuntimeStackParamList } from '@studio/venueSmart/runtime/routes';

import type { StudioTabParamList } from '@/studio/tabs/tabs';

/**
 * A studio app's stack: the member app's route names (its screens navigate by
 * them, Venue Smart's included) with `Home` holding this app's tabs, plus the
 * access gate's own screens, the device pairing screen and the camera
 * runtime's "Count with this phone" (Venue Studio).
 */
export type StudioStackParamList = Omit<RootStackParamList, 'Home'> & {
  Home: NavigatorScreenParams<StudioTabParamList> | undefined;
  StudioGateChecking: undefined;
  StudioGateError: undefined;
  NoAccess: undefined;
} & DeviceStackParamList &
  RuntimeStackParamList;
