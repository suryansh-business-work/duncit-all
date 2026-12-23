import type { ComponentType } from 'react';

import { ReputationScreen } from './ReputationScreen';

/**
 * Venue Smart stack screen for Reviews & ratings. It takes no props and is
 * registered on both apps' stacks by venueSmart/routes.ts.
 */
export type ReputationStackParamList = {
  VenueSmartReputation: undefined;
};

export const REPUTATION_SCREENS: Readonly<Record<keyof ReputationStackParamList, ComponentType>> = {
  VenueSmartReputation: ReputationScreen,
};
