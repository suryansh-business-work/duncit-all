import { SHIPPED_CLIENT_KEYS } from "@modules/platform/localization/shipped-keys";
import { consoleEditors } from "@modules/portals/console-access";

/**
 * One feature flag per Studio option, per studio. Off, the option leaves the
 * Studio menu, its All options page and Studio search on EVERY surface: the
 * Partner app, mobile web and the mobile app. Seeded ON, so nothing disappears
 * until somebody switches one off from that studio's staff console.
 *
 * Twin of `@duncit/utils` STUDIO_OPTION_LIST + studioOptionFlagKey, which the
 * server cannot import (rule 40); studioOptionFlags.unit.test.ts keeps the two
 * equal. Each row names the option's `mweb.studioOptions.*` label and hint
 * keys, so a flag's name and description use the same words the apps show.
 */
export type StudioFlagStudio = "VENUE" | "HOST" | "ECOMM" | "CLUB";

/** [option key, label key segment, hint key segment] */
type OptionRow = readonly [string, string, string];

const VERIFICATION: OptionRow = ["verification", "verification", "verificationHint"];
const WITHDRAWAL: OptionRow = ["withdrawal", "withdrawal", "withdrawalHint"];

export const STUDIO_OPTION_ROWS: Readonly<Record<StudioFlagStudio, readonly OptionRow[]>> = {
  VENUE: [
    ["dashboard", "dashboard", "venueDashboardHint"],
    ["venues", "yourVenues", "yourVenuesHint"],
    ["plans", "venuePlans", "venuePlansHint"],
    ["features", "venueFeatures", "venueFeaturesHint"],
    ["type-capacity", "typeCapacity", "typeCapacityHint"],
    ["opening-hours", "openingHours", "openingHoursHint"],
    ["amenities", "amenities", "amenitiesHint"],
    ["leaves", "leaves", "leavesHint"],
    ["fees", "venueFees", "venueFeesHint"],
    ["price-rules", "priceRules", "priceRulesHint"],
    ["settings", "venueSettings", "venueSettingsHint"],
    ["publish", "publishVenue", "publishVenueHint"],
    ["banner-kit", "bannerKit", "venueBannerKitHint"],
    VERIFICATION,
    ["pods", "venuePods", "venuePodsHint"],
    ["calendar", "venueCalendar", "venueCalendarHint"],
    ["chat", "venueChat", "venueChatHint"],
    ["rented-items", "rentedItems", "rentedItemsHint"],
    ["banners", "banners", "bannersHint"],
    ["slot-requests", "workshopEventRequests", "workshopEventRequestsHint"],
    ["pod-requests", "podRequestsFromHosts", "podRequestsFromHostsHint"],
    ["change-requests", "changeRequests", "changeRequestsHint"],
    ["auto-pods", "autoPods", "venueAutoPodsHint"],
    ["nearby", "nearbyHosts", "nearbyHostsHint"],
    ["food-dashboard", "foodDashboard", "foodDashboardHint"],
    ["food-menu", "foodMenu", "foodMenuHint"],
    ["food-orders", "foodOrders", "foodOrdersHint"],
    ["food-coupons", "foodCoupons", "foodCouponsHint"],
    ["food-settings", "foodSettings", "foodSettingsHint"],
    ["smart-live-desk", "smartLiveDesk", "smartLiveDeskHint"],
    ["smart-pos", "smartPos", "smartPosHint"],
    ["smart-kitchen", "smartKitchen", "smartKitchenHint"],
    ["smart-tables", "smartTables", "smartTablesHint"],
    ["smart-devices", "smartDevices", "smartDevicesHint"],
    ["smart-cameras", "smartCameras", "smartCamerasHint"],
    ["smart-insights", "smartInsights", "smartInsightsHint"],
    ["smart-reputation", "smartReputation", "smartReputationHint"],
    ["smart-pos-settings", "smartPosSettings", "smartPosSettingsHint"],
    ["earnings", "venueEarnings", "venueEarningsHint"],
    WITHDRAWAL,
  ],
  HOST: [
    ["dashboard", "dashboard", "hostDashboardHint"],
    ["create", "createPod", "createPodHint"],
    ["pods", "yourPods", "yourPodsHint"],
    ["requested", "requestedPods", "requestedPodsHint"],
    ["drafts", "draftPods", "draftPodsHint"],
    ["auto-pods", "autoPods", "hostAutoPodsHint"],
    ["pod-requests", "podRequestsFromVenues", "podRequestsFromVenuesHint"],
    ["event-requests", "eventRequests", "hostEventRequestsHint"],
    ["change-requests", "changeRequests", "changeRequestsHint"],
    ["nearby", "nearbyVenues", "nearbyVenuesHint"],
    ["publish", "publishHost", "publishHostHint"],
    ["banner-kit", "bannerKit", "hostBannerKitHint"],
    ["banners", "banners", "bannersHint"],
    ["categories", "hostCategories", "hostCategoriesHint"],
    VERIFICATION,
    ["share", "hostShare", "hostShareHint"],
    WITHDRAWAL,
  ],
  ECOMM: [
    ["dashboard", "dashboard", "brandDashboardHint"],
    ["brands", "yourBrands", "yourBrandsHint"],
    ["integrations", "integrations", "integrationsHint"],
    ["warehouses", "brandWarehouses", "brandWarehousesHint"],
    VERIFICATION,
    ["orders", "brandOrders", "brandOrdersHint"],
    ["returns", "productReturns", "productReturnsHint"],
    ["deletion-refunds", "deletionRefunds", "deletionRefundsHint"],
    WITHDRAWAL,
  ],
  CLUB: [
    ["dashboard", "dashboard", "clubDashboardHint"],
    ["clubs", "yourClubs", "yourClubsHint"],
    ["monitoring", "podMonitoring", "podMonitoringHint"],
    VERIFICATION,
    ["auto-pods", "autoPods", "clubAutoPodsHint"],
    ["change-requests", "changeRequests", "changeRequestsHint"],
    WITHDRAWAL,
  ],
};

