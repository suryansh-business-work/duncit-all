import {
  VENUE_SMART_FLAGS,
  anyVenueCameraOn,
  type VenueSmartFlagKey,
} from './venue-smart-flags';
import { liveDeskOn } from './venue-live-desk';
import { STUDIO_OPTION_LIST } from './studio-catalogue';
import type { PartnerStudioMode, StudioOptionItem } from './studio-options.types';

/**
 * A studio's home — its tabs, its dashboard's words and its figures — written
 * once for its own app, the Duncit app and mWeb, so the three cannot drift.
 */

/** The studio apps that run a studio (Gig Jobs runs none). */
export type StudioHomeId = 'venue' | 'host' | 'club' | 'brand';

export interface StudioHomeConfig {
  id: StudioHomeId;
  /** The studio app's name, as a copy key. */
  nameKey: string;
  /** Catalogue keys of the everyday options, in order. One Admin switched off drops out. */
  quickActions: readonly string[];
}

/**
 * Each studio's home. A Record on purpose: a studio added to the shared
 * catalogue does not compile until it is registered here, which is what puts
 * the same home in its own app, in the Duncit app and on mWeb.
 */
export const STUDIO_HOMES: Readonly<Record<PartnerStudioMode, StudioHomeConfig>> = {
  VENUE: {
    id: 'venue',
    nameKey: 'studioApp.apps.venue.name',
    quickActions: ['slot-requests', 'pods', 'calendar', 'food-orders', 'earnings', 'settings'],
  },
  HOST: {
    id: 'host',
    nameKey: 'studioApp.apps.host.name',
    quickActions: ['create', 'pods', 'pod-requests', 'event-requests', 'nearby', 'share'],
  },
  CLUB: {
    id: 'club',
    nameKey: 'studioApp.apps.club.name',
    quickActions: ['clubs', 'monitoring', 'auto-pods', 'change-requests'],
  },
  ECOMM: {
    id: 'brand',
    nameKey: 'studioApp.apps.brand.name',
    quickActions: ['orders', 'brands', 'returns', 'warehouses', 'integrations'],
  },
};

/** Picks a studio's quick actions out of its live options, by catalogue key, in its order. */
export const studioQuickActions = (
  items: readonly StudioOptionItem[],
  keys: readonly string[],
): StudioOptionItem[] => keys.flatMap((key) => items.filter((item) => item.key === key));

/** The mWeb path of a Studio page, from its native route name; undefined for a page the catalogue does not list. */
export const studioPathOfRoute = (route: string): string | undefined =>
  Object.values(STUDIO_OPTION_LIST)
    .flat()
    .find((item) => item.route === route)?.path;

type IsOn = (flag: VenueSmartFlagKey) => boolean;

/** A studio home's tabs. The first is named `HomeTab`, like the member app's. */
export type StudioTabName =
  'HomeTab' | 'OrdersTab' | 'PosTab' | 'TablesTab' | 'MoreTab' | 'StudioTab' | 'AccountTab';

export interface StudioHomeTab {
  name: StudioTabName;
  labelKey: string;
  /** The Material icon, by its native name. */
  icon:
    | 'space-dashboard'
    | 'apps'
    | 'person-outline'
    | 'home'
    | 'receipt-long'
    | 'point-of-sale'
    | 'table-restaurant'
    | 'menu';
}

export const STUDIO_TABS: readonly StudioHomeTab[] = [
  { name: 'HomeTab', labelKey: 'studioApp.tabs.dashboard', icon: 'space-dashboard' },
  { name: 'StudioTab', labelKey: 'studioApp.tabs.studio', icon: 'apps' },
  { name: 'AccountTab', labelKey: 'studioApp.tabs.account', icon: 'person-outline' },
];

/** Venue Smart's tabs, each shown only while its feature is on; Home and More always. */
const VENUE_SMART_TABS: readonly (StudioHomeTab & { flag: VenueSmartFlagKey | null })[] = [
  { name: 'HomeTab', labelKey: 'studioApp.tabs.home', icon: 'home', flag: null },
  {
    name: 'OrdersTab',
    labelKey: 'studioApp.tabs.orders',
    icon: 'receipt-long',
    flag: VENUE_SMART_FLAGS.KITCHEN_ORDERS,
  },
  {
    name: 'PosTab',
    labelKey: 'studioApp.tabs.pos',
    icon: 'point-of-sale',
    flag: VENUE_SMART_FLAGS.POS,
  },
  {
    name: 'TablesTab',
    labelKey: 'studioApp.tabs.tables',
    icon: 'table-restaurant',
    flag: VENUE_SMART_FLAGS.TABLES,
  },
  { name: 'MoreTab', labelKey: 'studioApp.tabs.more', icon: 'menu', flag: null },
];

/** Venue Smart's tabs whose feature is on (Home and More always), in order. */
export const venueSmartTabsOn = (isOn: IsOn): StudioHomeTab[] =>
  VENUE_SMART_TABS.filter((tab) => tab.flag === null || isOn(tab.flag)).map(
    ({ flag: _flag, ...tab }) => tab,
  );

