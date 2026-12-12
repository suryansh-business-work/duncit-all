import type { NavigatorScreenParams } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

import type { StudioTabParamList } from './tabs';

/**
 * A studio app's stack: the member app's route names (its screens navigate by
 * them) with `Home` holding this app's tabs, plus the access gate's own
 * screens.
 */
export type StudioStackParamList = Omit<RootStackParamList, 'Home'> & {
  Home: NavigatorScreenParams<StudioTabParamList> | undefined;
  StudioGateChecking: undefined;
  StudioGateError: undefined;
  NoAccess: undefined;
};
