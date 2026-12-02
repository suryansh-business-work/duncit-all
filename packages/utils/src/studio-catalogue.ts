/**
 * The Duncit Studio catalogue: every option of every studio, in the order and
 * under the group every surface shows it — the Partner console sidebar, its
 * All options page, the mWeb Studio and the native Studio all render this one
 * list (rule 56). Framework-free data: copy is translation keys, icons are
 * semantic names each app draws with its own glyphs, and each destination is
 * given in every shape it has.
 */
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

export const STUDIO_OPTION_LIST: Readonly<Record<PartnerStudioMode, readonly StudioOptionItem[]>> = {
  VENUE: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'venueDashboardHint', copy: 'venueDashboard', icon: 'dashboard', group: 'top', path: '/venues/dashboard', route: 'VenueManage', portal: '/venues/dashboard' }),
    option({ key: 'calendar', label: 'venueCalendar', hint: 'venueCalendarHint', copy: 'venueCalendar', icon: 'calendar', group: 'top', portal: '/venues/calendar', consoleOnly: true }),
    // Venues — how each venue is set up.
    option({ key: 'venues', label: 'yourVenues', hint: 'yourVenuesHint', copy: 'yourVenues', icon: 'venue', group: 'venues', path: '/venues/list', route: 'VenueList', portal: '/register-venue' }),
    option({ key: 'type-capacity', label: 'typeCapacity', hint: 'typeCapacityHint', copy: 'typeCapacity', icon: 'venue', group: 'venues', portal: '/venues/type-capacity', consoleOnly: true }),
    option({ key: 'amenities', label: 'amenities', hint: 'amenitiesHint', copy: 'amenities', icon: 'settings', group: 'venues', portal: '/venues/amenities', consoleOnly: true }),
    option({ key: 'leaves', label: 'leaves', hint: 'leavesHint', copy: 'leaves', icon: 'calendar', group: 'venues', portal: '/venues/leaves', consoleOnly: true }),
    option({ key: 'fees', label: 'venueFees', hint: 'venueFeesHint', copy: 'venueFees', icon: 'earnings', group: 'venues', path: '/venues/fees', route: 'VenueFees', portal: '/venues/fees' }),
    option({ key: 'price-rules', label: 'priceRules', hint: 'priceRulesHint', copy: 'priceRules', icon: 'availability', group: 'venues', portal: '/venues/price-rules', consoleOnly: true }),
    option({ key: 'settings', label: 'venueSettings', hint: 'venueSettingsHint', copy: 'venueSettings', icon: 'settings', group: 'venues', path: '/venues/settings', route: 'VenueSettings', portal: '/venues/settings' }),
    option({ key: 'publish', label: 'publishVenue', hint: 'publishVenueHint', copy: 'publishVenue', icon: 'publish', group: 'venues', path: '/venues/publish', route: 'VenuePublish', portal: '/venues/publish' }),
    option({ key: 'banner-kit', label: 'bannerKit', hint: 'venueBannerKitHint', copy: 'venueBannerKit', icon: 'publish', group: 'venues', portal: '/venues/banner-kit', consoleOnly: true }),
    VERIFICATION('venues'),
    // Pods — what runs at the venue.
    option({ key: 'pods', label: 'venuePods', hint: 'venuePodsHint', copy: 'venuePods', icon: 'pods', group: 'pods', path: '/venues/pods', route: 'VenuePods', portal: '/venues/pods' }),
    option({ key: 'chat', label: 'venueChat', hint: 'venueChatHint', copy: 'venueChat', icon: 'chat', group: 'pods', path: '/venues/chats', route: 'VenueChats', portal: '/venues/chats' }),
    option({ key: 'rented-items', label: 'rentedItems', hint: 'rentedItemsHint', copy: 'rentedItems', icon: 'orders', group: 'pods', path: '/venues/rented-items', route: 'VenueRentedItems', portal: '/venues/rented-items' }),
    option({ key: 'banners', label: 'banners', hint: 'bannersHint', copy: 'venueBanners', icon: 'publish', group: 'pods', portal: '/venues/banners', consoleOnly: true }),
    // Requests — what waits on the owner.
    option({ key: 'slot-requests', label: 'workshopEventRequests', hint: 'workshopEventRequestsHint', copy: 'workshopEventRequests', icon: 'requests', group: 'requests', path: '/venues/event-requests', route: 'VenueEventRequests', portal: '/venues/requests', badge: 'venueRequests' }),
    option({ key: 'pod-requests', label: 'podRequestsFromHosts', hint: 'podRequestsFromHostsHint', copy: 'podRequestsFromHosts', icon: 'requests', group: 'requests', path: '/venues/pod-requests', route: 'VenuePodRequests', portal: '/venues/pod-requests' }),
    option({ key: 'change-requests', label: 'changeRequests', hint: 'changeRequestsHint', copy: 'changeRequests', icon: 'change', group: 'requests', path: '/venues/change-requests', route: 'VenueChangeRequests', portal: '/venues/change-requests' }),
    option({ key: 'auto-pods', label: 'autoPods', hint: 'venueAutoPodsHint', copy: 'venueAutoPods', icon: 'autopods', group: 'requests', path: '/venues/auto-pods', route: 'VenueAutoPods', portal: '/venues/auto-pods', autoPods: true, badge: 'autoPods' }),
    option({ key: 'nearby', label: 'nearbyHosts', hint: 'nearbyHostsHint', copy: 'nearbyHosts', icon: 'nearby', group: 'requests', path: '/venues/nearby-hosts', route: 'NearbyHosts', portal: '/venues/nearby-hosts' }),
    // Food — the venue's food desk, its own menu.
    option({ key: 'food-dashboard', label: 'foodDashboard', hint: 'foodDashboardHint', copy: 'foodDashboard', icon: 'dashboard', group: 'food', path: '/venues/food-dashboard', route: 'VenueFoodDashboard', portal: '/venues/food-dashboard' }),
    option({ key: 'food-menu', label: 'foodMenu', hint: 'foodMenuHint', copy: 'foodMenu', icon: 'menu', group: 'food', path: '/venues/food-menu', route: 'VenueFoodMenu', portal: '/venues/food-menu' }),
    option({ key: 'food-orders', label: 'foodOrders', hint: 'foodOrdersHint', copy: 'foodOrders', icon: 'orders', group: 'food', path: '/venues/food-orders', route: 'VenueFoodOrders', portal: '/venues/food-orders' }),
    option({ key: 'food-coupons', label: 'foodCoupons', hint: 'foodCouponsHint', copy: 'foodCoupons', icon: 'orders', group: 'food', path: '/venues/food-coupons', route: 'VenueFoodCoupons', portal: '/venues/food-coupons' }),
    option({ key: 'food-settings', label: 'foodSettings', hint: 'foodSettingsHint', copy: 'foodSettings', icon: 'settings', group: 'food', path: '/venues/food-settings', route: 'VenueFoodSettings', portal: '/venues/food-settings' }),
    // Finance.
    option({ key: 'earnings', label: 'venueEarnings', hint: 'venueEarningsHint', copy: 'venueEarnings', icon: 'earnings', group: 'finance', path: '/venues/earnings', route: 'VenueEarnings', portal: '/venues/earnings' }),
    WITHDRAWAL,
  ],
  HOST: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'hostDashboardHint', copy: 'hostDashboard', icon: 'dashboard', group: 'top', path: '/host/dashboard', route: 'HostDashboard', portal: '/host/dashboard' }),
    // Pods — making and running them.
    option({ key: 'create', label: 'createPod', hint: 'createPodHint', copy: 'createPod', icon: 'create', group: 'pods', path: '/create-pod', route: 'CreatePod', portal: '/host/pods?new=1' }),
    option({ key: 'pods', label: 'yourPods', hint: 'yourPodsHint', copy: 'yourPods', icon: 'pods', group: 'pods', path: '/host/pods', route: 'HostManage', portal: '/host/pods' }),
    option({ key: 'requested', label: 'requestedPods', hint: 'requestedPodsHint', copy: 'requestedPods', icon: 'requests', group: 'pods', path: '/host/requested-pods', route: 'HostRequestedPods', portal: '/host/requested-pods' }),
    option({ key: 'drafts', label: 'draftPods', hint: 'draftPodsHint', copy: 'draftPods', icon: 'drafts', group: 'pods', path: '/host/draft-pods', route: 'HostDraftPods', portal: '/host/draft-pods' }),
    option({ key: 'auto-pods', label: 'autoPods', hint: 'hostAutoPodsHint', copy: 'hostAutoPods', icon: 'autopods', group: 'pods', path: '/host/auto-pods', route: 'HostAutoPods', portal: '/host/auto-pods', autoPods: true, badge: 'autoPods' }),
    // Requests.
    option({ key: 'pod-requests', label: 'podRequestsFromVenues', hint: 'podRequestsFromVenuesHint', copy: 'podRequestsFromVenues', icon: 'requests', group: 'requests', path: '/host/pod-requests', route: 'HostPodRequests', portal: '/host/pod-requests' }),
    option({ key: 'event-requests', label: 'eventRequests', hint: 'hostEventRequestsHint', copy: 'hostEventRequests', icon: 'requests', group: 'requests', portal: '/host/event-requests' }),
    option({ key: 'change-requests', label: 'changeRequests', hint: 'changeRequestsHint', copy: 'changeRequests', icon: 'change', group: 'requests', path: '/host/change-requests', route: 'HostChangeRequests', portal: '/host/change-requests' }),
    option({ key: 'nearby', label: 'nearbyVenues', hint: 'nearbyVenuesHint', copy: 'nearbyVenues', icon: 'nearby', group: 'requests', path: '/host/nearby-venues', route: 'NearbyVenues', portal: '/host/nearby-venues' }),
    // Profile — how the host shows up.
    option({ key: 'publish', label: 'publishHost', hint: 'publishHostHint', copy: 'publishHost', icon: 'publish', group: 'profile', path: '/host/publish', route: 'HostPublish', portal: '/host/publish' }),
    option({ key: 'banner-kit', label: 'bannerKit', hint: 'hostBannerKitHint', copy: 'hostBannerKit', icon: 'publish', group: 'profile', portal: '/host/banner-kit', consoleOnly: true }),
    option({ key: 'banners', label: 'banners', hint: 'bannersHint', copy: 'hostBanners', icon: 'publish', group: 'profile', portal: '/host/banners', consoleOnly: true }),
    option({ key: 'categories', label: 'hostCategories', hint: 'hostCategoriesHint', copy: 'hostCategories', icon: 'categories', group: 'profile', path: '/host/categories', route: 'HostCategories', portal: '/host/dashboard', appOnly: true }),
    VERIFICATION('profile'),
    // Finance.
    option({ key: 'share', label: 'hostShare', hint: 'hostShareHint', copy: 'hostShare', icon: 'earnings', group: 'finance', path: '/host/share', route: 'HostShare', portal: '/host/dashboard', appOnly: true }),
    WITHDRAWAL,
  ],
  ECOMM: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'brandDashboardHint', copy: 'brandDashboard', icon: 'dashboard', group: 'top', path: '/products/manage', route: 'ProductsManage', portal: '/ecomm/dashboard' }),
    // Brands — the catalogue and its accounts.
    option({ key: 'brands', label: 'yourBrands', hint: 'yourBrandsHint', copy: 'yourBrands', icon: 'brands', group: 'brands', portal: '/ecomm-brand' }),
    option({ key: 'integrations', label: 'integrations', hint: 'integrationsHint', copy: 'integrations', icon: 'integrations', group: 'brands', portal: '/ecomm-brand/integrations' }),
    option({ key: 'warehouses', label: 'brandWarehouses', hint: 'brandWarehousesHint', copy: 'brandWarehouses', icon: 'warehouses', group: 'brands', path: '/products/warehouses', route: 'BrandWarehouses', portal: '/ecomm-brand/warehouses' }),
    VERIFICATION('brands'),
    // Orders.
    option({ key: 'orders', label: 'brandOrders', hint: 'brandOrdersHint', copy: 'brandOrders', icon: 'orders', group: 'orders', path: '/products/orders', route: 'BrandOrders', portal: '/ecomm-brand/orders' }),
    option({ key: 'returns', label: 'productReturns', hint: 'productReturnsHint', copy: 'productReturns', icon: 'returns', group: 'orders', portal: '/ecomm-brand/returns' }),
    option({ key: 'deletion-refunds', label: 'deletionRefunds', hint: 'deletionRefundsHint', copy: 'deletionRefunds', icon: 'refunds', group: 'orders', portal: '/ecomm-brand/deletion-refunds' }),
    WITHDRAWAL,
  ],
  CLUB: [
    option({ key: 'dashboard', label: 'dashboard', hint: 'clubDashboardHint', copy: 'clubDashboard', icon: 'dashboard', group: 'top', path: '/clubs/dashboard', route: 'ClubAdminDashboard', portal: '/club-admin/dashboard' }),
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
