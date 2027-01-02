import { Schema, model, type Document } from "mongoose";
import {
  DEFAULT_THEME_TOKEN_SOURCE,
  THEME_TOKEN_KEYS,
  THEME_TOKEN_SOURCES,
  type ThemeTokens,
} from "./theme-tokens";
import {
  COLOR_MODE_DEFAULTS,
  COLOR_THEME_IDS,
  DEFAULT_COLOR_MODE,
  DEFAULT_COLOR_THEME,
} from "./color-themes";
import {
  launchPageMediaSchema,
  type ILaunchPageMedia,
} from "@modules/platform/location/location.model";

export interface IAppSettings extends Document {
  singleton_key: string;
  jwt_expires_in: string | null;
  jwt_no_expiry: boolean;
  date_format: string;
  time_format: string;
  /** IANA timezone used to format/display dates & times across all apps. */
  time_zone: string;
  /** Where every app reads "now" from: SERVER | BROWSER | CUSTOM. */
  time_source: string;
  /** CUSTOM anchor: the instant the apps' clock should read. */
  custom_time: Date | null;
  /** Server's real time when the anchor was saved — the apps tick forward from
   * here, so a custom clock advances instead of freezing. */
  custom_time_set_at: Date | null;
  /** Minimum age (whole years) required to sign up and to save a date of birth,
   * configurable from Admin > Settings. */
  min_signup_age: number;
  /** Days a Create-Pod draft is retained (from its last save) before the
   * background cleanup permanently deletes it. Admin > Pods > Pod Settings. */
  draft_retention_days: number;
  /** Max Backout attempts a user gets per pod (Admin > Pods > Pod Settings).
   * Each successful "Backout in process" counts one attempt. */
  max_backout_attempts: number;
  /** Times a member may cancel their spot on the same FREE pod (Admin > Pods >
   * Pod Settings). Counted on the booking (`spot_cancel_count`); once used up
   * the spot stays booked. */
  max_free_spot_cancellations: number;
  /** Account Health points deducted from a venue when its owner cancels a pod
   * booked there (Admin > Pods > Pod Settings). 0 disables the penalty. */
  venue_cancel_health_penalty: number;
  /** Whether a host must verify an attendee's name + phone over OTP before
   * marking them present by hand (Admin > Pods > Pod Settings). Switched off,
   * the host vouches for the identity themselves and the mark is recorded as
   * unverified. The door scan is proof on its own and is unaffected either way. */
  attendance_otp_required: boolean;
  /** How many hours after a pod ENDS its host has to complete it (Admin > Pods
   * > Pod Settings). Past that the host can no longer mark attendance and the
   * pod settles with NO host earnings — the venue, the club admin and the
   * product sellers are still paid from the same collection. */
  pod_complete_timeout_hours: number;
  /** How many hours after a pod ENDS the host is emailed and WhatsApped a
   * reminder to complete it (Admin > Pods > Pod Settings). Meant to sit BELOW
   * `pod_complete_timeout_hours` — a nudge that lands after the deadline is a
   * notification about money the host has already lost. */
  pod_complete_reminder_hours: number;
  /** How many hours BEFORE a pod starts its attendees are reminded over email
   * and WhatsApp (Admin > Pods > Pod Settings). The sweep looks for pods
   * crossing this mark, so raising it moves every future reminder earlier. */
  pod_reminder_lead_hours: number;
  /** How many hours before the requested slot a venue still sitting on an
   * unanswered pod slot request is chased (Admin > Pods > Pod Settings). Wider
   * than the pod reminder on purpose: the venue's answer is what decides
   * whether the pod happens at all. */
  venue_slot_reminder_lead_hours: number;
  /** How many hours after a pod ENDS everyone who was there — guests, host,
   * venue and club admins — is asked how it went (Admin > Pods > Pod
   * Settings). 0 asks the moment it ends. */
  pod_feedback_delay_hours: number;
  /** Hours before a pod starts when its attendees get the short same-day
   * reminder — where and what time (Admin > Pods > Pod Settings). 0 is off. */
  pod_sameday_reminder_hours: number;
  /** Minutes after a pod checkout was started and left unpaid when the member
   * is nudged once to finish it (Admin > Pods > Pod Settings). 0 is off. */
  checkout_nudge_minutes: number;
  /** Whether a cancellation HOLDS its refunds until the pod's own start time
   * instead of paying them out immediately (Admin > Pods > Pod Settings).
   *
   * A cancellation is revocable right up to the pod's start and no further, so
   * that instant is also the last moment a refund could still turn out to have
   * been unnecessary. Held money is not paid out and not lost: revoking before
   * the start cancels the refund outright, and the release sweep pays it the
   * moment the start passes. The trade is the attendee's: a pod cancelled three
   * weeks early leaves them waiting three weeks for their money, which is why
   * this is off by default. */
  pod_cancel_refund_hold: boolean;
  /** Whether the auto-cancel sweep cancels upcoming pods whose live settlement
   * would leave the host side negative — the pool after GST, platform fee and
   * the club-admin cut cannot cover the venue's booked slot price (Admin >
   * Pods > Pod Settings). Refunds follow each venue's cancellation policy. */
  pod_auto_cancel_enabled: boolean;
  /** How many hours before a pod's start the auto-cancel finance check runs
   * (Admin > Pods > Pod Settings). Pods starting inside this window are the
   * ones the sweep evaluates. */
  pod_auto_cancel_lead_hours: number;
  /** How many hours before a pod's start it is watched for cancellation risk
   * (Admin > Pods > Pod Settings). A pod inside this window whose live
   * settlement is negative is flagged red in Admin, and its host and club
   * admins are alerted. Wider than the lead window on purpose: the lead window
   * is when the sweep CANCELS, this is when people still have time to fix it. */
  pod_cancel_risk_window_hours: number;
  /** How often, in hours, the host and club admins of an at-risk pod are
   * re-alerted over email and WhatsApp while the risk stands. */
  pod_cancel_risk_alert_hours: number;
  /** How many days ahead a venue is shown its free slots when accepting an
   * Auto Pod (Admin > Pods > Pod Settings > Auto Pods). Kept short on purpose:
   * the host and the club admin still need time to enrol before the date. */
  auto_pod_slot_window_days: number;
  /** How many days ahead Home's "Happening nearby" looks (Admin > Pods > Pod Settings):
   * only upcoming pods starting within this many days are shown there. */
  happening_nearby_days: number;
  /** How many hours after a pod ENDS its chat is permanently deleted
   * (Admin > Pods > Pod Settings). */
  pod_chat_retention_hours: number;
  /** Club chat messages older than this many days are permanently deleted
   * (Clubs > Club Settings). A club never ends, so its chat ages out instead. */
  club_chat_retention_days: number;
  /** How many hours a physical Auto Pod stays on venues' lists — and stays
   * open at all — before it expires if no venue has accepted it. */
  auto_pod_venue_expiry_hours: number;
  /** How many hours after an Auto Pod is rolled out its venue, host and club
   * admin have to ALL enrol. When it runs out with anyone still missing the
   * offer is released — whoever had enrolled — and its slot and host freed. */
  auto_pod_assignment_expiry_hours: number;
  /** Account Health points a venue or host loses by withdrawing from an Auto
   * Pod they had enrolled in (0 disables the penalty). */
  auto_pod_cancel_health_penalty: number;
  /** Account Health points a VENUE loses when its owner files a Request Change
   * asking Duncit to move a pod to a different venue (Admin > Pods > Pod
   * Settings > Request Change Setting). 0 disables the deduction. */
  venue_change_request_health_penalty: number;
  /** Account Health points a HOST loses when they file a Request Change asking
   * Duncit to hand their pod to a different host. 0 disables the deduction. */
  host_change_request_health_penalty: number;
  /** Account Health points a CLUB ADMIN loses when they file a Request Change
   * asking Duncit to hand their club's pod to a different club admin. 0
   * disables the deduction. */
  club_admin_change_request_health_penalty: number;
  /** The fewest guests a host's offer to a venue may be for, when the venue has
   * set no minimum of its own (Venue settings > Booking offers). */
  venue_offer_min_guests_default: number;
  /** Hours the other side has to answer a venue booking offer or counter, when
   * the venue has set no response time of its own. Past it the offer expires. */
  venue_offer_response_hours_default: number;
  /** Counter offers one venue booking may carry in all (Pod Settings), split
   * equally: the host and the venue may each counter half of it. Even, 2-20. */
  venue_offer_max_counters: number;
  /** Minutes between the phone reminders a venue gets while a booking request
   * waits for its answer (15-1440); 0 sends no reminders. */
  venue_request_reminder_minutes: number;
  /** Minutes left at which the request's countdown turns from yellow to red (1-1440). */
  venue_request_urgent_minutes: number;
  /** Minimum Advance Days for Pod Creation (Pod Settings): how many calendar
   * days ahead of today a host's new pod must start, 1-30. A host's own
   * override in the Hosts console wins over it. */
  pod_min_advance_days: number;
  /** Booking cutoff (Pod Settings): hours before a venue-booked pod starts when
   * its paid guests are counted against the host's minimum — below it the pod
   * is cancelled and every guest refunded in full, 1-168. */
  pod_booking_cutoff_hours: number;
  /** ₹1 bank checks one person may start in 24 hours (Account verification), 1-10.
   * Each check costs Razorpay's validation fee plus the ₹1 it deposits. */
  bank_verification_daily_attempts: number;
  /** The outside vendor PAN and Aadhaar checks go to (Onboarding > Verification >
   * Settings): one of SANDBOX, CASHFREE, SUREPASS, or NONE for a manual review. */
  kyc_vendor: string;
  /** Vendor KYC calls (PAN checks, Aadhaar OTPs) one person may start in 24 hours, 1-10. */
  kyc_vendor_daily_attempts: number;
  /** Club Admin host engagement (Pod Settings): days without a completed pod
   * before a host is flagged inactive, 1-90. */
  host_inactivity_days: number;
  /** Completed pods per calendar month that score a host 100%, 1-100. */
  host_monthly_pod_target: number;
  /** The engagement statuses a club admin files a host under. Keys are
   * permanent once saved; labels and order are the admin's. */
  host_engagement_statuses: Array<{ key: string; label: string; is_active: boolean }>;
  /** The monthly host performance messages (WhatsApp + email). */
  host_performance_notify_enabled: boolean;
  /** Day of the month (1-28, admin time zone) they go out for the month before. */
  host_performance_notify_day: number;
  host_performance_notify_hosts: boolean;
  host_performance_notify_club_admins: boolean;
  /** A host scoring below this percent of the target is underperforming (1-100). */
  host_underperform_threshold_pct: number;
  created_at: Date;
  updated_at: Date;
}

