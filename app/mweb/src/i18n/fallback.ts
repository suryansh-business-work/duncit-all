import {
  CONTENT_REPORT_BUNDLE,
  EARNINGS_BUNDLE,
  CHANGE_REQUEST_BUNDLE,
  OTP_TIMER_BUNDLE,
  POD_TIMELINE_BUNDLE,
  createTranslator,
  flattenCatalogue,
  GRIEVANCE_BUNDLE,
  BOOKING_TERMS_BUNDLE,
  HEALTH_APPEAL_BUNDLE,
  DISCOVER_NEARBY_BUNDLE,
  AI_LIMITS_BUNDLE,
  ASK_DUNCIT_BUNDLE,
  MAIL_PREFERENCE_BUNDLE,
  MWEB_BUNDLE,
  POD_PRODUCT_BUNDLE,
  POLICY_ACCEPTANCE_BUNDLE,
  PRIVACY_BUNDLE,
  SESSION_BUNDLE,
  UI_BUNDLE,
  WHATSAPP_BUNDLE,
  WITHDRAW_BUNDLE,
  AVAILABILITY_BUNDLE,
  PUBLIC_PAGE_BUNDLE,
  VENUE_SETTINGS_BUNDLE,
  VENUE_FOOD_OWNER_BUNDLE,
  SHELL_FOOD_TAX_SLICE,
  POD_REQUESTS_BUNDLE,
  CLUB_ADMIN_BUNDLE,
  DIRECTORY_BUNDLE,
  FULFILMENT_BUNDLE,
  GIG_JOBS_BUNDLE,
  STUDIO_MENU_BUNDLE,
  type NestedCatalogue,
  type Translator,
} from '@duncit/app-settings';
import { NATIVE_BRAND_STUDIO_SLICE, NATIVE_STUDIO_SETUP_SLICE, VENUE_FEEDBACK_BUNDLE, VENUE_PRICING_BUNDLE, VENUE_RENTALS_BUNDLE } from '@duncit/i18n';

/**
 * mWeb's LOCAL FALLBACK bundle (CLAUDE.md rule 38).
 *
 * The copy itself lives in @duncit/i18n because mWeb and the native app must
 * render identical text (rule 27) — it is compiled into this build, so it is
 * still what renders while the API is loading, offline, and for any key an
 * admin has not translated yet.
 *
 * Add a key to the shared bundle AND to Admin > Localization > Translations
 * BEFORE using it.
 */
// The grievance form renders here, in native AND on the website, so its copy
// is its own namespace rather than a second copy inside mweb.*. The pod product
// picker is the same story across mWeb, native and the two portals, the
// WhatsApp categories across mWeb, native and the admin console, and the signup
// policy gate across mWeb, native and the Legal portal's log page. The
// namespaces are disjoint (`mweb`, `grievance`, `podProduct`,
// `whatsappPreference`, `policyAcceptance`, `session`), so a shallow merge is
// the whole of it — no key can shadow another. `session.*` is
// @duncit/user-context's: the portal-mode gate and the "user data not loaded"
// dialog render here too.
export const MWEB_FALLBACK: NestedCatalogue = {
  ...MWEB_BUNDLE,
  ...CHANGE_REQUEST_BUNDLE,
  ...CONTENT_REPORT_BUNDLE,
  ...EARNINGS_BUNDLE,
  ...OTP_TIMER_BUNDLE,
  ...POD_TIMELINE_BUNDLE,
  ...GRIEVANCE_BUNDLE,
  ...BOOKING_TERMS_BUNDLE,
  ...HEALTH_APPEAL_BUNDLE,
  ...DISCOVER_NEARBY_BUNDLE,
  // aiLimits.*: the AI usage page and the "limit reached" dialog, as the app shows them.
  ...AI_LIMITS_BUNDLE,
  ...ASK_DUNCIT_BUNDLE,
  ...MAIL_PREFERENCE_BUNDLE,
  ...POD_PRODUCT_BUNDLE,
  ...POLICY_ACCEPTANCE_BUNDLE,
  ...PRIVACY_BUNDLE,
  ...SESSION_BUNDLE,
  // @duncit/ui's own words — the one spinner's label among them. mWeb mounts
  // those components too, so without this every wait announced itself to a
  // screen reader as the raw key `ui.loader.loading` (rule 38).
  ...UI_BUNDLE,
  ...WHATSAPP_BUNDLE,
  ...WITHDRAW_BUNDLE,
  // The venue availability calendar and the venue settings form render here
  // through the same packages the Partners console mounts (rule 27).
  ...AVAILABILITY_BUNDLE,
  // venuePricing.*: the Venue Pricing Module and Workshop & Event Requests, as the Partners console shows them.
  ...VENUE_PRICING_BUNDLE,
  // The public venue / host pages, the publish card and the pod on the sign-in screens.
  ...PUBLIC_PAGE_BUNDLE,
  ...VENUE_SETTINGS_BUNDLE,
  // The venue's food desk (@duncit/venue-food) — the same one the Partners console mounts.
  ...VENUE_FOOD_OWNER_BUNDLE,
  // shell.foodTax.*: the GST words and rules the food menu editor shares with the consoles.
  ...SHELL_FOOD_TAX_SLICE,
  // venueRentals.*: Pod Rent, the rental checkout lines and My Rented Items (@duncit/venue-rentals).
  ...VENUE_RENTALS_BUNDLE,
  // podRequests.*: venue <-> host Pod Requests (search, lists, detail, limits).
  ...POD_REQUESTS_BUNDLE,
  // gigJobs.*: the Gig Jobs board, post form and freelancer profile (@duncit/gig-jobs).
  ...GIG_JOBS_BUNDLE,
  ...CLUB_ADMIN_BUNDLE,
  ...FULFILMENT_BUNDLE,
  // studioMenu.*: the Studio's groups, ⓘ text and search — the same keys native and the Partner app render.
  ...STUDIO_MENU_BUNDLE,
  // venueFeedback.*: Reviews & ratings, the guest's side (review QR page, feedback form, Duncit rating, history).
  ...VENUE_FEEDBACK_BUNDLE,
};

/**
 * Flat, runtime-ready form of the bundle above, with the Partner app words of
 * the Venue, Host and Brand Studio pages mWeb draws itself (the same slices the
 * native app reads). They share the `partners` and `shell` namespaces, so they
 * are merged key by key rather than spread into the nested bundle.
 */
export const MWEB_FALLBACK_FLAT = {
  ...flattenCatalogue(MWEB_FALLBACK),
  ...flattenCatalogue(NATIVE_STUDIO_SETUP_SLICE),
  ...flattenCatalogue(NATIVE_BRAND_STUDIO_SLICE),
  // A club's WhatsApp page (@duncit/whatsapp-groups) speaks the Clubs console's own words,
  // the same slice the Partners console layers in (rule 27).
  ...Object.fromEntries(
    Object.entries(flattenCatalogue(DIRECTORY_BUNDLE)).filter(
      ([key]) => key.startsWith('directory.clubs.whatsapp.') || key === 'directory.clubs.tabWhatsapp',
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
  fallback: MWEB_FALLBACK_FLAT,
}).t;