/** The word in each studio's flag keys — the twin of studioOptionFlagKey's. */
const FLAG_WORD: Readonly<Record<StudioFlagStudio, string>> = {
  VENUE: "venue",
  HOST: "host",
  ECOMM: "brand",
  CLUB: "club",
};

/** How each studio is named in a flag's name and description. */
const STUDIO_NAME: Readonly<Record<StudioFlagStudio, string>> = {
  VENUE: "Venue Studio",
  HOST: "Host Studio",
  ECOMM: "Brand Studio",
  CLUB: "Club Admin Studio",
};

/** The staff console each studio's flags are switched from. */
const CONSOLE_NAME: Readonly<Record<StudioFlagStudio, string>> = {
  VENUE: "Venues",
  HOST: "Hosts",
  ECOMM: "Products",
  CLUB: "Club Admins",
};

/** Who may read and switch a studio's flags: that console's editors, plus the
 * Tech desk that already runs every feature flag. */
const TECH = ["SUPER_ADMIN", "TECH_MANAGER"];
export const STUDIO_FLAG_ROLES: Readonly<Record<StudioFlagStudio, readonly string[]>> = {
  VENUE: [...new Set([...consoleEditors("VENUE"), ...TECH])],
  HOST: [...new Set([...consoleEditors("HOST"), ...TECH])],
  CLUB: [...new Set([...consoleEditors("CLUB_ADMIN"), ...TECH])],
  ECOMM: [...new Set(["SUPER_ADMIN", "CITY_ADMIN", "PRODUCTS_MANAGER", ...TECH])],
};

export const studioOptionFlagKey = (studio: StudioFlagStudio, optionKey: string): string =>
  `studio_${FLAG_WORD[studio]}_${optionKey.replaceAll("-", "_")}`;

const english = (segment: string): string =>
  SHIPPED_CLIENT_KEYS[`mweb.studioOptions.${segment}`] ?? segment;

export interface StudioOptionFlagSeed {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
}

function seedFor(studio: StudioFlagStudio, [optionKey, label, hint]: OptionRow): StudioOptionFlagSeed {
  const where = `${STUDIO_NAME[studio]} > ${english(label)}`;
  return {
    key: studioOptionFlagKey(studio, optionKey),
    name: `Studio: ${where}`,
    description:
      `${english(hint)}. Shows ${where} in the Partner app, mobile web and the mobile app. ` +
      `Off, the option is hidden from the Studio menu, its All options page and Studio search on all three. ` +
      `Switched from the ${CONSOLE_NAME[studio]} console's Studio Options page.`,
    enabled: true,
  };
}

/** Every studio's flags, in catalogue order. */
export const STUDIO_OPTION_FLAGS_BY_STUDIO: Readonly<Record<StudioFlagStudio, readonly StudioOptionFlagSeed[]>> = {
  VENUE: STUDIO_OPTION_ROWS.VENUE.map((row) => seedFor("VENUE", row)),
  HOST: STUDIO_OPTION_ROWS.HOST.map((row) => seedFor("HOST", row)),
  ECOMM: STUDIO_OPTION_ROWS.ECOMM.map((row) => seedFor("ECOMM", row)),
  CLUB: STUDIO_OPTION_ROWS.CLUB.map((row) => seedFor("CLUB", row)),
};

/** The flags the server seeds on boot (settings DEFAULT_FLAGS). */
export const STUDIO_OPTION_FLAGS: readonly StudioOptionFlagSeed[] = Object.values(STUDIO_OPTION_FLAGS_BY_STUDIO).flat();

const STUDIO_OF_FLAG: ReadonlyMap<string, StudioFlagStudio> = new Map(
  (["VENUE", "HOST", "ECOMM", "CLUB"] as const).flatMap((studio) =>
    STUDIO_OPTION_FLAGS_BY_STUDIO[studio].map((seed) => [seed.key, studio] as const),
  ),
);

/** The studio a Studio flag key belongs to, or null when it is not one. */
export function studioOfFlag(key: string): StudioFlagStudio | null {
  return STUDIO_OF_FLAG.get(key) ?? null;
}
