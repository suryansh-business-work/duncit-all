import type { ComponentType } from 'react';

import { VenuePlansScreen } from './VenuePlansScreen';

/** The stack screen of a venue's plan (Studio → Plans). It takes no props. */
export type PlansStackParamList = {
  VenuePlans: undefined;
};

export const PLANS_SCREENS: Readonly<Record<keyof PlansStackParamList, ComponentType>> = {
  VenuePlans: VenuePlansScreen,
};
