import { lazy } from 'react';

// Route-level code splitting: every page is loaded on demand so the initial
// bundle stays small (first paint downloads only the shell + the landing route)
// instead of shipping all ~50 pages — and their heavy deps (react-quill, slick,
// lottie) — up front. Each page becomes its own cacheable chunk.
export const HomePage = lazy(() => import('../../pages/HomePage'));
export const NotFoundPage = lazy(() => import('../../pages/NotFoundPage'));
export const RegisterPage = lazy(() => import('../../pages/RegisterPage'));
export const LoginPage = lazy(() => import('../../pages/LoginPage'));
export const ForgotPasswordPage = lazy(() => import('../../pages/ForgotPasswordPage'));
export const SignupSurveyPage = lazy(() => import('../../pages/SignupSurveyPage'));
export const SignupReferralPage = lazy(() => import('../../pages/signup-referral-page'));
export const AccountPage = lazy(() => import('../../pages/AccountPage'));
export const ProfilePage = lazy(() => import('../../pages/ProfilePage'));
export const PostPage = lazy(() => import('../../pages/PostPage'));
export const FollowPage = lazy(() => import('../../pages/FollowPage'));
export const PublicProfilePage = lazy(() => import('../../pages/PublicProfilePage'));
export const HostPage = lazy(() => import('../../pages/host-page'));
export const PodDetailsPage = lazy(() => import('../../pages/PodDetailsPage'));
export const PodFeedbackPage = lazy(() => import('../../pages/pod-feedback-page'));
export const FreeJoinSuccessPage = lazy(() => import('../../pages/free-join-success-page'));
export const PodMediaPage = lazy(() => import('../../pages/pod-media-page'));
export const PodChallengeArenaPage = lazy(() => import('../../pages/pod-challenge-arena-page'));
export const HostPodChallengesPage = lazy(() => import('../../pages/host-pod-challenges-page'));
export const ClubDetailsPage = lazy(() => import('../../pages/ClubDetailsPage'));
export const HostsVenuesPage = lazy(() => import('../../pages/HostsVenuesPage'));
export const SurveyGatePage = lazy(() => import('../../pages/survey-gate'));
// Your Pods, Requested Pods and Draft Pods — Host Studio's three pod pages (/host/manage moved to /host/pods).
export const HostYourPodsPage = lazy(() => import('../../pages/host-pods-pages/HostYourPodsPage'));
export const HostRequestedPodsPage = lazy(() => import('../../pages/host-pods-pages/HostRequestedPodsPage'));
export const HostDraftPodsPage = lazy(() => import('../../pages/host-pods-pages/HostDraftPodsPage'));
export const PoliciesListPage = lazy(() => import('../../pages/policies-list-page'));
export const NearbyVenuesPage = lazy(() => import('../../pages/nearby-partners-page/NearbyVenuesPage'));
export const PodRequestsPage = lazy(() => import('../../pages/pod-requests/PodRequestsPage'));
export const PodRequestDetailPage = lazy(() => import('../../pages/pod-request-detail-page'));
export const PodAttendancePage = lazy(() => import('../../pages/pod-attendance-page'));
export const HostApplyPage = lazy(() => import('../../pages/host-apply-page'));
export const HostDashboardPage = lazy(() => import('../../pages/host-dashboard-page'));
export const VerificationPage = lazy(() => import('../../pages/verification-page'));
export const WalletPage = lazy(() => import('../../pages/wallet-page'));
export const VenueManagePage = lazy(() => import('../../pages/VenueManagePage'));
export const VenueEarningsPage = lazy(() => import('../../pages/venue-earnings-page'));
// Workshop & Event Requests (its history tab holds the old slot-request queue).
export const VenueSlotRequestsPage = lazy(() => import('../../pages/venue-requests-page'));
export const NearbyHostsPage = lazy(() => import('../../pages/nearby-partners-page/NearbyHostsPage'));
export const ChangeRequestsPage = lazy(() => import('../../pages/change-requests-page'));
export const VenueAvailabilityPage = lazy(() => import('../../pages/venue-availability-page'));
export const VenueSettingsPage = lazy(() => import('../../pages/venue-settings-page'));
export const VenueFeaturesPage = lazy(() => import('../../pages/venue-features-page'));
export const VenueFeesPage = lazy(() => import('../../pages/venue-fees-page'));
// Venue Options > Calendar and Price Rules — the Partner app's venue setup pages, on the phone.
export const VenueCalendarPage = lazy(() => import('../../pages/venue-calendar-page'));
export const VenuePriceRulesPage = lazy(() => import('../../pages/venue-price-rules-page'));
export const VenueTypeCapacityPage = lazy(() => import('../../pages/venue-type-capacity-page'));
export const VenueOpeningHoursPage = lazy(() => import('../../pages/venue-opening-hours-page'));
export const VenueAmenitiesPage = lazy(() => import('../../pages/venue-amenities-page'));
export const VenueLeavesPage = lazy(() => import('../../pages/venue-leaves-page'));
export const VenueDetailsPage = lazy(() => import('../../pages/VenueDetailsPage'));
export const VenueFoodOrderPage = lazy(() => import('../../pages/venue-food-order-page'));
export const VenueFoodItemPage = lazy(() => import('../../pages/venue-food-item-page'));
export const FoodOrdersPage = lazy(() => import('../../pages/food-orders-page'));
export const RentedItemsPage = lazy(() => import('../../pages/rented-items-page'));
export const ShopTabsPage = lazy(() => import('../../pages/shop-page/ShopTabsPage'));
export const VenuesPage = lazy(() => import('../../pages/venues-page'));
export const FaqsPage = lazy(() => import('../../pages/FaqsPage'));
export const McpPage = lazy(() => import('../../pages/mcp-page'));
export const LearningsPage = lazy(() => import('../../pages/learnings-page'));
export const BadgesPage = lazy(() => import('../../pages/badges-page'));
export const PolicyPage = lazy(() => import('../../pages/PolicyPage'));
export const PodIdeasPage = lazy(() => import('../../pages/PodIdeasPage'));
export const ReferralPage = lazy(() => import('../../pages/referral-page'));
export const DuncitCoinPage = lazy(() => import('../../pages/duncit-coin-page'));
export const CouponsPage = lazy(() => import('../../pages/coupons-page'));
export const DuncitCoinTransactionPage = lazy(() => import('../../pages/duncit-coin-page/CoinTransactionPage'));
export const LeaderboardPage = lazy(() => import('../../pages/leaderboard-page'));
export const AskDuncitPage = lazy(() => import('../../pages/ask-duncit-page'));
export const MembershipPage = lazy(() => import('../../pages/membership-page'));
export const GiftCardsPage = lazy(() => import('../../pages/gift-cards-page'));
export const GiftCardCheckoutPage = lazy(() => import('../../pages/gift-card-checkout-page'));
export const GiftCardRedeemPage = lazy(() => import('../../pages/gift-card-redeem-page'));
export const GiftCardClaimPage = lazy(() => import('../../pages/gift-card-claim-page'));
export const GiftCardOrderPage = lazy(() => import('../../pages/gift-card-order-page'));
export const PodPlansPage = lazy(() => import('../../pages/PodPlansPage'));
export const PodHistoryPage = lazy(() => import('../../pages/PodHistoryPage'));
export const PodHistoryDetailsPage = lazy(() => import('../../pages/PodHistoryDetailsPage'));
export const TicketDetailPage = lazy(() => import('../../pages/support-tickets/TicketDetailPage'));
export const SupportChatPage = lazy(() => import('../../pages/support-chat/SupportChatPage'));
export const SupportHubPage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.SupportHubPage })),
);
export const SosPage = lazy(() => import('../../pages/support-hub').then((m) => ({ default: m.SosPage })));
export const CallbackPage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.CallbackPage })),
);
export const SupportTicketsPage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.SupportTicketsPage })),
);
export const LiveTicketsPage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.LiveTicketsPage })),
);
export const AllTicketsPage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.AllTicketsPage })),
);
export const FeedbackPage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.FeedbackPage })),
);
export const GrievancePage = lazy(() =>
  import('../../pages/support-hub').then((m) => ({ default: m.GrievancePage })),
);
export const CommPreferencePage = lazy(() => import('../../pages/comm-preference-page'));
export const MailPreferencePage = lazy(() => import('../../pages/mail-preference-page'));
export const WhatsAppPreferencePage = lazy(() => import('../../pages/whatsapp-preference-page'));
export const PodOrderingPage = lazy(() => import('../../pages/pod-ordering-page'));
export const HowToBookPage = lazy(() => import('../../pages/how-to-book-page'));
export const MarketingPreferencePage = lazy(() => import('../../pages/marketing-preference-page'));
export const SmsPreferencePage = lazy(() => import('../../pages/sms-preference-page'));
export const PrivacyPage = lazy(() => import('../../pages/privacy-page'));
export const AiUsagePage = lazy(() => import('../../pages/ai-usage-page'));
export const AccountHealthPage = lazy(() => import('../../pages/AccountHealthPage'));
export const VenueHealthPage = lazy(() => import('../../pages/VenueHealthPage'));
export const CheckoutPage = lazy(() => import('../../pages/CheckoutPage'));
export const ProductCheckoutPage = lazy(() => import('../../pages/product-checkout-page'));
export const CartPage = lazy(() => import('../../pages/CartPage'));
export const ShopPage = lazy(() => import('../../pages/shop-page'));
export const ProductDetailPage = lazy(() => import('../../pages/ProductDetailPage'));
export const OrdersHistoryPage = lazy(() => import('../../pages/OrdersHistoryPage'));
export const OrderDetailPage = lazy(() => import('../../pages/order-detail-page'));
export const AddressBookPage = lazy(() => import('../../pages/AddressBookPage'));
export const ExplorePage = lazy(() => import('../../pages/ExplorePage'));
export const SearchPage = lazy(() => import('../../pages/search-page'));
export const PreviousPodsPage = lazy(() => import('../../pages/PreviousPodsPage'));
export const HappeningNearbyPage = lazy(() => import('../../pages/HappeningNearbyPage'));
export const DiscoverNearbyPage = lazy(() => import('../../pages/discover-nearby'));
export const CityLaunchPage = lazy(() => import('../../pages/city-launch-page'));
export const CreatePodPage = lazy(() => import('../../pages/create-pod-page'));
export const PodPendingPage = lazy(() => import('../../pages/pod-pending-page'));
export const BookingPage = lazy(() => import('../../pages/booking-page'));
export const EarnPage = lazy(() => import('../../pages/earn-page'));
export const GigsPage = lazy(() => import('../../pages/gigs-page'));
export const GigDetailPage = lazy(() => import('../../pages/gigs-page/GigDetailPage'));
export const GigEditorPage = lazy(() => import('../../pages/gigs-page/GigEditorPage'));
export const MyGigsPage = lazy(() => import('../../pages/gigs-page/MyGigsPage'));
export const FreelancerProfilePage = lazy(() => import('../../pages/gigs-page/FreelancerProfilePage'));
export const TourGuidePage = lazy(() => import('../../pages/tour-guide-page'));
export const ProductsManagePage = lazy(() => import('../../pages/products-manage-page'));
export const SavedItemsPage = lazy(() => import('../../pages/SavedItemsPage'));
export const ContactsPage = lazy(() => import('../../pages/contacts-page'));
export const ClubsPage = lazy(() => import('../../pages/ClubsPage'));
export const ClubStudioPage = lazy(() => import('../../pages/club-studio'));
export const ClubAdminDashboardPage = lazy(() => import('../../pages/club-admin-dashboard-page'));
export const ClubMonitoringPage = lazy(() => import('../../pages/club-monitoring-page'));
export const ClubPodsPage = lazy(() => import('../../pages/club-pods-page'));
export const ClubPodEditorPage = lazy(() => import('../../pages/club-pod-editor-page'));
export const ClubPodDetailsPage = lazy(() => import('../../pages/club-pod-details-page'));
export const ClubAutoPodEditorPage = lazy(() => import('../../pages/club-auto-pod-editor-page'));
export const ClubEditPage = lazy(() => import('../../pages/club-edit-page'));
export const ClubWhatsappPage = lazy(() => import('../../pages/club-whatsapp-page'));
export const ClubHostsPage = lazy(() => import('../../pages/club-hosts-page'));
export const ClubHostDetailPage = lazy(() => import('../../pages/club-host-detail-page'));
export const ChatsPage = lazy(() => import('../../pages/ChatsPage'));
export const ChatRoomPage = lazy(() => import('../../pages/ChatRoomPage'));
// The private thread between a pod's hosts and its venue (also the push link).
export const VenueChatPage = lazy(() => import('../../pages/venue-chat-page'));
export const VenueChatsPage = lazy(() => import('../../pages/venue-chats-page'));
export const MenuPage = lazy(() => import('../../pages/menu-page'));
export const VenueAutoPodsPage = lazy(() => import('../../pages/venue-auto-pods-page'));
export const HostAutoPodsPage = lazy(() => import('../../pages/host-auto-pods-page'));
export const ClubAutoPodsPage = lazy(() => import('../../pages/club-auto-pods-page'));
export const StudioOptionsPage = lazy(() => import('../../pages/studio-options'));
export const RegisterVenuePage = lazy(() => import('../../pages/register-venue-page'));
export const VenueListPage = lazy(() => import('../../pages/venue-list-page'));
export const VenuePublishPage = lazy(() => import('../../pages/venue-publish-page'));
// Venue Options → the food desk: Dashboard, Food Orders, Food Coupons (@duncit/venue-food).
export const VenueFoodPage = lazy(() => import('../../pages/venue-food-page'));
// Venue Options → Venue Smart: POS, kitchen, POS settings, tables, devices, cameras, insights (@duncit/venue-smart).
export const VenueSmartPage = lazy(() => import('../../pages/venue-smart-page'));
export const VenueRentedItemsPage = lazy(() => import('../../pages/venue-rented-items-page'));
export const VenuePodsPage = lazy(() => import('../../pages/venue-pods-page'));
export const HostPublishPage = lazy(() => import('../../pages/host-publish-page'));
export const HostSharePage = lazy(() => import('../../pages/host-share-page'));
export const HostCategoriesPage = lazy(() => import('../../pages/host-categories-page'));
export const BrandOrdersPage = lazy(() => import('../../pages/brand-orders-page'));
export const BrandOrderDetailPage = lazy(() => import('../../pages/brand-order-detail-page'));
export const BrandWarehousesPage = lazy(() => import('../../pages/brand-warehouses-page'));
// Studio options with an Admin flag of their own (studioOptionRoutes).
export const HostEventRequestsPage = lazy(() => import('../../pages/host-event-requests-page'));
export const BannerKitPage = lazy(() => import('../../pages/banner-kit-page/BannerKitPage'));
export const BannersPage = lazy(() => import('../../pages/banner-kit-page/BannersPage'));
export const BrandListPage = lazy(() => import('../../pages/brand-list-page'));
export const BrandDetailsPage = lazy(() => import('../../pages/brand-details-page'));
// Brand setup, settings and products (@duncit/brand-studio).
export const BrandStudioPage = lazy(() => import('../../pages/brand-studio-page'));
export const BrandWizardStudioPage = lazy(() => import('../../pages/brand-wizard-page'));
export const BrandIntegrationsPage = lazy(() => import('../../pages/brand-integrations-page'));
export const BrandReturnsPage = lazy(() => import('../../pages/brand-returns-page'));
export const BrandDeletionRefundsPage = lazy(() => import('../../pages/brand-deletion-refunds-page'));