const appSettingsSchema = new Schema<IAppSettings>(
  {
    singleton_key: {
      type: String,
      required: true,
      unique: true,
      default: "app",
    },
    jwt_expires_in: { type: String, default: "7d" },
    jwt_no_expiry: { type: Boolean, default: false },
    date_format: { type: String, default: "dd MMM yyyy" },
    time_format: { type: String, default: "hh:mm a" },
    time_zone: { type: String, default: "Asia/Kolkata" },
    time_source: { type: String, enum: ["SERVER", "BROWSER", "CUSTOM"], default: "SERVER" },
    custom_time: { type: Date, default: null },
    custom_time_set_at: { type: Date, default: null },
    min_signup_age: { type: Number, default: 18 },
    draft_retention_days: { type: Number, default: 3, min: 1 },
    max_backout_attempts: { type: Number, default: 3, min: 1 },
    max_free_spot_cancellations: { type: Number, default: 5, min: 1 },
    venue_cancel_health_penalty: { type: Number, default: 5, min: 0, max: 100 },
    attendance_otp_required: { type: Boolean, default: true },
    pod_complete_timeout_hours: { type: Number, default: 24, min: 1, max: 8760 },
    pod_complete_reminder_hours: { type: Number, default: 12, min: 1, max: 8760 },
    pod_reminder_lead_hours: { type: Number, default: 24, min: 1, max: 8760 },
    venue_slot_reminder_lead_hours: { type: Number, default: 48, min: 1, max: 8760 },
    pod_feedback_delay_hours: { type: Number, default: 1, min: 0, max: 8760 },
    pod_sameday_reminder_hours: { type: Number, default: 3, min: 0, max: 23 },
    checkout_nudge_minutes: { type: Number, default: 60, min: 0, max: 1440 },
    pod_cancel_refund_hold: { type: Boolean, default: false },
    pod_auto_cancel_enabled: { type: Boolean, default: false },
    pod_auto_cancel_lead_hours: { type: Number, default: 24, min: 1, max: 8760 },
    pod_cancel_risk_window_hours: { type: Number, default: 72, min: 1, max: 8760 },
    pod_cancel_risk_alert_hours: { type: Number, default: 4, min: 1, max: 168 },
    auto_pod_slot_window_days: { type: Number, default: 7, min: 1, max: 60 },
    happening_nearby_days: { type: Number, default: 7, min: 1, max: 60 },
    pod_chat_retention_hours: { type: Number, default: 72, min: 1, max: 8760 },
    club_chat_retention_days: { type: Number, default: 30, min: 1, max: 3650 },
    auto_pod_venue_expiry_hours: { type: Number, default: 24, min: 1, max: 720 },
    auto_pod_assignment_expiry_hours: { type: Number, default: 72, min: 1, max: 720 },
    auto_pod_cancel_health_penalty: { type: Number, default: 5, min: 0, max: 100 },
    // The three Request Change deductions are capped at 10, not 100: they are
    // the price of ASKING for a replacement, not of walking out on a live pod.
    venue_change_request_health_penalty: { type: Number, default: 5, min: 0, max: 10 },
    host_change_request_health_penalty: { type: Number, default: 5, min: 0, max: 10 },
    club_admin_change_request_health_penalty: { type: Number, default: 5, min: 0, max: 10 },
    venue_offer_min_guests_default: { type: Number, default: 8, min: 1, max: 1000 },
    venue_offer_response_hours_default: { type: Number, default: 24, min: 1, max: 720 },
    venue_offer_max_counters: { type: Number, default: 6, min: 2, max: 20 },
    venue_request_reminder_minutes: { type: Number, default: 60, min: 0, max: 1440 },
    venue_request_urgent_minutes: { type: Number, default: 60, min: 1, max: 1440 },
    pod_min_advance_days: { type: Number, default: 2, min: 1, max: 30 },
    pod_booking_cutoff_hours: { type: Number, default: 24, min: 1, max: 168 },
    bank_verification_daily_attempts: { type: Number, default: 3, min: 1, max: 10 },
    kyc_vendor: { type: String, enum: ['NONE', 'SANDBOX', 'CASHFREE', 'SUREPASS'], default: 'NONE' },
    kyc_vendor_daily_attempts: { type: Number, default: 3, min: 1, max: 10 },
    host_inactivity_days: { type: Number, default: 14, min: 1, max: 90 },
    host_monthly_pod_target: { type: Number, default: 8, min: 1, max: 100 },
    // Empty means "the defaults" (settings.hostEngagement reads it that way),
    // so a fresh install needs no seed and the default wording stays in code.
    host_engagement_statuses: {
      type: [
        new Schema(
          { key: { type: String, required: true }, label: { type: String, required: true }, is_active: { type: Boolean, default: true } },
          { _id: false },
        ),
      ],
      default: [],
    },
    // Off until an admin turns it on: the first run after a deploy would
    // otherwise message every host about the month before, unannounced.
    host_performance_notify_enabled: { type: Boolean, default: false },
    host_performance_notify_day: { type: Number, default: 1, min: 1, max: 28 },
    host_performance_notify_hosts: { type: Boolean, default: true },
    host_performance_notify_club_admins: { type: Boolean, default: true },
    host_underperform_threshold_pct: { type: Number, default: 100, min: 1, max: 100 },
    // `coin_earn_pct` used to live here. It moved to CoinSettings — split into a
    // pod-join and a shop rate — where the rest of the coin payout rules are;
    // coinSettingsService.seed() carries the configured value across on the
    // first boot after the move.
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } },
);

