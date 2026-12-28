import type { ComponentType } from 'react';
import { STUDIO_OPTION_LIST } from '@duncit/utils';

import { ORDERS_SCREENS, type OrdersStackParamList } from './orders/routes';
import { POS_SCREENS, type PosStackParamList } from './pos/routes';
import { TABLES_SCREENS, type TablesStackParamList } from './tables/routes';
import { DEVICES_SCREENS, type DevicesStackParamList } from './devices/routes';
import { CAMERAS_SCREENS, type CamerasStackParamList } from './cameras/routes';
import { INSIGHTS_SCREENS, type InsightsStackParamList } from './insights/routes';
import { LIVE_DESK_SCREENS, type LiveDeskStackParamList } from './live-desk/routes';
import { REPUTATION_SCREENS, type ReputationStackParamList } from './reputation/routes';
import { withVenuePlan } from './plans/PlanGate';
import { PLANS_SCREENS, type PlansStackParamList } from './plans/routes';
import { withVenuePick } from './shared/VenuePick';

/** Every Venue Smart stack screen's params, one part per feature folder. */
export type VenueSmartStackParamList = OrdersStackParamList &
  PosStackParamList &
  TablesStackParamList &
  DevicesStackParamList &
  CamerasStackParamList &
  InsightsStackParamList &
  LiveDeskStackParamList &
  ReputationStackParamList &
  PlansStackParamList;

/** Every Venue Smart stack screen, by route name. Each screen checks its own feature flag. */
export const VENUE_SMART_SCREENS: Readonly<Record<keyof VenueSmartStackParamList, ComponentType>> =
  {
    ...ORDERS_SCREENS,
    ...POS_SCREENS,
    ...TABLES_SCREENS,
    ...DEVICES_SCREENS,
    ...CAMERAS_SCREENS,
    ...INSIGHTS_SCREENS,
    ...LIVE_DESK_SCREENS,
    ...REPUTATION_SCREENS,
    ...PLANS_SCREENS,
  };

type ScreenMap = Readonly<Record<keyof VenueSmartStackParamList, ComponentType>>;

/** The Studio catalogue's options that open one of these screens: the group `smart`, and Plans. */
const ENTRY_OPTIONS = new Map(
  STUDIO_OPTION_LIST.VENUE.filter((item) => String(item.route) in VENUE_SMART_SCREENS).map(
    (item) => [item.route, item],
  ),
);

/** Those options' screens, by route name. */
export const VENUE_SMART_ENTRY_ROUTES: ReadonlySet<string | undefined> = new Set(
  ENTRY_OPTIONS.keys(),
);

/**
 * The same screens, each Studio option's screen behind the venue's plan. Venue
 * Studio registers these: its tabs pick the venue.
 */
export const PLAN_VENUE_SMART_SCREENS: ScreenMap = Object.fromEntries(
  Object.entries(VENUE_SMART_SCREENS).map(([name, screen]) => {
    const option = ENTRY_OPTIONS.get(name);
    return [name, option ? withVenuePlan(screen, option) : screen];
  }),
) as ScreenMap;

/**
 * The same screens as the Duncit app registers them: each Studio option's
 * screen opens on the venue pick (withVenuePick), like the food desk.
 */
export const MEMBER_VENUE_SMART_SCREENS: ScreenMap = Object.fromEntries(
  Object.entries(PLAN_VENUE_SMART_SCREENS).map(([name, screen]) => [
    name,
    VENUE_SMART_ENTRY_ROUTES.has(name) ? withVenuePick(screen) : screen,
  ]),
) as ScreenMap;
