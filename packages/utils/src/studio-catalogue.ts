/**
 * The Duncit Studio catalogue: every option of every studio, in the order and
 * under the group every surface shows it — the Partner console sidebar, its
 * All options page, the mWeb Studio and the native Studio all render this one
 * list (rule 56). Framework-free data: copy is translation keys, icons are
 * semantic names each app draws with its own glyphs, and each destination is
 * given in every shape it has.
 */
import { LIVE_DESK_FLAGS } from './venue-live-desk';
import { VENUE_SMART_FLAGS } from './venue-smart-flags';
import type { PartnerStudioMode, StudioGroupKey, StudioOptionItem } from './studio-options.types';

/** One option, written once: its copy keys are derived from `copy`. */
interface OptionSpec extends Omit<StudioOptionItem, 'labelKey' | 'hintKey' | 'infoKey' | 'termsKey'> {
  /** The `mweb.studioOptions.*` label key's last segment. */
  label: string;
  /** The `mweb.studioOptions.*` hint key's last segment. */
  hint: string;
  /** The `studioMenu.info.*` / `studioMenu.terms.*` key's last segment. */
  copy: string;
}

const option = ({ label, hint, copy, ...rest }: OptionSpec): StudioOptionItem => ({
  ...rest,
  labelKey: `mweb.studioOptions.${label}`,
  hintKey: `mweb.studioOptions.${hint}`,
  infoKey: `studioMenu.info.${copy}`,
  termsKey: `studioMenu.terms.${copy}`,
});

/** Verification sits in each studio's own first group (Venues, Profile, Brands, Clubs). */
const VERIFICATION = (group: StudioGroupKey): StudioOptionItem =>
  option({ key: 'verification', label: 'verification', hint: 'verificationHint', copy: 'verification', icon: 'verification', group, path: '/verification', route: 'Verification', portal: '/verification' });

const WITHDRAWAL = option({
  key: 'withdrawal', label: 'withdrawal', hint: 'withdrawalHint', copy: 'withdrawal', icon: 'wallet', group: 'finance',
  path: '/host/wallet', route: 'Wallet', portal: '/wallet',
});