export const AppSettingsModel = model<IAppSettings>(
  "AppSettings",
  appSettingsSchema,
);

export interface IFeatureFlag extends Document {
  key: string;
  name: string;
  description?: string;
  enabled: boolean;
  is_system: boolean;
  /** The group flag this one sits under; null for a group or a loose flag. */
  parent_key?: string | null;
  created_at: Date;
  updated_at: Date;
}

const featureFlagSchema = new Schema<IFeatureFlag>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    enabled: { type: Boolean, default: false },
    is_system: { type: Boolean, default: false },
    parent_key: { type: String, default: null, lowercase: true, trim: true, index: true },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } },
);

export const FeatureFlagModel = model<IFeatureFlag>(
  "FeatureFlag",
  featureFlagSchema,
);

export interface IBranding extends Document {
  singleton_key: string;
  app_name: string;
  logo_url: string;
  primary_color: string;
  support_email: string;
  support_phone: string;
  // Per-platform assets (admin Branding accordions 1A/1B/1C). Empty string
  // falls back to the global logo_url / bundled defaults on each client.
  mweb_favicon_url: string;
  mweb_logo_url: string;
  mweb_splash_url: string;
  mweb_splash_type: string;
  // The splash on an unfolded phone or tablet; blank keeps the ordinary one.
  mweb_splash_fold_url: string;
  mweb_splash_fold_type: string;
  mobile_favicon_url: string;
  mobile_logo_url: string;
  mobile_splash_url: string;
  mobile_splash_type: string;
  mobile_splash_fold_url: string;
  mobile_splash_fold_type: string;
  portals_favicon_url: string;
  portals_logo_url: string;
  portals_splash_url: string;
  portals_splash_type: string;
  // Autoplay/loop/muted background video of the "Venues" card in the consumer
  // account drawer (native + mWeb). Admin-managed — never hardcode the URL.
  venues_card_video_url: string;
  /*
    The backdrop behind the sign-in and sign-up screens (native + mWeb), as TWO
    independent switches rather than one image/video selector. Either can be off
    on its own, and with both off the screens keep the bundled animated gradient
    they have always drawn — which is the state a database that has never been
    touched is already in. A URL without its switch renders nothing: the switch
    is what an admin turns off to take a backdrop down without losing the asset
    they picked.
  */
  login_background_image_enabled: boolean;
  login_background_image_url: string;
  login_background_video_enabled: boolean;
  login_background_video_url: string;
  /** The global backdrops behind the four sections of every not-yet-launched
   * city's waitlist page (Admin > Locations > Launch page media). A city can
   * override any of them from its own Launch Settings. */
  launch_media: ILaunchPageMedia;
  // Per-platform Google Font family names (admin Branding → Fonts tabs).
  // Empty string = each platform's built-in default (Quicksand).
  mobile_font_family: string;
  mweb_font_family: string;
  portals_font_family: string;
  // Marketing websites (duncit.com + partners/ads/earnwith subsites) — admin
  // Branding accordion 1D. Distinct from mweb_* (the PWA): these feed the
  // static Astro sites' header, footer and favicon at build time.
  website_header_logo_url: string;
  website_footer_logo_url: string;
  website_favicon_url: string;
  // App store listings for the shared "Download the app" website section.
  // Empty string = not live yet; the sites render a "coming soon" state.
  android_app_url: string;
  ios_app_url: string;
  // The legal pages the sign-in / sign-up screens (mWeb, native, portals) link
  // to. Admin-managed so a moved policy page never needs a release.
  terms_url: string;
  privacy_url: string;
  // Icon for the synthetic "All" tab in the home "What's your vibe" tabber
  // (mWeb + mobile). Admin-managed from the Category catalogue; empty string
  // falls back to the bundled apps/grid icon on each client.
  home_all_vibe_icon_url: string;
  // The "All" tab's icon in DARK mode and while the tab is selected (its accent
  // fill); home_all_vibe_icon_url is the light-mode one. Blank = that one.
  home_all_vibe_icon_dark_url: string;
  // @deprecated: use home_all_vibe_icon_url + home_all_vibe_icon_dark_url. The
  // "All" tab's one-colour line icon, tinted by apps that support it.
  home_all_vibe_line_icon_url: string;
  // Icon placement (TOP/BOTTOM/LEFT/RIGHT relative to the label) + size for the
  // "All" tab. null → the default TOP / 40×40 look on each client.
  home_all_vibe_icon_layout?: { position: string; width: number; height: number } | null;
  // When true, the home "What's your vibe" tabber shows EVERY category (with its
  // icon) even ones with no pods yet; false (default) shows only categories that
  // currently have pods. mWeb + mobile.
  home_show_all_vibe_categories: boolean;
  // Heading + sub-heading over the home "What's your vibe" (category) filter,
  // admin-managed from the Category catalogue. Empty string falls back to each
  // client's bundled copy (mWeb + mobile).
  home_vibe_heading: string;
  home_vibe_subheading: string;
  // Tagline shown in the home header, above the location (mWeb + mobile).
  home_header_tagline: string;
  // Latest released mobile app version (semver, e.g. "1.2.3"). Auto-synced on
  // every deploy from app/mobile-app/app.json via the APP_VERSION env. The
  // mobile app compares its baked-in version to this and force-updates when
  // it is behind.
  app_latest_version: string;
  // Oldest mobile build still allowed in (semver, e.g. "1.2.3"). Deliberately
  // NOT auto-synced: `app_latest_version` moves on every deploy, so gating on
  // it could lock users out of a build the store has not published yet. This is
  // raised by hand once a release is actually live. Blank = nobody is blocked.
  app_min_supported_version: string;
  // Where mWeb + the native app read their colour tokens from (Branding →
  // Theme tokens): LOCAL = bundled @duncit/auth-tokens, SERVER = the per-mode
  // values below laid over them. A blank token keeps the bundled value.
  theme_token_source: string;
  theme_tokens_light: ThemeTokens;
  theme_tokens_dark: ThemeTokens;
  // Branding → Colour themes: what members see before choosing in Sidebar →
  // Appearance (mWeb, member app, CRM app). Ids from color-themes.ts; an empty
  // list offers every theme.
  default_color_theme: string;
  default_color_mode: string;
  enabled_color_themes: string[];
  // The picture on the home "Host your own pod" card (mWeb + member app).
  // Blank = the card shows without one.
  home_host_cta_image_url: string;
  // The map picture behind the home 'Discover pods near you' card (mWeb + member app).
  // Blank = the card shows its plain surface.
  home_discover_card_image_url: string;
  // Global Pod Shop top slider (image/video), admin-managed from the products
  // portal. Shown above the platform-wide Pod Shop grid on mobile + mWeb.
  pod_shop_slider: {
    url: string;
    type: string;
    order: number;
    heading: string;
    subheading: string;
    cta_label: string;
    cta_url: string;
  }[];
  /**
   * Each studio app's Getting started slides (Admin > Login Pages): its pictures in
   * order, keyed by the app (VENUE, HOST, CLUB, BRAND, GIG). An app with no
   * entry, or an empty one, shows the pictures its build ships with.
   */
  studio_login_slides: Map<string, string[]>;
  /** Each studio app's own login image and video, keyed the same way; none = the picture its build ships with. */
  studio_login_backgrounds: Map<string, LoginBackground>;
  /** Each studio app's own boot splash, keyed the same way; none = its mark on the brand colour. */
  studio_splashes: Map<string, StudioSplashMedia>;
  /** The pictures behind the member app's intro slides, in slide order. */
  member_intro_slides: string[];
  /** Festive icon windows; the active one swaps the apps' icons by date. */
  occasional_icons: {
    slug: string;
    label: string;
    starts_at: Date;
    ends_at: Date;
    icon_url: string;
    fallback_icon: string;
    is_active: boolean;
    sort_order: number;
  }[];
  created_at: Date;
  updated_at: Date;
}

