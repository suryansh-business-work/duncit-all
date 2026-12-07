import type { ComponentType } from 'react';

import { withStudioOptionGate } from '@/navigation/withStudioOptionGate';
import { VenueBannerKitScreen, VenueBannersScreen } from '@/screens/BannerKitScreens';
import { VenueChangeRequestsScreen } from '@/screens/ChangeRequestsScreen';
import { NearbyHostsScreen } from '@/screens/NearbyHostsScreen';
import { VenuePodRequestsScreen } from '@/screens/PodRequestsScreen';
import { PodRequestDetailScreen } from '@/screens/PodRequestDetailScreen';
import { VenuePublishScreen } from '@/screens/PublishPageScreens';
import { RegisterVenueScreen } from '@/screens/RegisterVenueScreen';
import { VenueAutoPodsScreen } from '@/screens/VenueAutoPodsScreen';
import { VenueChatsScreen } from '@/screens/VenueChatsScreen';
import { VenueEarningsScreen } from '@/screens/VenueEarningsScreen';
import { VenueEventRequestsScreen } from '@/screens/VenueEventRequestsScreen';
import { VenueFeesScreen } from '@/screens/VenueFeesScreen';
import {
  VenueFoodCouponsScreen,
  VenueFoodDashboardScreen,
  VenueFoodMenuScreen,
  VenueFoodOrdersScreen,
  VenueFoodSettingsScreen,
} from '@/screens/VenueFoodDeskScreens';
import { VenueHealthScreen } from '@/screens/VenueHealthScreen';
import { VenueListScreen } from '@/screens/VenueListScreen';
import { VenueManageScreen } from '@/screens/VenueManageScreen';
import { VenuePodsScreen } from '@/screens/VenuePodsScreen';
import { VenuePricingScreen } from '@/screens/VenuePricingScreen';
import { VenueRentalBookingDetailScreen } from '@/screens/VenueRentalBookingDetailScreen';
import { VenueRentedItemsScreen } from '@/screens/VenueRentedItemsScreen';
import { VenueSettingsScreen } from '@/screens/VenueSettingsScreen';
import {
  VenueAmenitiesScreen,
  VenueCalendarScreen,
  VenueLeavesScreen,
  VenuePriceRulesScreen,
  VenueTypeCapacityScreen,
} from '@/screens/VenueSetupScreens';
import { VerificationScreen } from '@/screens/VerificationScreen';
import { WalletScreen } from '@/screens/WalletScreen';

/** A venue Studio page behind its Admin app flag and the venue-owner role, as in the member app. */
const gated = (screen: ComponentType<object>, flag: string) =>
  withStudioOptionGate(screen, { role: 'VENUE_OWNER', options: 'VenueOptions', flag });

/**
 * Every venue Studio page, by the route name the shared catalogue
 * (@duncit/utils STUDIO_OPTION_LIST.VENUE) and the member app's screens
 * navigate by — so each option, deep link and in-screen link resolves here
 * exactly as it does in the Duncit app.
 */
export const VENUE_STUDIO_ROUTES: Readonly<Record<string, ComponentType<object>>> = {
  VenueManage: VenueManageScreen,
  VenueList: VenueListScreen,
  VenueTypeCapacity: gated(VenueTypeCapacityScreen, 'app_studio_venue_type_capacity'),
  VenueAmenities: gated(VenueAmenitiesScreen, 'app_studio_venue_amenities'),
  VenueLeaves: gated(VenueLeavesScreen, 'app_studio_venue_leaves'),
  VenueFees: VenueFeesScreen,
  VenuePriceRules: gated(VenuePriceRulesScreen, 'app_studio_venue_price_rules'),
  VenueSettings: VenueSettingsScreen,
  VenuePublish: VenuePublishScreen,
  VenueBannerKit: gated(VenueBannerKitScreen, 'app_studio_venue_banner_kit'),
  Verification: VerificationScreen,
  VenuePods: VenuePodsScreen,
  VenueCalendar: gated(VenueCalendarScreen, 'app_studio_venue_calendar'),
  VenueChats: VenueChatsScreen,
  VenueRentedItems: VenueRentedItemsScreen,
  VenueRentalBookingDetail: VenueRentalBookingDetailScreen,
  VenueBanners: gated(VenueBannersScreen, 'app_studio_venue_banners'),
  VenueEventRequests: VenueEventRequestsScreen,
  // The old Slot Requests route opens Workshop & Event Requests.
  VenueSlotRequests: VenueEventRequestsScreen,
  VenuePodRequests: VenuePodRequestsScreen,
  PodRequestDetail: PodRequestDetailScreen,
  VenueChangeRequests: VenueChangeRequestsScreen,
  VenueAutoPods: VenueAutoPodsScreen,
  NearbyHosts: NearbyHostsScreen,
  VenueFoodDashboard: VenueFoodDashboardScreen,
  VenueFoodMenu: VenueFoodMenuScreen,
  VenueFoodOrders: VenueFoodOrdersScreen,
  VenueFoodCoupons: VenueFoodCouponsScreen,
  VenueFoodSettings: VenueFoodSettingsScreen,
  VenueEarnings: VenueEarningsScreen,
  Wallet: WalletScreen,
  VenueHealth: VenueHealthScreen,
  // The old Availability route opens the Venue Pricing Module.
  VenuePricing: VenuePricingScreen,
  VenueAvailability: VenuePricingScreen,
  RegisterVenue: RegisterVenueScreen,
};
