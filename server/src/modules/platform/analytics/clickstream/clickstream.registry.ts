/**
 * The standard event registry: every clickstream event name, what kind of
 * event it is, which switch governs it, how much it matters when there is not
 * room for everything, and which retention class keeps it.
 *
 * The apps hold the names (`@duncit/user-core` analytics/clickstream/events.ts);
 * the server holds what they mean, and sends each app only the names its
 * switches turn off, so the meaning lives in one place. A name not listed here
 * is still stored (a new event is a client change only) and counts as a
 * BUSINESS event of normal priority.
 *
 * Semantics that must never blur (spec §3):
 *   presented  — rendered on the screen's tree, with its data, whether seen or not
 *   impression — at least half of it entered the viewport, for any time
 *   viewed     — at least half of it stayed in the viewport for a second or more
 *   clicked    — the member pressed it
 *   converted  — a server record says the outcome happened (a booking, a payment);
 *                never a client event
 * Visibility Started is `element_impression`; Visibility Ended is `element_hidden`,
 * which carries the exposure duration.
 */

export const EVENT_CATEGORIES = [
  'VISIBILITY', 'INTERACTION', 'SCROLL', 'NAVIGATION', 'FORM', 'SEARCH', 'LIFECYCLE', 'FRUSTRATION', 'PERFORMANCE', 'BUSINESS',
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** Essential survives every limit; verbose is the first to give way when a queue or a quota is full. */
export const EVENT_PRIORITIES = ['ESSENTIAL', 'NORMAL', 'VERBOSE'] as const;
export type EventPriority = (typeof EVENT_PRIORITIES)[number];

/**
 * How long an event is kept is decided by its class. BASIC is what the
 * Analytics console has always shown (kept 395 days, user decision 2026-12-02);
 * everything this module added follows its own, shorter policy.
 */
export const DATA_CLASSES = ['BASIC', 'RAW', 'PERFORMANCE', 'ERROR'] as const;
export type DataClass = (typeof DATA_CLASSES)[number];

export interface RegisteredEvent {
  name: string;
  category: EventCategory;
  feature: string;
  priority: EventPriority;
  dataClass: DataClass;
  description: string;
}

type Entry = [name: string, feature: string, priority: EventPriority, description: string];

const group = (category: EventCategory, dataClass: DataClass, entries: readonly Entry[]): RegisteredEvent[] =>
  entries.map(([name, feature, priority, description]) => ({ name, category, feature, priority, dataClass, description }));

const LEGACY_NAMES = new Set(['app_open', 'app_background', 'app_foreground', 'screen_view', 'element_click', 'element_impression', 'search_performed']);

export const EVENT_REGISTRY: readonly RegisteredEvent[] = [
  ...group('VISIBILITY', 'RAW', [
    ['element_presented', 'presented', 'VERBOSE', 'Rendered on the screen with its data, seen or not'],
    ['element_impression', 'impression', 'NORMAL', 'Half or more of it entered the viewport (Visibility Started)'],
    ['element_viewed', 'viewed', 'NORMAL', 'Half or more of it stayed in view for at least a second'],
    ['element_hidden', 'visibility', 'VERBOSE', 'It left the viewport; carries the exposure duration (Visibility Ended)'],
  ]),
  ...group('INTERACTION', 'RAW', [
    ['element_click', 'click_touch', 'ESSENTIAL', 'A control was pressed: a button, a link, a tab'],
    ['element_tap', 'click_touch', 'NORMAL', 'A touch anywhere on the screen, with normalized coordinates'],
    ['element_double_tap', 'gesture', 'VERBOSE', 'Two taps in quick succession'],
    ['element_long_press', 'gesture', 'VERBOSE', 'A press held for half a second or more'],
    ['element_swipe', 'gesture', 'VERBOSE', 'A quick drag in one direction'],
    ['element_drag', 'gesture', 'VERBOSE', 'A slow drag'],
    ['element_pinch', 'gesture', 'VERBOSE', 'Two fingers moving apart or together'],
    ['element_zoom', 'gesture', 'VERBOSE', 'A zoom level changed'],
    ['element_hover', 'gesture', 'VERBOSE', 'A pointer rested on a control (pointer devices only)'],
    ['item_selected', 'click_touch', 'NORMAL', 'An option, chip or list item was selected'],
    ['item_deselected', 'click_touch', 'NORMAL', 'An option, chip or list item was cleared'],
    ['section_expanded', 'click_touch', 'NORMAL', 'An accordion or section opened'],
    ['section_collapsed', 'click_touch', 'NORMAL', 'An accordion or section closed'],
    ['modal_dismissed', 'click_touch', 'NORMAL', 'A dialog, sheet or banner was closed'],
  ]),
  ...group('SCROLL', 'RAW', [
    ['scroll_started', 'scroll', 'VERBOSE', 'A scroll began in a container'],
    ['scroll_ended', 'scroll', 'NORMAL', 'A scroll settled; carries direction, depth, velocity and maximum depth'],
    ['section_reached', 'scroll', 'NORMAL', 'A marked section came into view for the first time'],
  ]),
  ...group('NAVIGATION', 'RAW', [
    ['screen_view', 'navigation', 'ESSENTIAL', 'A screen opened (Screen Entered); carries the screen before it and the time spent there'],
    ['screen_exited', 'navigation', 'NORMAL', 'A screen closed; carries its foreground time'],
    ['back_pressed', 'navigation', 'NORMAL', 'The back button or gesture was used'],
    ['tab_changed', 'navigation', 'NORMAL', 'A tab bar or in-page tab changed'],
    ['deep_link_opened', 'navigation', 'ESSENTIAL', 'The app opened from a link'],
    ['route_changed', 'navigation', 'VERBOSE', 'The same screen with different parameters'],
    ['navigation_failed', 'navigation', 'ESSENTIAL', 'A link or route could not be opened'],
  ]),
  ...group('FORM', 'RAW', [
    ['form_started', 'form_metadata', 'NORMAL', 'The first field of a form got focus'],
    ['field_focused', 'form_metadata', 'VERBOSE', 'A field got focus; never its value'],
    ['field_blurred', 'form_metadata', 'VERBOSE', 'A field lost focus; carries whether it was filled, never the value'],
    ['validation_failed', 'form_metadata', 'NORMAL', 'A field or form failed validation; carries the rule, never the value'],
    ['form_submitted', 'form_metadata', 'NORMAL', 'A form was submitted'],
    ['form_completed', 'form_metadata', 'NORMAL', 'The server accepted the form'],
    ['form_abandoned', 'form_metadata', 'NORMAL', 'A started form was left without submitting'],
  ]),
  ...group('SEARCH', 'RAW', [
    ['search_started', 'search', 'NORMAL', 'The search box got focus'],
    ['search_performed', 'search', 'ESSENTIAL', 'A search was run (Search Submitted); carries the redacted query and result count'],
    ['search_results_presented', 'search', 'NORMAL', 'Search results were shown'],
    ['search_result_clicked', 'search', 'NORMAL', 'A search result was opened; carries its position'],
    ['search_no_results', 'search', 'NORMAL', 'A search found nothing'],
    ['filter_applied', 'search', 'NORMAL', 'A filter was applied'],
    ['filter_removed', 'search', 'NORMAL', 'A filter was removed'],
    ['sort_changed', 'search', 'NORMAL', 'The sort order changed'],
  ]),
  ...group('LIFECYCLE', 'RAW', [
    ['app_open', 'essential', 'ESSENTIAL', 'The app launched (native cold start, or an mWeb tab loading)'],
    ['app_closed', 'essential', 'NORMAL', 'The app or tab closed, where the platform tells'],
    ['app_background', 'essential', 'ESSENTIAL', 'The app left the front; carries the time on the screen on top'],
    ['app_foreground', 'essential', 'ESSENTIAL', 'The app came back to the front'],
    ['session_started', 'essential', 'ESSENTIAL', 'A new session began'],
    ['session_ended', 'essential', 'NORMAL', 'A session ended on the device'],
    ['session_timed_out', 'essential', 'NORMAL', 'A session ended after 30 minutes without activity'],
  ]),
  ...group('FRUSTRATION', 'RAW', [
    ['rage_click', 'rage_click', 'NORMAL', 'Three or more presses on one spot within a second'],
    ['dead_click', 'dead_click', 'NORMAL', 'A press that changed nothing within a second'],
    ['repeated_click', 'rage_click', 'VERBOSE', 'The same control pressed again and again within a few seconds'],
    ['repeated_navigation', 'navigation', 'NORMAL', 'The member went back and forth between the same screens'],
    ['excessive_back', 'navigation', 'NORMAL', 'Many back presses in a short time'],
    ['repeated_validation_failure', 'form_metadata', 'NORMAL', 'The same field failed validation several times'],
    ['unresponsive_ui', 'performance', 'NORMAL', 'The screen did not respond to input for a while'],
  ]),
  ...group('PERFORMANCE', 'PERFORMANCE', [
    ['screen_load', 'performance', 'NORMAL', 'Time from navigation to the screen being usable'],
    ['component_render', 'performance', 'VERBOSE', 'Time a tracked component took to render'],
    ['api_latency', 'performance', 'VERBOSE', 'A sampled API call duration; operation name only'],
    ['api_slow', 'performance', 'NORMAL', 'An API call slower than the threshold'],
    ['ui_freeze', 'performance', 'NORMAL', 'The JavaScript thread was blocked'],
    ['app_not_responding', 'performance', 'ESSENTIAL', 'The app stopped responding'],
    ['frame_drops', 'performance', 'VERBOSE', 'Dropped frames while scrolling or animating'],
    ['memory_warning', 'performance', 'NORMAL', 'The operating system warned of low memory'],
  ]),
  ...group('PERFORMANCE', 'ERROR', [
    ['network_failure', 'error_tracking', 'NORMAL', 'A request failed for lack of network'],
    ['app_crash', 'error_tracking', 'ESSENTIAL', 'The app crashed'],
    ['render_error', 'error_tracking', 'ESSENTIAL', 'A screen failed to render (caught by its error boundary)'],
  ]),
  ...group('BUSINESS', 'RAW', [
    ['pod_presented', 'business', 'NORMAL', 'A pod card was shown'],
    ['pod_viewed', 'business', 'ESSENTIAL', 'A pod details screen opened'],
    ['pod_booking_started', 'business', 'ESSENTIAL', 'Book was pressed on a pod'],
    ['pod_booking_abandoned', 'business', 'ESSENTIAL', 'A started booking was left'],
    ['payment_started', 'business', 'ESSENTIAL', 'The payment sheet opened'],
    ['payment_failed', 'business', 'ESSENTIAL', 'The payment sheet reported a failure (verified on the server)'],
    ['refund_requested', 'business', 'ESSENTIAL', 'A refund or backout was asked for'],
    ['club_viewed', 'business', 'NORMAL', 'A club page opened'],
    ['club_followed', 'business', 'NORMAL', 'Follow was pressed on a club'],
    ['host_viewed', 'business', 'NORMAL', 'A host page opened'],
    ['venue_viewed', 'business', 'NORMAL', 'A venue page opened'],
    ['wallet_viewed', 'business', 'NORMAL', 'The wallet opened'],
    ['coins_viewed', 'business', 'NORMAL', 'Duncit Coins opened'],
    ['shop_product_viewed', 'business', 'NORMAL', 'A Pod Shop product opened'],
    ['rental_viewed', 'business', 'NORMAL', 'A Pod Rental opened'],
    ['ad_presented', 'business', 'NORMAL', 'An advertisement was shown'],
    ['ad_clicked', 'business', 'NORMAL', 'An advertisement was pressed'],
    ['campaign_opened', 'campaign_attribution', 'NORMAL', 'The app opened from a campaign link'],
    ['occasion_viewed', 'business', 'NORMAL', 'An occasion page opened'],
    ['notification_opened', 'business', 'NORMAL', 'A notification was opened'],
    ['onboarding_step', 'business', 'NORMAL', 'An onboarding step was completed'],
    ['onboarding_completed', 'business', 'ESSENTIAL', 'Onboarding finished'],
    ['ask_duncit_asked', 'business', 'NORMAL', 'A question was asked to Ask Duncit; never its text'],
    ['crm_lead_viewed', 'business', 'NORMAL', 'A CRM lead opened'],
    ['crm_lead_created', 'business', 'ESSENTIAL', 'A CRM lead was created'],
    ['crm_lead_status_changed', 'business', 'NORMAL', 'A CRM lead changed status'],
    ['crm_lead_assigned', 'business', 'NORMAL', 'A CRM lead was assigned'],
    ['crm_lead_converted', 'business', 'ESSENTIAL', 'A CRM lead was marked converted'],
    ['crm_call_logged', 'business', 'NORMAL', 'A call was logged on a lead'],
    ['crm_message_logged', 'business', 'NORMAL', 'A message was logged on a lead; never its text'],
    ['crm_quality_score_viewed', 'business', 'NORMAL', 'A lead quality score was opened'],
    ['crm_task_completed', 'business', 'NORMAL', 'A CRM task or reminder was completed'],
    ['crm_followup_scheduled', 'business', 'NORMAL', 'A follow-up was scheduled'],
  ]),
];

export const REGISTRY_BY_NAME: ReadonlyMap<string, RegisteredEvent> = new Map(EVENT_REGISTRY.map((entry) => [entry.name, entry]));

const UNREGISTERED: Omit<RegisteredEvent, 'name'> = {
  category: 'BUSINESS',
  feature: 'business',
  priority: 'NORMAL',
  dataClass: 'RAW',
  description: 'An event the registry does not list yet',
};

/** What an event name means — the registry's entry, or a normal business event for a name it does not list. */
export function registeredEvent(name: string): RegisteredEvent {
  return REGISTRY_BY_NAME.get(name) ?? { name, ...UNREGISTERED };
}

/** The class that decides how long the event is kept: the legacy names stay BASIC (395 days). */
export function dataClassOf(name: string): DataClass {
  return LEGACY_NAMES.has(name) ? 'BASIC' : registeredEvent(name).dataClass;
}

export const isLegacyEvent = (name: string): boolean => LEGACY_NAMES.has(name);
