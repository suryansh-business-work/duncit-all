import type { StrategicType } from '@duncit/gql-types';

/** The three tabs of Strategic Onboarding, as they read in the address bar. */
export const STRATEGIC_TABS = ['hosts', 'venues', 'communities'] as const;
export type StrategicTab = (typeof STRATEGIC_TABS)[number];

export const STRATEGIC_TAB_TYPE: Readonly<Record<StrategicTab, StrategicType>> = { hosts: 'HOST', venues: 'VENUE', communities: 'COMMUNITY' };

const TABS: ReadonlySet<string> = new Set(STRATEGIC_TABS);
export const isStrategicTab = (value: string): value is StrategicTab => TABS.has(value);

/** What the search box of each tab says. */
export const SEARCH_KEY: Readonly<Record<StrategicType, string>> = {
  HOST: 'strategic.anchors.searchHost',
  VENUE: 'strategic.anchors.searchVenue',
  COMMUNITY: 'strategic.anchors.searchCommunity',
};
