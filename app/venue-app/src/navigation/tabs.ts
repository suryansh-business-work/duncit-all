import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';

/**
 * Venue Studio's bottom tabs. The first is named `HomeTab`, like the member
 * app's, so a member screen that sends the user "Home" lands on the dashboard.
 */
export type VenueTabParamList = {
  HomeTab: undefined;
  StudioTab: undefined;
  AccountTab: undefined;
};

export interface VenueTab {
  name: keyof VenueTabParamList;
  labelKey: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
}

export const VENUE_TABS: readonly VenueTab[] = [
  { name: 'HomeTab', labelKey: 'venueApp.tabs.dashboard', icon: 'space-dashboard' },
  { name: 'StudioTab', labelKey: 'venueApp.tabs.studio', icon: 'apps' },
  { name: 'AccountTab', labelKey: 'venueApp.tabs.account', icon: 'person-outline' },
];
