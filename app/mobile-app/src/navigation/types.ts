import type { NavigatorScreenParams } from '@react-navigation/native';

import type { TabParamList } from '@/navigation/tabs';
import type { GoogleSignupHandoff, RecoveryHandoff, TruecallerSignupProof } from '@duncit/utils';

import type { GiftCardSelection } from '@/utils/gift-cards';
import type { VenueSmartStackParamList } from '@/venueSmart/routes';

/** A sign-in method chosen on the Login options — its own stack entry (/login/with-otp). */
export type LoginMethod = 'OTP' | 'PASSWORD';

/** A studio's screen params: it opens on its dashboard; `tab: 'studio'` opens every option of
 * the studio, `search: '1'` the same with the Studio search focused. */
export type StudioOptionsParams = { search?: string; tab?: 'studio' } | undefined;

/** The single React Navigation stack. Auth/Survey/App screens are gated by the
 * auth store, but they share one param list for typed navigation everywhere. */
export type RootStackParamList = {
  /**
   * Optionally carrying the credential signup's "you're already on Duncit —
   * log in?" was answered with, spent on the provider login once (claimed).
   */
  /** The first-visit slider, before sign-in. */
  Intro: undefined;
  Login: { socialLogin?: GoogleSignupHandoff; step?: LoginMethod } | undefined;
  /**
   * Optionally carrying the credential the login screen's "no Duncit account
   * yet" invite was answered with, so signup opens on the Google door already
   * holding it rather than on a button they have just pressed. The screen
   * CLAIMS it once: a param outlives the remount that re-reads it, and the
   * credential behind it must be spent exactly once.
   */
  Signup:
    { googleSignup?: GoogleSignupHandoff; truecallerSignup?: TruecallerSignupProof } | undefined;
  /** Optionally carrying the sign-in step's tab and boxes, so the code goes straight there. */
  ForgotPassword: { recovery?: RecoveryHandoff } | undefined;
  Survey: undefined;
  /** Google signup only: the skippable "got a referral code?" step. */
  ReferralPrompt: undefined;
  /** Account menu as its own page (URL /menu) — Back/refresh work. */
  Menu: undefined;
  Home: NavigatorScreenParams<TabParamList> | undefined;
  Search: undefined;
  // verifyEmail scrolls straight to the email-verification section, the RN twin
  // of mWeb's /profile?verifyEmail=1.
  Profile: { verifyEmail?: boolean } | undefined;
  Account: undefined;
  AccountHealth: undefined;
  /** Profile Settings → Communication Preferences: the hub that lists the
   * three channels. Twin of mWeb's /account/communication. */
  CommPreference: undefined;
  /** Profile Settings → Privacy & data: tracking choices and the data download.
   * Twin of mWeb's /account/privacy. */
  Privacy: undefined;
  /** Menu → AI usage: the member's AI limit and what they used. Twin of mWeb's /account/ai-usage. */
  AiUsage: undefined;
  /** Communication Preferences → Mail, the twin of mWeb's /account/mail-preference. */
  MailPreference: undefined;
  /** Profile → WhatsApp Preference, mWeb's /account/whatsapp-preference. */
  WhatsAppPreference: undefined;
  /** What decides the order of the pod lists, mWeb's /how-pods-are-ordered. */
  PodOrdering: undefined;
  /** The four steps of a booking, mWeb's /how-to-book. */
  HowToBook: undefined;
  /** Communication Preferences → Offers and news, mWeb's /account/marketing-preference. */
  MarketingPreference: undefined;
  /** Profile → SMS Preference, mWeb's /account/sms-preference. */
  SmsPreference: undefined;
  /** `check` names the one check whose own page this is; without it, the list. */
  Verification: { check?: string } | undefined;
  VenueHealth: { venueId: string };
  Saved: undefined;
  /** Your Contacts on Duncit, mWeb's /contacts. */
  Contacts: undefined;
  PodHistory: undefined;
  PodHistoryDetails: { membershipId: string };
  /** Booking deep link from the receipt email; forwards to the pod detail. */
  Booking: { bookingId: string };
  BecomeHost: undefined;
  /** /host/pods — Your Pods (published: Upcoming, Live now, Past). */
  HostManage: undefined;
  /** /host/requested-pods — waiting for a venue, or turned down. */
  HostRequestedPods: undefined;
  /** /host/draft-pods — autosaved and saved drafts. */
  HostDraftPods: undefined;
  /** Host Studio > Your Pods > actions > See Marked Attendance. */
  PodAttendance: { podId: string };
  /** Host Studio > Your Pods > actions > Challenges. */
  HostPodChallenges: { podId: string };
  /** The full-screen Live Challenge Arena (also the published result). */
  /** `checkpoint` is what a scanned checkpoint QR link carries (`<tool>.<code>`). */
  ChallengeArena: { podId: string; challengeId: string; checkpoint?: string };
  /** A pod's own photos and videos — the host's, and the guests' from the link. */
  PodMedia: { podId: string };
  HostApply: undefined;
  HostDashboard: undefined;
  Wallet: undefined;
  /** `partnerRequestId` opens a fresh pod on a Pod Request's confirmed venue + slot. */
  /** `hostAgainPodId`: open filled from one of the host's earlier pods ("Host again"). */
  CreatePod:
    | {
        draftId?: string;
        partnerRequestId?: string;
        /** The same id as `partnerRequestId`, as the Partner app's mWeb link
         * names it (`/create-pod?partner_request_id=…`) when it opens in the app. */
        partner_request_id?: string;
        hostAgainPodId?: string;
        pickVenueId?: string;
      }
    | undefined;
  /** Post-create waiting screen while the venue slot request is PENDING. */
  PodPending: { podId: string };
  RegisterVenue: undefined;
  /** Add a venue (`venueId: 'new'`) or edit one, on the Partner app's paths. */
  VenueForm: { venueId: string };
  VenueManage: undefined;
  VenueEarnings: undefined;
  /** /venues/slot-requests — the old path; opens Workshop & Event Requests. */
  VenueSlotRequests: undefined;
  /** /venues/event-requests — Workshop & Event Requests (mWeb's exact path). */
  VenueEventRequests: undefined;
  /** /venues/nearby-hosts — Venue Studio's Search Nearby Hosts (mWeb's exact path). */
  NearbyHosts: undefined;
  /** /host/nearby-venues — Host Studio's Search Nearby Venues (mWeb's exact path). */
  NearbyVenues: undefined;
  /** Studio menu → Requests → Pod Requests, one inbox per side. */
  HostPodRequests: undefined;
  VenuePodRequests: undefined;
  /** /pod-requests/:id — one Pod Request; its notifications land here. */
  PodRequestDetail: { id: string };
  ChangeRequests: undefined;
  /** Each studio's Change Requests, filtered to it (/venues|host|clubs/change-requests). */
  VenueChangeRequests: undefined;
  HostChangeRequests: undefined;
  ClubChangeRequests: undefined;
  /** /venues/availability — the old path; opens the Venue Pricing Module. */
  VenueAvailability: undefined;
  /** /venues/pricing — the Venue Pricing Module (mWeb's exact path). */
  VenuePricing: undefined;
  /** /venues/settings — the owner's cancellation policy (mWeb's exact path). */
  VenueSettings: undefined;
  VenueFees: undefined;
  /** Auto Pods a venue may accept — the FIRST of the three enrolments. */
  VenueAutoPods: undefined;
  /** Auto Pods waiting for a host, once a venue has dated them. */
  HostAutoPods: undefined;
  /** Auto Pods waiting for a club admin to attach them to one of their clubs. */
  ClubAutoPods: { notice?: 'opened' } | undefined;
  Earn: undefined;
  ListProduct: undefined;
  BeClubAdmin: undefined;
  /** Club Studio — pods across the clubs the signed-in user administers. */
  ClubManage: undefined;
  /** /clubs/dashboard — the Club Admin's figures across every club they run. */
  ClubAdminDashboard: undefined;
  /** /clubs/monitoring — the AI-monitored trail of every pod edit in their clubs. */
  ClubPodMonitoring: undefined;
  /** /clubs/:clubId/pods — one club's pods. `notice` is what the editor just did. */
  ClubPods: { clubId: string; notice?: 'created' | 'updated' | 'draft' };
  /** /clubs/:clubId/pods/new — a new pod, pinned to the club. */
  ClubPodEditor: { clubId: string };
  /** /clubs/:clubId/auto-pods/new — a new Auto Pod, claimed for the club. */
  ClubAutoPodEditor: { clubId: string };
  /** /clubs/:clubId/pods/:podId/edit — the same editor over an existing pod. Its
   * own screen because React Navigation gives a screen ONE path and mWeb has two. */
  ClubPodEdit: { clubId: string; podId: string };
  /** /clubs/:clubId/pods/:podId — the club-scoped pod detail: roster, payments,
   * ratings and the audit trail. NOT the public pod page (rule 27). */
  ClubPodDetails: { clubId: string; podId: string };
  /** /clubs/:clubId/edit — the club's own page. */
  ClubEdit: { clubId: string };
  /** /clubs/:clubId/whatsapp — the club's WhatsApp automation: settings, preview, status, followers, log. */
  ClubWhatsapp: { clubId: string };
  /** /clubs/:clubId/hosts — everyone who hosts the club's pods, with contacts and score. */
  ClubHosts: { clubId: string };
  /** /clubs/:clubId/hosts/:userId — one host of the club: score, engagement and pods. */
  ClubHostDetail: { clubId: string; userId: string };
  ProductsManage: undefined;
  /** The studios' Options pages — the one highlighted sidebar entry per studio.
   * `search: '1'` (mWeb's `?search=1`) opens with the Studio search focused:
   * the header's search icon in a partner studio. */
  VenueOptions: StudioOptionsParams;
  HostOptions: StudioOptionsParams;
  ClubOptions: StudioOptionsParams;
  BrandOptions: StudioOptionsParams;
  /** Venue Options → Your Venues, Publish Your Venue, Pods at Your Venue. */
  VenueList: undefined;
  VenuePublish: undefined;
  VenuePods: undefined;
  /** Venue Options → Venue Chat: every host conversation at the picked venue. */
  VenueChats: undefined;
  /** Venue Options → the food desk: Food Dashboard, Food Orders, Food Coupons. */
  VenueFoodDashboard: undefined;
  VenueFoodMenu: undefined;
  VenueFoodSettings: undefined;
  VenueFoodOrders: undefined;
  VenueFoodCoupons: undefined;
  /** Venue Options → Rented Items. */
  VenueRentedItems: undefined;
  /** Venue Options → Rented Items → one rental: guest, refund, proofs and activity. */
  VenueRentalBookingDetail: { id: string };
  /** Host Options → Publish Your Host Page, Host Share, Your Categories. */
  HostPublish: undefined;
  HostShare: undefined;
  HostCategories: undefined;
  /** Host Options → Event Requests, Banner Kit and Banners (each behind its app flag). */
  HostEventRequests: undefined;
  HostBannerKit: undefined;
  HostBanners: undefined;
  /** Venue Options → the venue setup pages, Banner Kit and Banners (each behind its app flag). */
  VenueCalendar: undefined;
  VenueTypeCapacity: undefined;
  VenueOpeningHours: undefined;
  VenueAmenities: undefined;
  VenueLeaves: undefined;
  VenuePriceRules: undefined;
  VenueBannerKit: undefined;
  VenueBanners: undefined;
  /** Brand Options → Brand Orders, one order, and ShipRocket Warehouses. */
  BrandOrders: undefined;
  BrandOrderDetail: { id: string };
  /** One brand's pickup addresses when `brandId` is given (the Partner app's brand settings); every brand's otherwise. */
  BrandWarehouses: { brandId?: string } | undefined;
  /** Brand Options → Your Brands (and one brand), Integrations, Product Returns, Deletion Refunds. */
  BrandList: undefined;
  BrandDetails: { id: string };
  BrandIntegrations: undefined;
  BrandReturns: undefined;
  BrandDeletionRefunds: undefined;
  /** The brand wizard: a new brand without `id`; `step` opens one step (e.g. `integration`). */
  BrandWizard: { id?: string; step?: string } | undefined;
  /** One brand's products: the list, one product, its settings, and the listing editor (new without `productId`). */
  BrandProducts: { brandId: string; notice?: 'submitted' | 'updated' };
  BrandProductDetail: { brandId: string; productId: string };
  BrandProductSettings: { brandId: string; productId: string };
  BrandProductEditor: { brandId: string; productId?: string };
  Support: undefined;
  Sos: undefined;
  Callback: undefined;
  ChatWithUs: undefined;
  LiveChat: undefined;
  /** Ask Duncit, the role-based assistant; `from` is the app path it was opened about. */
  AskDuncit: { conversationId?: string; from?: string } | undefined;
  AllSupportTickets: undefined;
  Feedback: undefined;
  Grievance: undefined;
  TicketDetails: { ticketId: string };
  PodIdeas: undefined;
  Referral: undefined;
  /** `code`: the one a tapped offer notification named, shown first. */
  Coupons: { code?: string } | undefined;
  DuncitCoin: undefined;
  /** One row of the member's coin ledger — mWeb's /duncit-coin/:txnId. */
  DuncitCoinTransaction: { txnId: string };
  Faqs: undefined;
  Mcp: undefined;
  VenueFeatures: undefined;
  /** Filters ride as the same query names mWeb uses (q, topic, lang) plus v, a tutorial to open on. */
  Tutorials: { q?: string; topic?: string; lang?: string; show?: string; v?: string } | undefined;
  Badges: undefined;
  TourGuide: undefined;
  PodPlans: undefined;
  Policies: undefined;
  // Every field prefills the create-ticket form (mWeb passes the same as query params).
  SupportTickets:
    | { podId?: string; podTitle?: string; subject?: string; message?: string; category?: string }
    | undefined;
  Policy: { slug: string };
  /** A pod's room (`podId`) or a club's room (`clubId`). */
  ChatRoom: { podId?: string; clubId?: string; title: string };
  /** The private thread between a pod's hosts and its venue — mWeb's /venue-chat/:podId. */
  VenueChat: { podId: string };
  // Always the slug pair (/club/:clubSlug/pod/:podSlug) — both in-app taps and
  // shared mWeb deep links — so the web URL matches mWeb exactly; resolved to a
  // doc id via podBySlugs. podId/title stay for back-compat with older links.
  PodDetails: { podId?: string; clubSlug?: string; podSlug?: string; title?: string };
  /** Rating form behind the link a host shares — mWeb's /pod/:podId/feedback. */
  PodFeedback: { podId: string };
  // Always the club slug (/club/:clubSlug) — in-app taps and shared deep links —
  // resolved to a doc id via clubBySlug. clubId/title stay for back-compat.
  ClubDetails: { clubId?: string; clubSlug?: string; title?: string };
  // initialIndex = pod index to land on ("See all" continues after the home
  // rail's cap).
  PreviousPods: { initialIndex?: number } | undefined;
  HappeningNearby: { initialIndex?: number } | undefined;
  /** Discover pods near you — the map of live pods around the member (mWeb /discover-nearby). */
  DiscoverNearby: undefined;
  // Pod-membership checkout (pod_amount only — never carries products).
  Checkout: { podId: string; seats?: number };
  /** Where a FREE pod's instant join lands — the checkout confirmation with the
   * ticket and nothing paid (mWeb /pod/:podId/booked). */
  FreeJoinSuccess: { podId: string };
  // Standalone product checkout — EVERY cart line pays in one product payment.
  ProductCheckout: undefined;
  Shop: undefined;
  OrdersHistory: undefined;
  // One of the buyer's own pod-shop orders (mWeb /orders/:orderId).
  OrderDetail: { orderId: string };
  AddressBook: undefined;
  Leaderboard: undefined;
  Membership: undefined;
  GiftCards: undefined;
  GiftCardCheckout: { selection: GiftCardSelection };
  GiftCardRedeem: undefined;
  GiftCardClaim: { code: string };
  GiftCardOrder: { orderNo: string };
  ProductDetail: { productId: string };
  HostsVenues: undefined;
  /** Pod rooms and the people you follow. Both were bottom tabs; they are
   * pushed screens now, opened from the account menu's grid. */
  Chats: undefined;
  Following: undefined;
  /**
   * Someone else’s profile. `userId` carries the @handle when the link came
   * from a share (`/u/<handle>`) and a raw user id when it came from inside
   * the app; `publicUserProfile` resolves either.
   */
  PublicProfile: { userId: string };
  /** /hosts/:handle — a host's published page (the link and QR from Host Options →
   * Publish), on mWeb's exact path. `handle` is the @username or a user id. */
  HostPage: { handle: string };
  PostDetail: { postId: string };
  Follow: { userId: string; tab: 'followers' | 'following' };
  /** `table` is a table sticker's (`?table=5`): the food checkout starts with it filled in.
   * `qr` is a Venue Smart table's own token (`?qr=…`): it lets the guest call a staff member. */
  VenueDetails: { venueId: string; table?: string; qr?: string };
  /** /review/:venueId — where a venue's review QR lands; works signed out. `src` is the
   * placement (table, receipt…) and `ref` its own reference, both counted by the server. */
  VenueReviewLanding: { venueId: string; src?: string; ref?: string };
  /** /venue/:venueId/feedback — the signed-in guest's Duncit feedback on a visit there. */
  VenueFeedback: { venueId: string };
  /** /venue-feedback — every venue feedback the member gave. */
  VenueFeedbackHistory: undefined;
  /** /venue/:venueId/food-order/:orderId — a food order placed from the venue's menu;
   * `key` is the order's access key, riding in the link as `?key=`; `feedback`
   * (`?feedback=1`, the "rate your order" link) opens the screen on its rating card. */
  VenueFoodOrder: { venueId: string; orderId: string; key?: string; feedback?: string };
  /** /venue/:venueId/food/:itemId — a dish's own page, opened from its name on the menu. */
  VenueFoodItem: { venueId: string; itemId: string };
  /** /food-orders — Your Food Orders: the account's and this device's orders from venue menus. */
  MyFoodOrders: undefined;
  /** My Rented Items (mWeb /rented-items). */
  MyRentedItems: undefined;
  /** Gig Jobs (mWeb /gigs): the board, one gig, the post form, My posts. */
  GigJobs: undefined;
  GigJobDetail: { id: string };
  /** No id = a new post; an id = editing the viewer's own gig. */
  GigJobForm: { id?: string };
  MyGigJobs: undefined;
  /** Earn with Duncit's self-serve freelancer step (mWeb /earn/freelancer). */
  FreelancerProfile: undefined;
  /** /city-launch/:locationId — a not-yet-launched city's waitlist (its slug, or Location.id). */
  CityLaunch: { locationId: string };
  NotFound: undefined;
} & VenueSmartStackParamList;

