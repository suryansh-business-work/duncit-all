import type { ComponentType } from 'react';

import { InsightsScreen } from './InsightsScreen';

/**
 * Venue Smart stack screens for footfall, table use and Venue Smart reports. Each screen takes no props (it reads
 * its params with useRoute) and is registered on both apps' stacks by
 * venueSmart/routes.ts.
 */
export type InsightsStackParamList = {
  VenueSmartInsights: undefined;
};

export const INSIGHTS_SCREENS: Readonly<Record<keyof InsightsStackParamList, ComponentType>> = {
  VenueSmartInsights: InsightsScreen,
};
