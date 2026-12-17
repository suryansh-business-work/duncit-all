import type { ComponentType } from 'react';

import { VenueSmartKitchenScreen } from '../shared/VenueSmartEntryScreens';

/**
 * Venue Smart stack screens for the kitchen and orders board (KOT tickets per
 * station). Each screen takes no props (it reads its params with useRoute) and
 * is registered on both apps' stacks by venueSmart/routes.ts.
 */
export type OrdersStackParamList = {
  /** The kitchen board as a screen (Venue Studio also has it as its Orders tab). */
  VenueSmartKitchen: undefined;
};

export const ORDERS_SCREENS: Readonly<Record<keyof OrdersStackParamList, ComponentType>> = {
  VenueSmartKitchen: VenueSmartKitchenScreen,
};
