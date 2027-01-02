import { AddressBookScreen } from '@/screens/AddressBookScreen';
import { BadgesScreen } from '@/screens/BadgesScreen';
import { ChatRoomScreen } from '@/screens/ChatRoomScreen';
import { VenueChatScreen } from '@/screens/VenueChatScreen';
import { ChatsScreen } from '@/screens/ChatsScreen';
import { CheckoutScreen } from '@/screens/CheckoutScreen';
import { FreeJoinSuccessScreen } from '@/screens/FreeJoinSuccessScreen';
import { CityLaunchScreen } from '@/screens/CityLaunchScreen';
import { ClubDetailsScreen } from '@/screens/ClubDetailsScreen';
import { DuncitCoinScreen } from '@/screens/DuncitCoinScreen';
import { DuncitCoinTransactionScreen } from '@/screens/DuncitCoinTransactionScreen';
import { FaqsScreen } from '@/screens/FaqsScreen';
import { McpScreen } from '@/screens/McpScreen';
import { VenueFeaturesScreen } from '@/screens/VenueFeaturesScreen';
import { TutorialsScreen } from '@/screens/TutorialsScreen';
import { FollowListScreen } from '@/screens/FollowListScreen';
import { FollowingScreen } from '@/screens/FollowingScreen';
import { GiftCardCheckoutScreen } from '@/screens/GiftCardCheckoutScreen';
import { GiftCardClaimScreen } from '@/screens/GiftCardClaimScreen';
import { GiftCardOrderScreen } from '@/screens/GiftCardOrderScreen';
import { GiftCardRedeemScreen } from '@/screens/GiftCardRedeemScreen';
import { GiftCardsScreen } from '@/screens/GiftCardsScreen';
import { HappeningNearbyScreen } from '@/screens/HappeningNearbyScreen';
import { MarketingPreferenceScreen } from '@/screens/MarketingPreferenceScreen';
import { PodOrderingScreen } from '@/screens/PodOrderingScreen';
import { HowToBookScreen } from '@/screens/HowToBookScreen';
import { DiscoverNearbyScreen } from '@/screens/DiscoverNearbyScreen';
import { HostPageScreen } from '@/screens/HostPageScreen';
import { HostsVenuesScreen } from '@/screens/HostsVenuesScreen';
import { LeaderboardScreen } from '@/screens/LeaderboardScreen';
import { MembershipScreen } from '@/screens/MembershipScreen';
import { NotFoundScreen } from '@/screens/NotFoundScreen';
import { PodDetailsScreen } from '@/screens/PodDetailsScreen';
import { PodFeedbackScreen } from '@/screens/PodFeedbackScreen';
import { PodIdeasScreen } from '@/screens/PodIdeasScreen';
import { PodPlansScreen } from '@/screens/PodPlansScreen';
import { PoliciesScreen } from '@/screens/PoliciesScreen';
import { PolicyScreen } from '@/screens/PolicyScreen';
import { PostDetailScreen } from '@/screens/PostDetailScreen';
import { PreviousPodsScreen } from '@/screens/PreviousPodsScreen';
import { PublicProfileScreen } from '@/screens/PublicProfileScreen';
import { ReferralScreen } from '@/screens/ReferralScreen';
import { CouponsScreen } from '@/screens/CouponsScreen';
import { SupportTicketsScreen } from '@/screens/SupportTicketsScreen';
import { TourGuideScreen } from '@/screens/TourGuideScreen';
import { VenueDetailsScreen } from '@/screens/VenueDetailsScreen';
import { VenueFoodOrderScreen } from '@/screens/VenueFoodOrderScreen';
import { VenueFoodItemScreen } from '@/screens/VenueFoodItemScreen';
import { MyFoodOrdersScreen } from '@/screens/MyFoodOrdersScreen';
import { MyRentedItemsScreen } from '@/screens/MyRentedItemsScreen';
import { VenueFeedbackHistoryScreen } from '@/screens/VenueFeedbackHistoryScreen';
import { VenueFeedbackScreen } from '@/screens/VenueFeedbackScreen';
import { VenueReviewLandingScreen } from '@/screens/VenueReviewLandingScreen';
import { FreelancerProfileScreen } from '@/screens/FreelancerProfileScreen';
import { GigJobDetailScreen } from '@/screens/GigJobDetailScreen';
import { GigJobFormScreen } from '@/screens/GigJobFormScreen';
import { GigJobsScreen } from '@/screens/GigJobsScreen';
import { MyGigJobsScreen } from '@/screens/MyGigJobsScreen';
import { OrderDetailScreen } from '@/screens/OrderDetailScreen';
import { OrdersHistoryScreen } from '@/screens/OrdersHistoryScreen';
import { ProductCheckoutScreen } from '@/screens/ProductCheckoutScreen';
import { ProductDetailScreen } from '@/screens/ProductDetailScreen';
import { ShopScreen } from '@/screens/ShopScreen';
import { withProductGate } from '@/navigation/withProductGate';
import { Stack } from './stack';

