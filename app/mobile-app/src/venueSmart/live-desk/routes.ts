import type { ComponentType } from 'react';

import { LiveDeskScreen } from './LiveDeskScreen';

/** Venue Smart's Live Desk stack screen, registered on both apps' stacks by venueSmart/routes.ts. */
export type LiveDeskStackParamList = {
  VenueSmartLiveDesk: undefined;
};

export const LIVE_DESK_SCREENS: Readonly<Record<keyof LiveDeskStackParamList, ComponentType>> = {
  VenueSmartLiveDesk: LiveDeskScreen,
};