/** True when any Venue Smart feature is on, which turns Venue Studio's tabs into Venue Smart's. */
export const venueSmartOn = (isOn: IsOn): boolean => Object.values(VENUE_SMART_FLAGS).some(isOn);

/** A studio's tabs: Venue Smart's for a venue with any of its features on (Studio and Account then open from More), else the plain three. */
export const studioHomeTabs = (id: StudioHomeId, isOn: IsOn): readonly StudioHomeTab[] =>
  id === 'venue' && venueSmartOn(isOn) ? venueSmartTabsOn(isOn) : STUDIO_TABS;

/** Where a More row goes: a Venue Smart screen, or one of the tabs More holds. */
export type StudioMoreTarget =
  | {
      stack:
        | 'VenueSmartLiveDesk'
        | 'VenueSmartCameras'
        | 'VenueSmartDevices'
        | 'VenueSmartInsights'
        | 'VenueSmartReputation'
        | 'VenueSmartPosSettings'
        | 'VenuePlans';
    }
  | { tab: 'StudioTab' | 'AccountTab' };

export interface StudioMoreRow {
  key: string;
  labelKey: string;
  hintKey: string;
  icon:
    | 'monitor'
    | 'videocam'
    | 'devices'
    | 'insights'
    | 'reviews'
    | 'tune'
    | 'workspace-premium'
    | 'apps'
    | 'person-outline';
  target: StudioMoreTarget;
  shown: (isOn: IsOn) => boolean;
  /** Needs the owner's account: a paired venue device has none. */
  ownerOnly?: boolean;
}

const always = () => true;

/** More's rows, top to bottom: the switched-on Venue Smart settings, then the plan, Venue Studio and the account. */
export const STUDIO_MORE_ROWS: readonly StudioMoreRow[] = [
  {
    key: 'live-desk',
    labelKey: 'mweb.studioOptions.smartLiveDesk',
    hintKey: 'mweb.studioOptions.smartLiveDeskHint',
    icon: 'monitor',
    target: { stack: 'VenueSmartLiveDesk' },
    shown: liveDeskOn,
  },
  {
    key: 'cameras',
    labelKey: 'venueSmart.more.cameras',
    hintKey: 'venueSmart.more.camerasHint',
    icon: 'videocam',
    target: { stack: 'VenueSmartCameras' },
    shown: anyVenueCameraOn,
  },
  {
    key: 'devices',
    labelKey: 'venueSmart.more.devices',
    hintKey: 'venueSmart.more.devicesHint',
    icon: 'devices',
    target: { stack: 'VenueSmartDevices' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.DEVICES),
  },
  {
    key: 'insights',
    labelKey: 'venueSmart.more.insights',
    hintKey: 'venueSmart.more.insightsHint',
    icon: 'insights',
    target: { stack: 'VenueSmartInsights' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.REPORTS),
  },
  {
    key: 'reputation',
    labelKey: 'venueReputation.title',
    hintKey: 'venueReputation.hint',
    icon: 'reviews',
    target: { stack: 'VenueSmartReputation' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.REPUTATION),
  },
  {
    key: 'pos-settings',
    labelKey: 'venueSmart.more.posSettings',
    hintKey: 'venueSmart.more.posSettingsHint',
    icon: 'tune',
    target: { stack: 'VenueSmartPosSettings' },
    shown: (isOn) => isOn(VENUE_SMART_FLAGS.POS),
  },
  {
    key: 'plans',
    labelKey: 'mweb.studioOptions.venuePlans',
    hintKey: 'mweb.studioOptions.venuePlansHint',
    icon: 'workspace-premium',
    target: { stack: 'VenuePlans' },
    shown: always,
    ownerOnly: true,
  },
  {
    key: 'studio',
    labelKey: 'venueSmart.more.studio',
    hintKey: 'venueSmart.more.studioHint',
    icon: 'apps',
    target: { tab: 'StudioTab' },
    shown: always,
    ownerOnly: true,
  },
  {
    key: 'account',
    labelKey: 'venueSmart.more.account',
    hintKey: 'venueSmart.more.accountHint',
    icon: 'person-outline',
    target: { tab: 'AccountTab' },
    shown: always,
    ownerOnly: true,
  },
];

/**
 * The rows to show while these features are on. A paired venue device has no
 * account, so it gets the Venue Smart settings only: no Plans, no Studio, no Account.
 */
export const studioMoreRows = (isOn: IsOn, device = false): readonly StudioMoreRow[] =>
  STUDIO_MORE_ROWS.filter((row) => row.shown(isOn) && !(device && row.ownerOnly));

interface StudioActivityCopy {
  title: string;
  caption: string;
  info: string;
  empty: string;
}

/** What each studio's earnings figure counts, in a line under it and at length behind the info button. */
export const STUDIO_EARNINGS_COPY: Readonly<
  Record<StudioHomeId, { caption: string; info: string }>
