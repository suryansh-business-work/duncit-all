import {
  ClubChangeRequestsScreen,
  HostChangeRequestsScreen,
  VenueChangeRequestsScreen,
} from '@/screens/ChangeRequestsScreen';
import { HostDraftPodsScreen } from '@/screens/HostDraftPodsScreen';
import { HostRequestedPodsScreen } from '@/screens/HostRequestedPodsScreen';
import { HostEventRequestsScreen } from '@/screens/HostEventRequestsScreen';
import {
  HostBannerKitScreen,
  HostBannersScreen,
  VenueBannerKitScreen,
  VenueBannersScreen,
} from '@/screens/BannerKitScreens';
import {
  VenueAmenitiesScreen,
  VenueCalendarScreen,
  VenueLeavesScreen,
  VenueOpeningHoursScreen,
  VenuePriceRulesScreen,
  VenueTypeCapacityScreen,
} from '@/screens/VenueSetupScreens';
import { withStudioOptionGate } from '@/navigation/withStudioOptionGate';
import { Stack } from './stack';

const HOST = { role: 'HOST', options: 'HostOptions' } as const;
const VENUE = { role: 'VENUE_OWNER', options: 'VenueOptions' } as const;

/** The Host / Venue Options pages that used to open in the Partner app, each
 * behind its app flag and its studio's role — built at module scope (S6478). */
const GatedHostEventRequests = withStudioOptionGate(HostEventRequestsScreen, {
  ...HOST,
  flag: 'app_studio_host_event_requests',
});
const GatedHostBannerKit = withStudioOptionGate(HostBannerKitScreen, {
  ...HOST,
  flag: 'app_studio_host_banner_kit',
});
const GatedHostBanners = withStudioOptionGate(HostBannersScreen, {
  ...HOST,
  flag: 'app_studio_host_banners',
});
const GatedVenueBannerKit = withStudioOptionGate(VenueBannerKitScreen, {
  ...VENUE,
  flag: 'app_studio_venue_banner_kit',
});
const GatedVenueBanners = withStudioOptionGate(VenueBannersScreen, {
  ...VENUE,
  flag: 'app_studio_venue_banners',
});
const GatedVenueCalendar = withStudioOptionGate(VenueCalendarScreen, {
  ...VENUE,
  flag: 'app_studio_venue_calendar',
});
const GatedVenueTypeCapacity = withStudioOptionGate(VenueTypeCapacityScreen, {
  ...VENUE,
  flag: 'app_studio_venue_type_capacity',
});
// The hours used to sit on Type & Capacity, so they stay behind its switch.
const GatedVenueOpeningHours = withStudioOptionGate(VenueOpeningHoursScreen, {
  ...VENUE,
  flag: 'app_studio_venue_type_capacity',
});
const GatedVenueAmenities = withStudioOptionGate(VenueAmenitiesScreen, {
  ...VENUE,
  flag: 'app_studio_venue_amenities',
});
const GatedVenueLeaves = withStudioOptionGate(VenueLeavesScreen, {
  ...VENUE,
  flag: 'app_studio_venue_leaves',
});
const GatedVenuePriceRules = withStudioOptionGate(VenuePriceRulesScreen, {
  ...VENUE,
  flag: 'app_studio_venue_price_rules',
});

/**
 * The Studio screens the grouped menu added (@duncit/utils studio-options):
 * Requested and Draft Pods beside Your Pods, each studio's own Change
 * Requests, and the Host / Venue Options pages the app now draws itself.
 * Mounted beside the core and discovery halves of the stack.
 */
export function renderStudioScreens() {
  return (
    <>
      <Stack.Screen name="HostRequestedPods" component={HostRequestedPodsScreen} />
      <Stack.Screen name="HostDraftPods" component={HostDraftPodsScreen} />
      <Stack.Screen name="VenueChangeRequests" component={VenueChangeRequestsScreen} />
      <Stack.Screen name="HostChangeRequests" component={HostChangeRequestsScreen} />
      <Stack.Screen name="ClubChangeRequests" component={ClubChangeRequestsScreen} />
      <Stack.Screen name="HostEventRequests" component={GatedHostEventRequests} />
      <Stack.Screen name="HostBannerKit" component={GatedHostBannerKit} />
      <Stack.Screen name="HostBanners" component={GatedHostBanners} />
      <Stack.Screen name="VenueBannerKit" component={GatedVenueBannerKit} />
      <Stack.Screen name="VenueBanners" component={GatedVenueBanners} />
      <Stack.Screen name="VenueCalendar" component={GatedVenueCalendar} />
      <Stack.Screen name="VenueTypeCapacity" component={GatedVenueTypeCapacity} />
      <Stack.Screen name="VenueOpeningHours" component={GatedVenueOpeningHours} />
      <Stack.Screen name="VenueAmenities" component={GatedVenueAmenities} />
      <Stack.Screen name="VenueLeaves" component={GatedVenueLeaves} />
      <Stack.Screen name="VenuePriceRules" component={GatedVenuePriceRules} />
    </>
  );
}
