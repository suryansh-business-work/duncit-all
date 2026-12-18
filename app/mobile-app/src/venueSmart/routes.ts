import type { ComponentType } from 'react';
import { STUDIO_OPTION_LIST } from '@duncit/utils';

import { ORDERS_SCREENS, type OrdersStackParamList } from './orders/routes';
import { POS_SCREENS, type PosStackParamList } from './pos/routes';
import { TABLES_SCREENS, type TablesStackParamList } from './tables/routes';
import { DEVICES_SCREENS, type DevicesStackParamList } from './devices/routes';
import { CAMERAS_SCREENS, type CamerasStackParamList } from './cameras/routes';
import { INSIGHTS_SCREENS, type InsightsStackParamList } from './insights/routes';
import { withVenuePick } from './shared/VenuePick';

/** Every Venue Smart stack screen's params, one part per feature folder. */
export type VenueSmartStackParamList = OrdersStackParamList &
  PosStackParamList &
  TablesStackParamList &
  DevicesStackParamList &
  CamerasStackParamList &
  InsightsStackParamList;

/** Every Venue Smart stack screen, by route name. Each screen checks its own feature flag. */
export const VENUE_SMART_SCREENS: Readonly<Record<keyof VenueSmartStackParamList, ComponentType>> =
  {
    ...ORDERS_SCREENS,
    ...POS_SCREENS,
    ...TABLES_SCREENS,
    ...DEVICES_SCREENS,
    ...CAMERAS_SCREENS,
    ...INSIGHTS_SCREENS,
  };

/** The Studio catalogue's Venue Smart options' screens (group `smart`), by route name. */
export const VENUE_SMART_ENTRY_ROUTES: ReadonlySet<string | undefined> = new Set(
  STUDIO_OPTION_LIST.VENUE.filter((item) => item.group === 'smart').map((item) => item.route),
);

/**
 * The same screens as the Duncit app registers them: each Studio option's
 * screen opens on the venue pick (withVenuePick), like the food desk. Venue
 * Studio registers VENUE_SMART_SCREENS as they are: its tabs pick the venue.
 */
export const MEMBER_VENUE_SMART_SCREENS: Readonly<
  Record<keyof VenueSmartStackParamList, ComponentType>
> = Object.fromEntries(
  Object.entries(VENUE_SMART_SCREENS).map(([name, screen]) => [
    name,
    VENUE_SMART_ENTRY_ROUTES.has(name) ? withVenuePick(screen) : screen,
  ]),
) as Record<keyof VenueSmartStackParamList, ComponentType>;