> = {
  venue: {
    caption: 'studioApp.dashboard.earnings.captionVenue',
    info: 'studioApp.dashboard.earnings.infoVenue',
  },
  host: {
    caption: 'studioApp.dashboard.earnings.captionHost',
    info: 'studioApp.dashboard.earnings.infoHost',
  },
  club: {
    caption: 'studioApp.dashboard.earnings.captionClub',
    info: 'studioApp.dashboard.earnings.infoClub',
  },
  brand: {
    caption: 'studioApp.dashboard.earnings.captionBrand',
    info: 'studioApp.dashboard.earnings.infoBrand',
  },
};

/** What each studio's activity chart counts. */
export const STUDIO_ACTIVITY_COPY: Readonly<Record<StudioHomeId, StudioActivityCopy>> = {
  venue: {
    title: 'studioApp.dashboard.activity.titleVenue',
    caption: 'studioApp.dashboard.activity.captionVenue',
    info: 'studioApp.dashboard.activity.infoVenue',
    empty: 'studioApp.dashboard.activity.emptyVenue',
  },
  host: {
    title: 'studioApp.dashboard.activity.titleHost',
    caption: 'studioApp.dashboard.activity.captionHost',
    info: 'studioApp.dashboard.activity.infoHost',
    empty: 'studioApp.dashboard.activity.emptyPods',
  },
  club: {
    title: 'studioApp.dashboard.activity.titleClub',
    caption: 'studioApp.dashboard.activity.captionClub',
    info: 'studioApp.dashboard.activity.infoClub',
    empty: 'studioApp.dashboard.activity.emptyPods',
  },
  brand: {
    title: 'studioApp.dashboard.activity.titleBrand',
    caption: 'studioApp.dashboard.activity.captionBrand',
    info: 'studioApp.dashboard.activity.infoBrand',
    empty: 'studioApp.dashboard.activity.emptyOrders',
  },
};

/** One bar of a studio's charts: a week or a month, from the server. */
export interface StudioEarningBar {
  start: string;
  unit: 'WEEK' | 'MONTH';
  earning: number;
  /** Pods in the bar (host, club), or events conducted (venue); 0 on the brand chart. */
  pods: number;
  /** Orders placed in the bar (brand); 0 on the pod charts. */
  orders: number;
}

/** What a studio earned over a period, in one shape for every studio. */
export interface StudioEarnings {
  currency: string;
  total: number;
  bars: readonly StudioEarningBar[];
  /** Pods in the period (host, club), or events conducted in it (venue). */
  pods?: number;
  /** Brand sales: orders, items and what shoppers paid. */
  orders?: number;
  items?: number;
  gross?: number;
}

type ServerBar = Omit<StudioEarningBar, 'pods' | 'orders'> & { pods?: number; orders?: number };

/** A server bar with the figure the query did not ask for read as 0. */
const toBar = ({ start, unit, earning, pods = 0, orders = 0 }: ServerBar): StudioEarningBar => ({
  start,
  unit,
  earning,
  pods,
  orders,
});

/** One section of the partner dashboard (venue, host or club admin) as a studio's earnings. */
export const studioEarningsOfSection = (
  currency: string,
  section:
    | { total_earning: number; number_of_pods: number; trend: readonly ServerBar[] }
    | null
    | undefined,
): StudioEarnings => ({
  currency,
  total: section?.total_earning ?? 0,
  bars: (section?.trend ?? []).map(toBar),
  pods: section?.number_of_pods ?? 0,
});

/** A brand's sales answer as its studio's earnings: what it keeps, with the orders and items behind it. */
export const studioEarningsOfBrand = (
  currency: string,
  stats: {
    net_earnings: number;
    gross_revenue: number;
    total_orders: number;
    total_items_sold: number;
    trend: readonly ServerBar[];
  },
): StudioEarnings => ({
  currency,
  total: stats.net_earnings,
  bars: stats.trend.map(toBar),
  orders: stats.total_orders,
  items: stats.total_items_sold,
  gross: stats.gross_revenue,
});

/** One bar of a drawn chart: its week or month, and its figure. */
export interface StudioTrendBar {
  start: string;
  unit: 'WEEK' | 'MONTH';
  value: number;
}

/** What the activity chart draws: orders for a brand, pods (events for a venue) for the rest. */
export const studioActivityBars = (
  id: StudioHomeId,
  bars: readonly StudioEarningBar[],
): StudioTrendBar[] =>
  bars.map((bar) => ({
    start: bar.start,
    unit: bar.unit,
    value: id === 'brand' ? bar.orders : bar.pods,
  }));

/** The axis name of a bar: its month ("Oct"), or the day its week starts ("12 Oct"). */
export const STUDIO_BAR_PATTERN: Readonly<Record<StudioTrendBar['unit'], string>> = {
  MONTH: 'MMM',
  WEEK: 'd MMM',
};

/** The smallest a bar with something in it is drawn, so a small week still shows. */
const MIN_FILLED = 4;

/** How tall a bar is drawn, in percent of the chart: 0 for nothing, else at least a sliver. */
export const studioBarHeight = (value: number, max: number): number =>
  value > 0 ? Math.max((value / max) * 100, MIN_FILLED) : 0;

/** What a tile shows while its figure is still on its way. */
export const STUDIO_PENDING_VALUE = '–';
