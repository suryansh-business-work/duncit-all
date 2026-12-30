import {
  AI_MONITORING_BUNDLE,
  CONTENT_REPORT_BUNDLE,
  CHANGE_REQUEST_BUNDLE,
  EARNINGS_BUNDLE,
  OTP_TIMER_BUNDLE,
  POD_TIMELINE_BUNDLE,
  createTranslator,
  DIRECTORY_BUNDLE,
  flattenCatalogue,
  GRIEVANCE_BUNDLE,
  BOOKING_TERMS_BUNDLE,
  HEALTH_APPEAL_BUNDLE,
  DISCOVER_NEARBY_BUNDLE,
  AI_LIMITS_BUNDLE,
  ASK_DUNCIT_BUNDLE,
  MAIL_PREFERENCE_BUNDLE,
  MWEB_BUNDLE,
  POD_DETAILS_BUNDLE,
  POD_FORM_BUNDLE,
  POD_PRODUCT_BUNDLE,
  POLICY_ACCEPTANCE_BUNDLE,
  PRIVACY_BUNDLE,
  UI_BUNDLE,
  VERIFICATION_BUNDLE,
  WHATSAPP_BUNDLE,
  WITHDRAW_BUNDLE,
  AVAILABILITY_BUNDLE,
  PUBLIC_PAGE_BUNDLE,
  VENUE_SETTINGS_BUNDLE,
  VENUE_FOOD_OWNER_BUNDLE,
  SHELL_FOOD_TAX_SLICE,
  NATIVE_STUDIO_SETUP_SLICE,
  POD_REQUESTS_BUNDLE,
  CLUB_ADMIN_BUNDLE,
  CLUB_FORM_BUNDLE,
  FULFILMENT_BUNDLE,
  VENUE_RENTALS_BUNDLE,
  GIG_JOBS_BUNDLE,
  STUDIO_MENU_BUNDLE,
  NATIVE_BRAND_STUDIO_SLICE,
  STUDIO_APP_BUNDLE,
  VENUE_PLANS_BUNDLE,
  VENUE_FEEDBACK_BUNDLE,
  VENUE_SMART_BUNDLE,
  VENUE_SMART_CAMERAS_BUNDLE,
  VENUE_SMART_FLOOR_BUNDLE,
  VENUE_SMART_ORDERS_BUNDLE,
  VENUE_SMART_POS_BUNDLE,
  VENUE_REPUTATION_BUNDLE,
  VENUE_LIVE_DESK_SLICE,
  type NestedCatalogue,
  type Translator,
} from '@duncit/i18n';

/**
 * The native app's LOCAL FALLBACK bundle (CLAUDE.md rule 38).
 *
 * It is the SAME `mweb.*` catalogue mWeb renders — held once in @duncit/i18n so
 * the two surfaces cannot drift apart (rule 27) — and compiled into this build,
 * so it still renders while the API is loading, when the device is offline, and
 * for any key an admin has not translated yet.
 *
 * Add a key to the shared bundle AND to Admin > Localization > Translations
 * BEFORE using it.
 */