/** One festive window: while "now" (per the app time source) sits inside it,
 * the apps swap in this occasion's icons. `slug` doubles as the folder name the
 * native app loads its bundled icons from. */
const occasionalIconSchema = new Schema<{
  slug: string;
  label: string;
  starts_at: Date;
  ends_at: Date;
  icon_url: string;
  fallback_icon: string;
  is_active: boolean;
  sort_order: number;
}>(
  {
    slug: { type: String, required: true, lowercase: true, trim: true },
    label: { type: String, default: "" },
    starts_at: { type: Date, required: true },
    ends_at: { type: Date, required: true },
    icon_url: { type: String, default: "" },
    fallback_icon: { type: String, default: "occasion" },
    is_active: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
  },
  { _id: false },
);

const podShopSliderMediaSchema = new Schema<{
  url: string;
  type: string;
  order: number;
  heading: string;
  subheading: string;
  cta_label: string;
  cta_url: string;
}>(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ["IMAGE", "VIDEO"], default: "IMAGE" },
    order: { type: Number, default: 0 },
    heading: { type: String, default: "" },
    subheading: { type: String, default: "" },
    cta_label: { type: String, default: "" },
    cta_url: { type: String, default: "" },
  },
  { _id: false },
);

const HOME_VIBE_ICON_POSITIONS = ["TOP", "BOTTOM", "LEFT", "RIGHT"];