/**
 * Param-less destinations reachable from the account drawer menu — the stack's
 * own screens plus the bottom tabs, because the menu's Shop group still offers
 * the Cart and the cart is a tab now. {@link TAB_ROUTE_NAMES} is how a caller
 * tells the two apart at runtime.
 */
export type MenuRoute = keyof TabParamList | MenuStackRoute;

/** The stack half of {@link MenuRoute}. */
export type MenuStackRoute = Exclude<
  keyof RootStackParamList,
  | 'Menu'
  | 'CreatePod'
  | 'PodRequestDetail'
  | 'PodPending'
  | 'PodAttendance'
  | 'HostPodChallenges'
  | 'ChallengeArena'
  | 'PodMedia'
  | 'Policy'
  | 'TicketDetails'
  | 'Login'
  | 'Signup'
  | 'ForgotPassword'
  | 'Survey'
  | 'ReferralPrompt'
  | 'ChatRoom'
  | 'VenueChat'
  | 'PodDetails'
  | 'PodFeedback'
  | 'ClubDetails'
  | 'PodHistoryDetails'
  | 'Booking'
  | 'VenueHealth'
  | 'PublicProfile'
  | 'HostPage'
  | 'PostDetail'
  | 'Follow'
  | 'VenueDetails'
  | 'VenueReviewLanding'
  | 'VenueFeedback'
  | 'VenueFoodOrder'
  | 'VenueFoodItem'
  | 'CityLaunch'
  | 'Checkout'
  | 'FreeJoinSuccess'
  | 'ProductCheckout'
  | 'ProductDetail'
  | 'GiftCardCheckout'
  | 'GiftCardClaim'
  | 'GiftCardOrder'
  | 'ClubPods'
  | 'ClubPodEditor'
  | 'ClubAutoPodEditor'
  | 'ClubPodEdit'
  | 'ClubPodDetails'
  | 'ClubEdit'
  | 'ClubWhatsapp'
  | 'ClubHosts'
  | 'ClubHostDetail'
  | 'BrandOrderDetail'
  | 'BrandDetails'
  | 'BrandProducts'
  | 'BrandProductDetail'
  | 'BrandProductSettings'
  | 'BrandProductEditor'
  | 'OrderDetail'
  | 'DuncitCoinTransaction'
  | 'GigJobDetail'
  | 'GigJobForm'
>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