// Same grievance and pod-product namespaces mWeb ships — one copy, two surfaces
// (rule 27). `podProduct.*` is also what the MUI picker resolves in the admin
// and Club Admin portals, so all four surfaces read the same sentences,
// `whatsappPreference.categories.*` is what the admin console names a scenario
// row with, and `policyAcceptance.*` is the signup gate both apps must word
// identically.
// `aiMonitoring.*` is the notice shown beside every upload control. It is its
// own namespace rather than an mweb.* key because the portals render the same
// sentences through @duncit/ai-monitoring/mui — three copies of them is exactly
// the drift rule 27 exists to stop.
export const NATIVE_FALLBACK: NestedCatalogue = {
  ...MWEB_BUNDLE,
  ...AI_MONITORING_BUNDLE,
  ...CHANGE_REQUEST_BUNDLE,
  ...CONTENT_REPORT_BUNDLE,
  ...EARNINGS_BUNDLE,
  ...OTP_TIMER_BUNDLE,
  ...POD_TIMELINE_BUNDLE,
  ...GRIEVANCE_BUNDLE,
  ...BOOKING_TERMS_BUNDLE,
  ...HEALTH_APPEAL_BUNDLE,
  ...DISCOVER_NEARBY_BUNDLE,
  // aiLimits.*: the AI usage screen and the "limit reached" dialog, as mWeb shows them.
  ...AI_LIMITS_BUNDLE,
  ...ASK_DUNCIT_BUNDLE,
  ...MAIL_PREFERENCE_BUNDLE,
  // The Club Admin's pod detail screen renders the SAME sections
  // `@duncit/pod-details` draws on mWeb and in the Partners console, so the
  // three surfaces read one set of sentences rather than three (rules 27 + 40).
  ...POD_DETAILS_BUNDLE,
  ...POD_PRODUCT_BUNDLE,
  ...POLICY_ACCEPTANCE_BUNDLE,
  ...PRIVACY_BUNDLE,
  // The scroll-rail arrow buttons' words — the same `ui.*` namespace
  // @duncit/ui's ScrollRail resolves on mWeb and every portal (rule 27/40).
  ...UI_BUNDLE,
  ...VERIFICATION_BUNDLE,
  ...WHATSAPP_BUNDLE,
  ...WITHDRAW_BUNDLE,
  // The venue availability screen and the venue settings screen are the
  // Tamagui twins of the calendar + form the packages render on mWeb (rule 27).
  ...AVAILABILITY_BUNDLE,
  // The publish card in Venue Studio and Host Studio.
  ...PUBLIC_PAGE_BUNDLE,
  ...VENUE_SETTINGS_BUNDLE,
  // The venue's food desk — Tamagui twins of the screens @duncit/venue-food draws on the web.
  ...VENUE_FOOD_OWNER_BUNDLE,
  // shell.foodTax.*: the GST words and rules the food menu editor shares with the consoles.
  ...SHELL_FOOD_TAX_SLICE,
  // The Venue / Host Options pages drawn in the app (Banner Kit, Banners, venue
  // setup, Price Rules) — the Partner app's own keys. Its `shell` keeps foodTax.
  ...NATIVE_STUDIO_SETUP_SLICE,
  // podRequests.*: venue <-> host Pod Requests (search, lists, detail, limits).
  ...POD_REQUESTS_BUNDLE,
  ...CLUB_ADMIN_BUNDLE,
  // The club edit screen labels its fields with the shared club form's words
  // — the same ones the MUI form renders on mWeb (rule 27).
  ...CLUB_FORM_BUNDLE,
  ...FULFILMENT_BUNDLE,
  // venueRentals.*: renting items at checkout and in the Pod Shop, the guest's rented items and the venue desk.
  ...VENUE_RENTALS_BUNDLE,
  // gigJobs.*: the Gig Jobs board, post form and freelancer profile.
  ...GIG_JOBS_BUNDLE,
  // studioMenu.*: the Studio's groups, ⓘ text and search — the same keys mWeb and the Partner app render.
  ...STUDIO_MENU_BUNDLE,
  // podForm.*: the Club Admin New Auto Pod screen checks the template with the
  // same rules and words @duncit/pod-form shows on mWeb and the Partners console.
  ...POD_FORM_BUNDLE,
  // Venue Smart (POS, kitchen orders, tables, devices, cameras, reports): the
  // same screens and keys Venue Studio shows (src/venueSmart).
  ...VENUE_SMART_BUNDLE,
  ...VENUE_SMART_POS_BUNDLE,
  ...VENUE_SMART_ORDERS_BUNDLE,
  ...VENUE_SMART_FLOOR_BUNDLE,
  ...VENUE_SMART_CAMERAS_BUNDLE,
  // venueReputation.*: Reviews & ratings, the same keys the Partners console and mWeb pages read.
  ...VENUE_REPUTATION_BUNDLE,
  // venueSmartWebFloor.liveDesk.*: Live Desk, in the Partner console's own words.
  ...VENUE_LIVE_DESK_SLICE,
  // venuePlans.*: what each venue plan is called and gives, as the web pages say it.
  ...VENUE_PLANS_BUNDLE,
  // venueFeedback.*: a guest's review landing, Duncit feedback form, Duncit
  // rating and feedback history — the same keys mWeb renders.
  ...VENUE_FEEDBACK_BUNDLE,
};

/**
 * Flat, runtime-ready form of the bundle above. The Brand Studio's `partners.*`
 * and `shell.common` keys (the Partner app's own words) merge in flat, so they
 * never replace another slice's branch of the same namespace.
 */
export const NATIVE_FALLBACK_FLAT = {
  ...flattenCatalogue(NATIVE_FALLBACK),
  ...flattenCatalogue(NATIVE_BRAND_STUDIO_SLICE),
  // A club's WhatsApp screen speaks the Clubs console's own words — the same
  // `directory.clubs.whatsapp.*` keys the MUI panel and the Partners app read.
  ...Object.fromEntries(
    Object.entries(flattenCatalogue(DIRECTORY_BUNDLE)).filter(
      ([key]) =>
        key.startsWith('directory.clubs.whatsapp.') || key === 'directory.clubs.tabWhatsapp',
    ),
  ),
  // The period picker Venue Smart's reports share with the studio dashboards
  // (components/dashboard-period) speaks the studio apps' own words.
  ...Object.fromEntries(
    Object.entries(flattenCatalogue(STUDIO_APP_BUNDLE)).filter(([key]) =>
      key.startsWith('studioApp.dashboard.period.'),
    ),
  ),
};

/** The `t` a component receives from `useTranslation`. */
export type Translate = Translator['t'];

/**
 * A provider-free translator over the bundled copy.
 *
 * Zod schemas are built outside React, so a schema factory takes `t` from the
 * form that renders it and follows the reader's language. This is what the
 * module-level schema exports fall back to — they are parsed with no React tree
 * around them, and must still produce real English messages rather than keys.
 */
export const fallbackT: Translate = createTranslator({
  locale: 'en-IN',
  fallback: NATIVE_FALLBACK_FLAT,
}).t;
