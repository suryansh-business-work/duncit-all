import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';

import type { StudioVariant } from '@studio/variant/studioVariants';

/**
 * A studio app's bottom tabs. The first is named `HomeTab`, like the member
 * app's, so a member screen that sends the user "Home" lands on the dashboard.
 */
export type StudioTabParamList = {
  HomeTab: undefined;
  StudioTab: undefined;
  AccountTab: undefined;
};

export interface StudioTab {
  name: keyof StudioTabParamList;
  labelKey: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
}

export const STUDIO_TABS: readonly StudioTab[] = [
  { name: 'HomeTab', labelKey: 'studioApp.tabs.dashboard', icon: 'space-dashboard' },
  { name: 'StudioTab', labelKey: 'studioApp.tabs.studio', icon: 'apps' },
  { name: 'AccountTab', labelKey: 'studioApp.tabs.account', icon: 'person-outline' },
];

/** The tabs one app shows: Gig Jobs has no studio catalogue, so no Studio tab. */
export const tabsFor = (variant: StudioVariant): readonly StudioTab[] =>
  variant.mode ? STUDIO_TABS : STUDIO_TABS.filter((tab) => tab.name !== 'StudioTab');