/** Product screens behind the one system flag, built at module scope (S6478). */
const GatedOrdersHistoryScreen = withProductGate(OrdersHistoryScreen);
const GatedOrderDetailScreen = withProductGate(OrderDetailScreen);
const GatedProductCheckoutScreen = withProductGate(ProductCheckoutScreen);
const GatedProductDetailScreen = withProductGate(ProductDetailScreen);
const GatedShopScreen = withProductGate(ShopScreen);

/** Second half of the signed-in app stack — discovery, details, shop and gift routes. */
export function renderDiscoveryScreens() {
  return (
    <>
      <Stack.Screen name="PodIdeas" component={PodIdeasScreen} />
      <Stack.Screen name="Referral" component={ReferralScreen} />
      <Stack.Screen name="Coupons" component={CouponsScreen} />
      <Stack.Screen name="DuncitCoin" component={DuncitCoinScreen} />
      <Stack.Screen name="DuncitCoinTransaction" component={DuncitCoinTransactionScreen} />
      <Stack.Screen name="PreviousPods" component={PreviousPodsScreen} />
      <Stack.Screen name="HappeningNearby" component={HappeningNearbyScreen} />
      <Stack.Screen name="MarketingPreference" component={MarketingPreferenceScreen} />
      <Stack.Screen name="PodOrdering" component={PodOrderingScreen} />
      <Stack.Screen name="HowToBook" component={HowToBookScreen} />
      <Stack.Screen name="DiscoverNearby" component={DiscoverNearbyScreen} />
      <Stack.Screen name="Faqs" component={FaqsScreen} />
      <Stack.Screen name="Mcp" component={McpScreen} />
      <Stack.Screen name="VenueFeatures" component={VenueFeaturesScreen} />
      <Stack.Screen name="Tutorials" component={TutorialsScreen} />
      <Stack.Screen name="Badges" component={BadgesScreen} />
      <Stack.Screen name="TourGuide" component={TourGuideScreen} />
      <Stack.Screen name="PodPlans" component={PodPlansScreen} />
      <Stack.Screen name="Policies" component={PoliciesScreen} />
      <Stack.Screen name="SupportTickets" component={SupportTicketsScreen} />
      <Stack.Screen name="Policy" component={PolicyScreen} getId={({ params }) => params.slug} />
      <Stack.Screen name="ChatRoom" component={ChatRoomScreen} />
      <Stack.Screen name="VenueChat" component={VenueChatScreen} />
      {/* A page that opens ANOTHER page of its own kind (a similar pod, a
          follower's profile, a linked policy) must push a new screen: without
          an id React Navigation reuses the open one, which kept the previous
          page's scroll offset and made Back skip it. */}
      <Stack.Screen
        name="PodDetails"
        component={PodDetailsScreen}
        getId={({ params }) => params.podId ?? `${params.clubSlug}/${params.podSlug}`}
      />
      <Stack.Screen name="PodFeedback" component={PodFeedbackScreen} />
      <Stack.Screen
        name="ClubDetails"
        component={ClubDetailsScreen}
        getId={({ params }) => params.clubId ?? params.clubSlug}
      />
      <Stack.Screen name="HostsVenues" component={HostsVenuesScreen} />
      {/* Both were bottom tabs; the account menu's grid pushes them now. */}
      <Stack.Screen name="Chats" component={ChatsScreen} />
      <Stack.Screen name="Following" component={FollowingScreen} />
      <Stack.Screen
        name="PublicProfile"
        component={PublicProfileScreen}
        getId={({ params }) => params.userId}
      />
      <Stack.Screen
        name="PostDetail"
        component={PostDetailScreen}
        getId={({ params }) => params.postId}
      />
      <Stack.Screen
        name="Follow"
        component={FollowListScreen}
        getId={({ params }) => params.userId}
      />
      <Stack.Screen
        name="HostPage"
        component={HostPageScreen}
        getId={({ params }) => params.handle}
      />
      <Stack.Screen
        name="VenueDetails"
        component={VenueDetailsScreen}
        getId={({ params }) => params.venueId}
      />
      <Stack.Screen name="VenueFoodOrder" component={VenueFoodOrderScreen} />
      <Stack.Screen
        name="VenueFoodItem"
        component={VenueFoodItemScreen}
        getId={({ params }) => params.itemId}
      />
      <Stack.Screen name="MyFoodOrders" component={MyFoodOrdersScreen} />
      <Stack.Screen name="MyRentedItems" component={MyRentedItemsScreen} />
      <Stack.Screen name="VenueReviewLanding" component={VenueReviewLandingScreen} />
      <Stack.Screen name="VenueFeedback" component={VenueFeedbackScreen} />
      <Stack.Screen name="VenueFeedbackHistory" component={VenueFeedbackHistoryScreen} />
      <Stack.Screen name="GigJobs" component={GigJobsScreen} />
      <Stack.Screen
        name="GigJobDetail"
        component={GigJobDetailScreen}
        getId={({ params }) => params.id}
      />
      <Stack.Screen name="GigJobForm" component={GigJobFormScreen} />
      <Stack.Screen name="MyGigJobs" component={MyGigJobsScreen} />
      <Stack.Screen name="FreelancerProfile" component={FreelancerProfileScreen} />
      <Stack.Screen name="CityLaunch" component={CityLaunchScreen} />
      <Stack.Screen name="Checkout" component={CheckoutScreen} />
      <Stack.Screen name="FreeJoinSuccess" component={FreeJoinSuccessScreen} />
      <Stack.Screen name="ProductCheckout" component={GatedProductCheckoutScreen} />
      <Stack.Screen name="Shop" component={GatedShopScreen} />
      <Stack.Screen
        name="ProductDetail"
        component={GatedProductDetailScreen}
        getId={({ params }) => params.productId}
      />
      <Stack.Screen name="OrdersHistory" component={GatedOrdersHistoryScreen} />
      <Stack.Screen name="OrderDetail" component={GatedOrderDetailScreen} />
      <Stack.Screen name="AddressBook" component={AddressBookScreen} />
      <Stack.Screen name="Leaderboard" component={LeaderboardScreen} />
      <Stack.Screen name="Membership" component={MembershipScreen} />
      <Stack.Screen name="GiftCards" component={GiftCardsScreen} />
      <Stack.Screen name="GiftCardCheckout" component={GiftCardCheckoutScreen} />
      <Stack.Screen name="GiftCardRedeem" component={GiftCardRedeemScreen} />
      <Stack.Screen name="GiftCardClaim" component={GiftCardClaimScreen} />
      <Stack.Screen name="GiftCardOrder" component={GiftCardOrderScreen} />
      <Stack.Screen name="NotFound" component={NotFoundScreen} />
    </>
  );
}
