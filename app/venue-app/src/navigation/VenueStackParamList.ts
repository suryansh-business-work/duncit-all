import type { NavigatorScreenParams } from '@react-navigation/native';

import type { RootStackParamList } from '@/navigation/types';

import type { VenueTabParamList } from './tabs';

/**
 * Venue Studio's stack: the member app's route names (its screens navigate by
 * them) with `Home` holding this app's tabs, plus the venue-owner gate's own
 * screens.
 */
export type VenueStackParamList = Omit<RootStackParamList, 'Home'> & {
  Home: NavigatorScreenParams<VenueTabParamList> | undefined;
  VenueGateChecking: undefined;
  VenueGateError: undefined;
  NoVenue: undefined;
};