const homeAllVibeIconLayoutSchema = new Schema<{
  position: string;
  width: number;
  height: number;
}>(
  {
    position: { type: String, enum: HOME_VIBE_ICON_POSITIONS, default: "TOP" },
    width: { type: Number, default: 40, min: 1, max: 200 },
    height: { type: Number, default: 40, min: 1, max: 200 },
  },
  { _id: false },
);

const themeTokensSchema = new Schema<ThemeTokens>(
  Object.fromEntries(THEME_TOKEN_KEYS.map((key) => [key, { type: String, default: "" }])),
  { _id: false },
);

export const DEFAULT_TERMS_URL = "https://duncit.com/policy/terms-and-conditions";
export const DEFAULT_PRIVACY_URL = "https://duncit.com/policy/privacy-policy";

/** What a login screen draws behind its heading: two switches, each with its asset. A video wins. */
export interface LoginBackground {
  login_background_image_enabled: boolean;
  login_background_image_url: string;
  login_background_video_enabled: boolean;
  login_background_video_url: string;
}

const loginBackgroundSchema = new Schema<LoginBackground>(
  {
    login_background_image_enabled: { type: Boolean, default: false },
    login_background_image_url: { type: String, default: "" },
    login_background_video_enabled: { type: Boolean, default: false },
    login_background_video_url: { type: String, default: "" },
  },
  { _id: false },
);