/** Each studio opens on Insights: its dashboard, under its own heading. */
export const STUDIO_OPTION_LIST: Readonly<Record<PartnerStudioMode, readonly StudioOptionItem[]>> = {
  VENUE: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'venueDashboardHint', copy: 'venueDashboard', icon: 'dashboard', group: 'insights', path: '/venues/dashboard', route: 'VenueManage', portal: '/venues/dashboard' }),
    // Venues — how each venue is set up.
    option({ key: 'venues', label: 'yourVenues', hint: 'yourVenuesHint', copy: 'yourVenues', icon: 'venue', group: 'venues', path: '/venues/list', route: 'VenueList', portal: '/register-venue' }),
    option({ key: 'plans', label: 'venuePlans', hint: 'venuePlansHint', copy: 'venuePlans', icon: 'earnings', group: 'venues', path: '/venues/plans', route: 'VenuePlans', portal: '/venues/plans' }),
    option({ key: 'features', label: 'venueFeatures', hint: 'venueFeaturesHint', copy: 'venueFeatures', icon: 'features', group: 'venues', path: '/venues/features', route: 'VenueFeatures', portal: '/venues/features' }),
    option({ key: 'type-capacity', label: 'typeCapacity', hint: 'typeCapacityHint', copy: 'typeCapacity', icon: 'venue', group: 'venues', path: '/venues/type-capacity', route: 'VenueTypeCapacity', portal: '/venues/type-capacity', appFlag: 'app_studio_venue_type_capacity' }),
    // Its own page since the hours left Type & Capacity; the same app flag still shows or hides both.
    option({ key: 'opening-hours', label: 'openingHours', hint: 'openingHoursHint', copy: 'openingHours', icon: 'availability', group: 'venues', path: '/venues/opening-hours', route: 'VenueOpeningHours', portal: '/venues/opening-hours', appFlag: 'app_studio_venue_type_capacity' }),
    option({ key: 'amenities', label: 'amenities', hint: 'amenitiesHint', copy: 'amenities', icon: 'settings', group: 'venues', path: '/venues/amenities', route: 'VenueAmenities', portal: '/venues/amenities', appFlag: 'app_studio_venue_amenities' }),
    option({ key: 'leaves', label: 'leaves', hint: 'leavesHint', copy: 'leaves', icon: 'calendar', group: 'venues', path: '/venues/leaves', route: 'VenueLeaves', portal: '/venues/leaves', appFlag: 'app_studio_venue_leaves' }),
    option({ key: 'fees', label: 'venueFees', hint: 'venueFeesHint', copy: 'venueFees', icon: 'earnings', group: 'venues', path: '/venues/fees', route: 'VenueFees', portal: '/venues/fees' }),
    option({ key: 'price-rules', label: 'priceRules', hint: 'priceRulesHint', copy: 'priceRules', icon: 'availability', group: 'venues', path: '/venues/price-rules', route: 'VenuePriceRules', portal: '/venues/price-rules', appFlag: 'app_studio_venue_price_rules' }),
    option({ key: 'settings', label: 'venueSettings', hint: 'venueSettingsHint', copy: 'venueSettings', icon: 'settings', group: 'venues', path: '/venues/settings', route: 'VenueSettings', portal: '/venues/settings' }),
    option({ key: 'publish', label: 'publishVenue', hint: 'publishVenueHint', copy: 'publishVenue', icon: 'publish', group: 'venues', path: '/venues/publish', route: 'VenuePublish', portal: '/venues/publish' }),
    option({ key: 'banner-kit', label: 'bannerKit', hint: 'venueBannerKitHint', copy: 'venueBannerKit', icon: 'publish', group: 'venues', path: '/venues/banner-kit', route: 'VenueBannerKit', portal: '/venues/banner-kit', appFlag: 'app_studio_venue_banner_kit', optional: true }),
    VERIFICATION('venues'),
    // Pods — what runs at the venue, and the calendar it runs on.
    option({ key: 'pods', label: 'venuePods', hint: 'venuePodsHint', copy: 'venuePods', icon: 'pods', group: 'pods', path: '/venues/pods', route: 'VenuePods', portal: '/venues/pods' }),
    option({ key: 'calendar', label: 'venueCalendar', hint: 'venueCalendarHint', copy: 'venueCalendar', icon: 'calendar', group: 'pods', path: '/venues/calendar', route: 'VenueCalendar', portal: '/venues/calendar', appFlag: 'app_studio_venue_calendar' }),
    option({ key: 'chat', label: 'venueChat', hint: 'venueChatHint', copy: 'venueChat', icon: 'chat', group: 'pods', path: '/venues/chats', route: 'VenueChats', portal: '/venues/chats' }),
    option({ key: 'rented-items', label: 'rentedItems', hint: 'rentedItemsHint', copy: 'rentedItems', icon: 'orders', group: 'pods', path: '/venues/rented-items', route: 'VenueRentedItems', portal: '/venues/rented-items', optional: true }),
    option({ key: 'banners', label: 'banners', hint: 'bannersHint', copy: 'venueBanners', icon: 'publish', group: 'pods', path: '/venues/banners', route: 'VenueBanners', portal: '/venues/banners', appFlag: 'app_studio_venue_banners', optional: true }),
    // Requests — what waits on the owner.
    option({ key: 'slot-requests', label: 'workshopEventRequests', hint: 'workshopEventRequestsHint', copy: 'workshopEventRequests', icon: 'requests', group: 'requests', path: '/venues/event-requests', route: 'VenueEventRequests', portal: '/venues/requests', badge: 'venueRequests' }),
    option({ key: 'pod-requests', label: 'podRequestsFromHosts', hint: 'podRequestsFromHostsHint', copy: 'podRequestsFromHosts', icon: 'requests', group: 'requests', path: '/venues/pod-requests', route: 'VenuePodRequests', portal: '/venues/pod-requests' }),
    option({ key: 'change-requests', label: 'changeRequests', hint: 'changeRequestsHint', copy: 'changeRequests', icon: 'change', group: 'requests', path: '/venues/change-requests', route: 'VenueChangeRequests', portal: '/venues/change-requests' }),
    option({ key: 'auto-pods', label: 'autoPods', hint: 'venueAutoPodsHint', copy: 'venueAutoPods', icon: 'autopods', group: 'requests', path: '/venues/auto-pods', route: 'VenueAutoPods', portal: '/venues/auto-pods', autoPods: true, badge: 'autoPods' }),
    option({ key: 'nearby', label: 'nearbyHosts', hint: 'nearbyHostsHint', copy: 'nearbyHosts', icon: 'nearby', group: 'requests', path: '/venues/nearby-hosts', route: 'NearbyHosts', portal: '/venues/nearby-hosts', optional: true }),
    // Food — the venue's food desk, its own menu.
    option({ key: 'food-dashboard', label: 'foodDashboard', hint: 'foodDashboardHint', copy: 'foodDashboard', icon: 'dashboard', group: 'food', path: '/venues/food-dashboard', route: 'VenueFoodDashboard', portal: '/venues/food-dashboard', optional: true }),
    option({ key: 'food-menu', label: 'foodMenu', hint: 'foodMenuHint', copy: 'foodMenu', icon: 'menu', group: 'food', path: '/venues/food-menu', route: 'VenueFoodMenu', portal: '/venues/food-menu', optional: true }),
    option({ key: 'food-orders', label: 'foodOrders', hint: 'foodOrdersHint', copy: 'foodOrders', icon: 'orders', group: 'food', path: '/venues/food-orders', route: 'VenueFoodOrders', portal: '/venues/food-orders', optional: true }),
    option({ key: 'food-coupons', label: 'foodCoupons', hint: 'foodCouponsHint', copy: 'foodCoupons', icon: 'orders', group: 'food', path: '/venues/food-coupons', route: 'VenueFoodCoupons', portal: '/venues/food-coupons', optional: true }),
    option({ key: 'food-settings', label: 'foodSettings', hint: 'foodSettingsHint', copy: 'foodSettings', icon: 'settings', group: 'food', path: '/venues/food-settings', route: 'VenueFoodSettings', portal: '/venues/food-settings', optional: true }),
    // Venue Smart — the counter, the floor and its cameras; each shows once Tech turns its flag on.
    option({ key: 'smart-live-desk', label: 'smartLiveDesk', hint: 'smartLiveDeskHint', copy: 'smartLiveDesk', icon: 'monitoring', group: 'smart', path: '/venues/smart/live-desk', route: 'VenueSmartLiveDesk', portal: '/venues/smart/live-desk', featureFlags: LIVE_DESK_FLAGS, optional: true }),
    option({ key: 'smart-pos', label: 'smartPos', hint: 'smartPosHint', copy: 'smartPos', icon: 'pos', group: 'smart', path: '/venues/smart/pos', route: 'VenueSmartPos', portal: '/venues/smart/pos', featureFlags: [VENUE_SMART_FLAGS.POS], optional: true }),
    option({ key: 'smart-kitchen', label: 'smartKitchen', hint: 'smartKitchenHint', copy: 'smartKitchen', icon: 'orders', group: 'smart', path: '/venues/smart/kitchen', route: 'VenueSmartKitchen', portal: '/venues/smart/kitchen', featureFlags: [VENUE_SMART_FLAGS.KITCHEN_ORDERS], optional: true }),
    option({ key: 'smart-tables', label: 'smartTables', hint: 'smartTablesHint', copy: 'smartTables', icon: 'tables', group: 'smart', path: '/venues/smart/tables', route: 'VenueSmartFloor', portal: '/venues/smart/tables', featureFlags: [VENUE_SMART_FLAGS.TABLES], optional: true }),
    option({ key: 'smart-devices', label: 'smartDevices', hint: 'smartDevicesHint', copy: 'smartDevices', icon: 'devices', group: 'smart', path: '/venues/smart/devices', route: 'VenueSmartDevices', portal: '/venues/smart/devices', featureFlags: [VENUE_SMART_FLAGS.DEVICES], optional: true }),
    option({ key: 'smart-cameras', label: 'smartCameras', hint: 'smartCamerasHint', copy: 'smartCameras', icon: 'cameras', group: 'smart', path: '/venues/smart/cameras', route: 'VenueSmartCameras', portal: '/venues/smart/cameras', featureFlags: [VENUE_SMART_FLAGS.PHONE_CAMERAS, VENUE_SMART_FLAGS.NETWORK_CAMERAS], optional: true }),
    option({ key: 'smart-insights', label: 'smartInsights', hint: 'smartInsightsHint', copy: 'smartInsights', icon: 'monitoring', group: 'smart', path: '/venues/smart/insights', route: 'VenueSmartInsights', portal: '/venues/smart/insights', featureFlags: [VENUE_SMART_FLAGS.REPORTS], optional: true }),
    option({ key: 'smart-reputation', label: 'smartReputation', hint: 'smartReputationHint', copy: 'smartReputation', icon: 'reviews', group: 'smart', path: '/venues/smart/reputation', route: 'VenueSmartReputation', portal: '/venues/smart/reputation', featureFlags: [VENUE_SMART_FLAGS.REPUTATION], optional: true }),
    option({ key: 'smart-pos-settings', label: 'smartPosSettings', hint: 'smartPosSettingsHint', copy: 'smartPosSettings', icon: 'settings', group: 'smart', path: '/venues/smart/pos-settings', route: 'VenueSmartPosSettings', portal: '/venues/smart/pos-settings', featureFlags: [VENUE_SMART_FLAGS.POS], optional: true }),
    // Finance.
    option({ key: 'earnings', label: 'venueEarnings', hint: 'venueEarningsHint', copy: 'venueEarnings', icon: 'earnings', group: 'finance', path: '/venues/earnings', route: 'VenueEarnings', portal: '/venues/earnings' }),
    WITHDRAWAL,
  ],
  HOST: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'hostDashboardHint', copy: 'hostDashboard', icon: 'dashboard', group: 'insights', path: '/host/dashboard', route: 'HostDashboard', portal: '/host/dashboard' }),
    // Pods — making and running them.
    option({ key: 'create', label: 'createPod', hint: 'createPodHint', copy: 'createPod', icon: 'create', group: 'pods', path: '/create-pod', route: 'CreatePod', portal: '/host/pods?new=1' }),
    option({ key: 'pods', label: 'yourPods', hint: 'yourPodsHint', copy: 'yourPods', icon: 'pods', group: 'pods', path: '/host/pods', route: 'HostManage', portal: '/host/pods' }),
    option({ key: 'requested', label: 'requestedPods', hint: 'requestedPodsHint', copy: 'requestedPods', icon: 'requests', group: 'pods', path: '/host/requested-pods', route: 'HostRequestedPods', portal: '/host/requested-pods' }),
    option({ key: 'drafts', label: 'draftPods', hint: 'draftPodsHint', copy: 'draftPods', icon: 'drafts', group: 'pods', path: '/host/draft-pods', route: 'HostDraftPods', portal: '/host/draft-pods' }),
    option({ key: 'auto-pods', label: 'autoPods', hint: 'hostAutoPodsHint', copy: 'hostAutoPods', icon: 'autopods', group: 'pods', path: '/host/auto-pods', route: 'HostAutoPods', portal: '/host/auto-pods', autoPods: true, badge: 'autoPods' }),
    // Requests.
    option({ key: 'pod-requests', label: 'podRequestsFromVenues', hint: 'podRequestsFromVenuesHint', copy: 'podRequestsFromVenues', icon: 'requests', group: 'requests', path: '/host/pod-requests', route: 'HostPodRequests', portal: '/host/pod-requests' }),
    option({ key: 'event-requests', label: 'eventRequests', hint: 'hostEventRequestsHint', copy: 'hostEventRequests', icon: 'requests', group: 'requests', path: '/host/event-requests', route: 'HostEventRequests', portal: '/host/event-requests', appFlag: 'app_studio_host_event_requests' }),
    option({ key: 'change-requests', label: 'changeRequests', hint: 'changeRequestsHint', copy: 'changeRequests', icon: 'change', group: 'requests', path: '/host/change-requests', route: 'HostChangeRequests', portal: '/host/change-requests' }),
    option({ key: 'nearby', label: 'nearbyVenues', hint: 'nearbyVenuesHint', copy: 'nearbyVenues', icon: 'nearby', group: 'requests', path: '/host/nearby-venues', route: 'NearbyVenues', portal: '/host/nearby-venues' }),
    // Profile — how the host shows up.
    option({ key: 'publish', label: 'publishHost', hint: 'publishHostHint', copy: 'publishHost', icon: 'publish', group: 'profile', path: '/host/publish', route: 'HostPublish', portal: '/host/publish' }),
    option({ key: 'banner-kit', label: 'bannerKit', hint: 'hostBannerKitHint', copy: 'hostBannerKit', icon: 'publish', group: 'profile', path: '/host/banner-kit', route: 'HostBannerKit', portal: '/host/banner-kit', appFlag: 'app_studio_host_banner_kit' }),
    option({ key: 'banners', label: 'banners', hint: 'bannersHint', copy: 'hostBanners', icon: 'publish', group: 'profile', path: '/host/banners', route: 'HostBanners', portal: '/host/banners', appFlag: 'app_studio_host_banners' }),
    option({ key: 'categories', label: 'hostCategories', hint: 'hostCategoriesHint', copy: 'hostCategories', icon: 'categories', group: 'profile', path: '/host/categories', route: 'HostCategories', portal: '/host/categories' }),
    VERIFICATION('profile'),
    // Finance.
    option({ key: 'share', label: 'hostShare', hint: 'hostShareHint', copy: 'hostShare', icon: 'earnings', group: 'finance', path: '/host/share', route: 'HostShare', portal: '/host/share' }),
    WITHDRAWAL,
  ],
  ECOMM: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'brandDashboardHint', copy: 'brandDashboard', icon: 'dashboard', group: 'insights', path: '/products/manage', route: 'ProductsManage', portal: '/ecomm/dashboard' }),
    // Brands — the catalogue and its accounts.
    option({ key: 'brands', label: 'yourBrands', hint: 'yourBrandsHint', copy: 'yourBrands', icon: 'brands', group: 'brands', path: '/products/brands', route: 'BrandList', portal: '/ecomm-brand', appFlag: 'app_studio_brand_brands' }),
    option({ key: 'integrations', label: 'integrations', hint: 'integrationsHint', copy: 'integrations', icon: 'integrations', group: 'brands', path: '/products/integrations', route: 'BrandIntegrations', portal: '/ecomm-brand/integrations', appFlag: 'app_studio_brand_integrations' }),
    option({ key: 'warehouses', label: 'brandWarehouses', hint: 'brandWarehousesHint', copy: 'brandWarehouses', icon: 'warehouses', group: 'brands', path: '/products/warehouses', route: 'BrandWarehouses', portal: '/ecomm-brand/warehouses' }),
    VERIFICATION('brands'),
    // Orders.
    option({ key: 'orders', label: 'brandOrders', hint: 'brandOrdersHint', copy: 'brandOrders', icon: 'orders', group: 'orders', path: '/products/orders', route: 'BrandOrders', portal: '/ecomm-brand/orders' }),
    option({ key: 'returns', label: 'productReturns', hint: 'productReturnsHint', copy: 'productReturns', icon: 'returns', group: 'orders', path: '/products/returns', route: 'BrandReturns', portal: '/ecomm-brand/returns', appFlag: 'app_studio_brand_returns' }),
    option({ key: 'deletion-refunds', label: 'deletionRefunds', hint: 'deletionRefundsHint', copy: 'deletionRefunds', icon: 'refunds', group: 'orders', path: '/products/deletion-refunds', route: 'BrandDeletionRefunds', portal: '/ecomm-brand/deletion-refunds', appFlag: 'app_studio_brand_deletion_refunds' }),
    WITHDRAWAL,
  ],
  CLUB: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'clubDashboardHint', copy: 'clubDashboard', icon: 'dashboard', group: 'insights', path: '/clubs/dashboard', route: 'ClubAdminDashboard', portal: '/club-admin/dashboard' }),
    // Clubs.
    option({ key: 'clubs', label: 'yourClubs', hint: 'yourClubsHint', copy: 'yourClubs', icon: 'clubs', group: 'clubs', path: '/clubs/manage', route: 'ClubManage', portal: '/club-admin/clubs' }),
    option({ key: 'monitoring', label: 'podMonitoring', hint: 'podMonitoringHint', copy: 'podMonitoring', icon: 'monitoring', group: 'clubs', path: '/clubs/monitoring', route: 'ClubPodMonitoring', portal: '/club-admin/monitoring' }),
    VERIFICATION('clubs'),
    // Requests.
    option({ key: 'auto-pods', label: 'autoPods', hint: 'clubAutoPodsHint', copy: 'clubAutoPods', icon: 'autopods', group: 'requests', path: '/clubs/auto-pods', route: 'ClubAutoPods', portal: '/club-admin/auto-pods', autoPods: true, badge: 'autoPods' }),
    option({ key: 'change-requests', label: 'changeRequests', hint: 'changeRequestsHint', copy: 'changeRequests', icon: 'change', group: 'requests', path: '/clubs/change-requests', route: 'ClubChangeRequests', portal: '/club-admin/change-requests' }),
    WITHDRAWAL,
  ],
};
