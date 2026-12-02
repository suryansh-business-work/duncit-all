/**
 * The clickstream event names every surface sends (the server's registry,
 * server/src/modules/platform/analytics/clickstream/clickstream.registry.ts,
 * holds what each means, its switch and its priority; a server unit test keeps
 * the two lists in step). The apps never decide on their own whether a name is
 * allowed: the runtime config they fetch says which names are off.
 */
export const CLICKSTREAM_EVENTS = {
  // Visibility
  presented: 'element_presented',
  impression: 'element_impression',
  viewed: 'element_viewed',
  hidden: 'element_hidden',
  // Interaction
  click: 'element_click',
  tap: 'element_tap',
  doubleTap: 'element_double_tap',
  longPress: 'element_long_press',
  swipe: 'element_swipe',
  drag: 'element_drag',
  pinch: 'element_pinch',
  zoom: 'element_zoom',
  hover: 'element_hover',
  selected: 'item_selected',
  deselected: 'item_deselected',
  expanded: 'section_expanded',
  collapsed: 'section_collapsed',
  dismissed: 'modal_dismissed',
  // Scroll
  scrollStarted: 'scroll_started',
  scrollEnded: 'scroll_ended',
  sectionReached: 'section_reached',
  // Navigation
  screenView: 'screen_view',
  screenExited: 'screen_exited',
  backPressed: 'back_pressed',
  tabChanged: 'tab_changed',
  deepLinkOpened: 'deep_link_opened',
  routeChanged: 'route_changed',
  navigationFailed: 'navigation_failed',
  // Form (metadata only: which field, never its value)
  formStarted: 'form_started',
  fieldFocused: 'field_focused',
  fieldBlurred: 'field_blurred',
  validationFailed: 'validation_failed',
  formSubmitted: 'form_submitted',
  formCompleted: 'form_completed',
  formAbandoned: 'form_abandoned',
  // Search
  searchStarted: 'search_started',
  searchPerformed: 'search_performed',
  searchResultsPresented: 'search_results_presented',
  searchResultClicked: 'search_result_clicked',
  searchNoResults: 'search_no_results',
  filterApplied: 'filter_applied',
  filterRemoved: 'filter_removed',
  sortChanged: 'sort_changed',
  // Lifecycle
  appOpen: 'app_open',
  appClosed: 'app_closed',
  appBackground: 'app_background',
  appForeground: 'app_foreground',
  sessionStarted: 'session_started',
  sessionEnded: 'session_ended',
  sessionTimedOut: 'session_timed_out',
  // Frustration
  rageClick: 'rage_click',
  deadClick: 'dead_click',
  repeatedClick: 'repeated_click',
  repeatedNavigation: 'repeated_navigation',
  excessiveBack: 'excessive_back',
  repeatedValidationFailure: 'repeated_validation_failure',
  unresponsiveUi: 'unresponsive_ui',
  // Performance and errors
  screenLoad: 'screen_load',
  componentRender: 'component_render',
  apiLatency: 'api_latency',
  apiSlow: 'api_slow',
  uiFreeze: 'ui_freeze',
  appNotResponding: 'app_not_responding',
  frameDrops: 'frame_drops',
  memoryWarning: 'memory_warning',
  networkFailure: 'network_failure',
  appCrash: 'app_crash',
  renderError: 'render_error',
  // Business
  podPresented: 'pod_presented',
  podViewed: 'pod_viewed',
  podBookingStarted: 'pod_booking_started',
  podBookingAbandoned: 'pod_booking_abandoned',
  paymentStarted: 'payment_started',
  paymentFailed: 'payment_failed',
  refundRequested: 'refund_requested',
  clubViewed: 'club_viewed',
  clubFollowed: 'club_followed',
  hostViewed: 'host_viewed',
  venueViewed: 'venue_viewed',
  walletViewed: 'wallet_viewed',
  coinsViewed: 'coins_viewed',
  shopProductViewed: 'shop_product_viewed',
  rentalViewed: 'rental_viewed',
  adPresented: 'ad_presented',
  adClicked: 'ad_clicked',
  campaignOpened: 'campaign_opened',
  occasionViewed: 'occasion_viewed',
  notificationOpened: 'notification_opened',
  onboardingStep: 'onboarding_step',
  onboardingCompleted: 'onboarding_completed',
  askDuncitAsked: 'ask_duncit_asked',
  crmLeadViewed: 'crm_lead_viewed',
  crmLeadCreated: 'crm_lead_created',
  crmLeadStatusChanged: 'crm_lead_status_changed',
  crmLeadAssigned: 'crm_lead_assigned',
  crmLeadConverted: 'crm_lead_converted',
  crmCallLogged: 'crm_call_logged',
  crmMessageLogged: 'crm_message_logged',
  crmQualityScoreViewed: 'crm_quality_score_viewed',
  crmTaskCompleted: 'crm_task_completed',
  crmFollowupScheduled: 'crm_followup_scheduled',
} as const;

export type ClickstreamEventName = (typeof CLICKSTREAM_EVENTS)[keyof typeof CLICKSTREAM_EVENTS];

/** What production collected before the runtime switches existed — sent while no config has arrived yet. */
export const LEGACY_EVENTS: ReadonlySet<string> = new Set([
  'app_open', 'app_background', 'app_foreground', 'screen_view', 'element_click', 'element_impression', 'search_performed',
]);

/** The version of the event fields this SDK sends (the server stores it with each event). */
export const CLICKSTREAM_SCHEMA_VERSION = 1;