/** One studio app's boot splash: the phone one, and the one for a wide screen. */
export interface StudioSplashMedia {
  splash_url: string;
  splash_type: string;
  splash_fold_url: string;
  splash_fold_type: string;
}

const studioSplashSchema = new Schema<StudioSplashMedia>(
  {
    splash_url: { type: String, default: "" },
    splash_type: { type: String, default: "IMAGE" },
    splash_fold_url: { type: String, default: "" },
    splash_fold_type: { type: String, default: "IMAGE" },
  },
  { _id: false },
);

const brandingSchema = new Schema<IBranding>(
  {
    singleton_key: {
      type: String,
      required: true,
      unique: true,
      default: "branding",
    },
    app_name: { type: String, default: "Duncit" },
    logo_url: { type: String, default: "" },
    primary_color: { type: String, default: "#1976d2" },
    support_email: { type: String, default: "" },
    support_phone: { type: String, default: "" },
    mweb_favicon_url: { type: String, default: "" },
    mweb_logo_url: { type: String, default: "" },
    mweb_splash_url: { type: String, default: "" },
    mweb_splash_type: { type: String, default: "IMAGE" },
    mweb_splash_fold_url: { type: String, default: "" },
    mweb_splash_fold_type: { type: String, default: "IMAGE" },
    mobile_favicon_url: { type: String, default: "" },
    mobile_logo_url: { type: String, default: "" },
    mobile_splash_url: { type: String, default: "" },
    mobile_splash_type: { type: String, default: "IMAGE" },
    mobile_splash_fold_url: { type: String, default: "" },
    mobile_splash_fold_type: { type: String, default: "IMAGE" },
    portals_favicon_url: { type: String, default: "" },
    portals_logo_url: { type: String, default: "" },
    portals_splash_url: { type: String, default: "" },
    portals_splash_type: { type: String, default: "IMAGE" },
    // Direct CDN file (the pexels.com/download/… link is a 302 redirect that
    // native/web video players may refuse to follow).
    venues_card_video_url: {
      type: String,
      default: "https://ik.imagekit.io/esdata1/pods/13903093_1920_1080_60fps_CGCbnkfjK.mp4?tr=orig",
    },
    // Both off by default: an install that has never opened this section keeps
    // the gradient, and turning one on is a deliberate act.
    login_background_image_enabled: { type: Boolean, default: false },
    login_background_image_url: { type: String, default: "" },
    login_background_video_enabled: { type: Boolean, default: false },
    login_background_video_url: { type: String, default: "" },
    launch_media: { type: launchPageMediaSchema, default: () => ({}) },
    mobile_font_family: { type: String, default: "" },
    mweb_font_family: { type: String, default: "" },
    portals_font_family: { type: String, default: "" },
    website_header_logo_url: { type: String, default: "" },
    website_footer_logo_url: { type: String, default: "" },
    website_favicon_url: { type: String, default: "" },
    android_app_url: { type: String, default: "" },
    ios_app_url: { type: String, default: "" },
    terms_url: { type: String, default: DEFAULT_TERMS_URL },
    privacy_url: { type: String, default: DEFAULT_PRIVACY_URL },
    home_all_vibe_icon_url: { type: String, default: "" },
    home_all_vibe_icon_dark_url: { type: String, default: "" },
    home_all_vibe_line_icon_url: { type: String, default: "" },
    home_all_vibe_icon_layout: { type: homeAllVibeIconLayoutSchema, default: null },
    home_show_all_vibe_categories: { type: Boolean, default: false },
    home_vibe_heading: { type: String, default: "" },
    home_vibe_subheading: { type: String, default: "" },
    home_header_tagline: { type: String, default: "It All Starts Here!" },
    app_latest_version: { type: String, default: "" },
    app_min_supported_version: { type: String, default: "" },
    theme_token_source: {
      type: String,
      enum: [...THEME_TOKEN_SOURCES],
      default: DEFAULT_THEME_TOKEN_SOURCE,
    },
    theme_tokens_light: { type: themeTokensSchema, default: () => ({}) },
    theme_tokens_dark: { type: themeTokensSchema, default: () => ({}) },
    default_color_theme: { type: String, enum: [...COLOR_THEME_IDS], default: DEFAULT_COLOR_THEME },
    default_color_mode: { type: String, enum: [...COLOR_MODE_DEFAULTS], default: DEFAULT_COLOR_MODE },
    enabled_color_themes: { type: [String], default: [] },
    home_host_cta_image_url: { type: String, default: "" },
    home_discover_card_image_url: { type: String, default: "" },
    pod_shop_slider: { type: [podShopSliderMediaSchema], default: [] },
    studio_login_slides: { type: Map, of: [String], default: () => new Map() },
    studio_login_backgrounds: { type: Map, of: loginBackgroundSchema, default: () => new Map() },
    studio_splashes: { type: Map, of: studioSplashSchema, default: () => new Map() },
    member_intro_slides: { type: [String], default: [] },
    occasional_icons: { type: [occasionalIconSchema], default: [] },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } },
);

export const BrandingModel = model<IBranding>("Branding", brandingSchema);
