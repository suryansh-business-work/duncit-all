import { GraphQLError } from "graphql";
import {
  AppSettingsModel,
  FeatureFlagModel,
  BrandingModel,
  DEFAULT_PRIVACY_URL,
  DEFAULT_TERMS_URL,
} from "./settings.model";
import { getRuntimeEnvValue } from "@config/runtimeEnv";
import { publicGoogleServicesJson } from "./firebaseClientFile";
import { getUrlConfigs } from "@config/url-configs";
import { trimTrailingSlash } from "@utils/url";
import {
  runTableQuery,
  type TableEntityConfig,
  type TableQueryInput,
} from "@utils/table-query";
import { DEFAULT_REOPEN_ZONE } from "@modules/support/reopenWindow";
import { setAppTimeSettings } from "@utils/app-time";
import { logs } from "@observability/log";
import { DEFAULT_MIN_ACCOUNT_AGE_YEARS, MAX_ACCOUNT_AGE_YEARS } from "@utils/age";
import { invalidateFeatureFlagCache, PHONE_OTP_FLAG } from "./featureFlag.gate";
import { STUDIO_APP_FLAGS } from "./studioAppFlags";
import { STUDIO_OPTION_FLAGS } from "./studioOptionFlags";
import { GROUP_FLAGS, ONBOARDING_FLAGS, SUPPORT_FLAGS, parentOfSystemFlag } from "./featureFlagGroups";
import { VENUE_SMART_FLAGS } from "./venueSmartFlags";
import { assertNoChildren, checkParentKey, effectiveStates } from "./featureFlag.hierarchy";
import {
  DEFAULT_THEME_TOKEN_SOURCE,
  normalizeThemeTokens,
  themeTokensToPub,
  type ThemeTokensInput,
} from "./theme-tokens";
import { colorThemeUpdate, colorThemesToPub, type ColorThemeInput } from "./color-themes";
import { launchMediaOf } from "@modules/platform/location/location.model";
import { launchMediaSchema, type LaunchMediaInput } from "@modules/platform/location/location.validator";
import { validate } from "@utils/validate";
import {
  HOST_ENGAGEMENT_BOOLEAN_FIELDS,
  HOST_ENGAGEMENT_CLEANED_FIELDS,
  hostEngagementPub,
  hostEngagementSettingsOf,
  mergeHostEngagementStatuses,
  readHostEngagementStatuses,
  type HostEngagementSettings,
  type HostEngagementStatusInput,
} from "./settings.hostEngagement";
import { cleanGoogleClientId } from "@modules/access/auth/google-client-id";

/** Minimum joining age when the admin hasn't set an explicit value. */
const DEFAULT_MIN_SIGNUP_AGE = DEFAULT_MIN_ACCOUNT_AGE_YEARS;
/** Default draft-pod retention window (days) before auto-deletion. */
const DEFAULT_DRAFT_RETENTION_DAYS = 3;
/** Default max Backout attempts a user gets per pod. */
const DEFAULT_MAX_BACKOUT_ATTEMPTS = 3;
/** Default times a member may cancel their spot on the same free pod. */
const DEFAULT_MAX_FREE_SPOT_CANCELLATIONS = 5;
/** Default Account Health penalty when a venue owner cancels a pod. */
const DEFAULT_VENUE_CANCEL_HEALTH_PENALTY = 5;
/** OTP verification before a by-hand attendance mark is on unless switched off. */
const DEFAULT_ATTENDANCE_OTP_REQUIRED = true;
/** Off: holding a refund makes the attendee wait for money that is already
 * theirs, so the platform only does it where an operator has asked for it. */
const DEFAULT_POD_CANCEL_REFUND_HOLD = false;
/** Auto-cancel of finance-negative pods is opt-in — cancelling pods is the one
 * action here that cannot be undone, so it never turns itself on. */
const DEFAULT_POD_AUTO_CANCEL_ENABLED = false;
/** Hours before a pod's start when the auto-cancel finance check runs. */
const DEFAULT_POD_AUTO_CANCEL_LEAD_HOURS = 24;
/** Hours before a pod's start it is watched for cancellation risk — three
 * days, so a host hears about a shortfall while there is still time to sell
 * the spots, not the morning the sweep cancels it. */
const DEFAULT_POD_CANCEL_RISK_WINDOW_HOURS = 72;
/** Hours between repeat risk alerts to the host and club admins. */
const DEFAULT_POD_CANCEL_RISK_ALERT_HOURS = 4;
/** Hours after a pod ends within which its host must complete it. A day: long
 * enough that a pod finishing late at night is still settleable the next
 * evening, short enough that the payout is priced while the host still
 * remembers who turned up. */
const DEFAULT_POD_COMPLETE_TIMEOUT_HOURS = 24;
/** Hours after a pod ends when the host is reminded to complete it — half the
 * default window, so the nudge lands with time left to act on it. */
const DEFAULT_POD_COMPLETE_REMINDER_HOURS = 12;
/** Hours before a pod starts when its attendees are reminded. A day: long
 * enough to rearrange an evening around, close enough that the pod is still
 * what the reminder is about. */
const DEFAULT_POD_REMINDER_LEAD_HOURS = 24;
/** Hours before the requested slot when a venue sitting on an unanswered
 * request is chased — two days, so the host still has time to find another
 * venue if the answer is no. */
const DEFAULT_VENUE_SLOT_REMINDER_LEAD_HOURS = 48;
/** Hours after a pod ends before everyone who was there is asked how it went.
 * An hour, so the ask lands after people have left rather than while the last
 * game is still on. */
const DEFAULT_POD_FEEDBACK_DELAY_HOURS = 1;
/** Hours before a pod starts when its attendees get the short same-day
 * reminder. Three: enough to leave on time, close enough that it is about
 * today. The day-before reminder above is the one people plan around. */
const DEFAULT_POD_SAMEDAY_REMINDER_HOURS = 3;
/** Minutes an unpaid pod checkout waits before its one nudge. An hour: long
 * enough that a slow bank page or a late webhook has settled, close enough
 * that the person still remembers which pod it was. */
const DEFAULT_CHECKOUT_NUDGE_MINUTES = 60;
/** Days of free slots a venue is offered when accepting an Auto Pod — short,
 * because the host and the club admin still need time to enrol before the date. */
const DEFAULT_AUTO_POD_SLOT_WINDOW_DAYS = 7;
/** Days ahead Home's "Happening nearby" looks — a week, so it reads as what is
 * on soon rather than everything ever scheduled. */
const DEFAULT_HAPPENING_NEARBY_DAYS = 7;
const DEFAULT_POD_CHAT_RETENTION_HOURS = 72;
const DEFAULT_CLUB_CHAT_RETENTION_DAYS = 30;
/** Hours an Auto Pod waits for a venue before it leaves venues' lists and expires. */
const DEFAULT_AUTO_POD_VENUE_EXPIRY_HOURS = 24;
/** Hours an Auto Pod's venue, host and club admin have to all enrol before it is released. */
const DEFAULT_AUTO_POD_ASSIGNMENT_EXPIRY_HOURS = 72;
/** Account Health points a venue or host loses by withdrawing from an Auto Pod. */
const DEFAULT_AUTO_POD_CANCEL_HEALTH_PENALTY = 5;
/** The fewest guests a venue booking offer may be for, when the venue set none. */
const DEFAULT_VENUE_OFFER_MIN_GUESTS = 8;
/** Hours to answer a venue booking offer or counter, when the venue set none. */
const DEFAULT_VENUE_OFFER_RESPONSE_HOURS = 24;
/** Counter offers one booking may carry in all, split equally between the host and the venue. */
const DEFAULT_VENUE_OFFER_MAX_COUNTERS = 6;
/** The most counters a booking may be set to allow in all. */
const VENUE_OFFER_MAX_COUNTERS_CAP = 20;
/** Calendar days ahead of today a host's new pod must start — two, so even a
 * new host has a weekend's notice to promote it. Twin of `@duncit/utils`
 * DEFAULT_POD_MIN_ADVANCE_DAYS (the server has no @duncit deps). */
const DEFAULT_POD_MIN_ADVANCE_DAYS = 2;
/** The range an admin may set it to, platform-wide or per host. */
export const POD_MIN_ADVANCE_DAYS_RANGE = { min: 1, max: 30 } as const;

/** ₹1 bank checks one person may start in 24 hours — three covers a typo or two. */
const DEFAULT_BANK_VERIFICATION_DAILY_ATTEMPTS = 3;
export const BANK_VERIFICATION_DAILY_ATTEMPTS_RANGE = { min: 1, max: 10 } as const;

/** The daily ₹1-check cap, held to 1 – 10. An unset value is the default, not the minimum. */
export const cleanBankVerificationDailyAttempts = (value: unknown) => {
  if (value === null || value === undefined || value === "") return DEFAULT_BANK_VERIFICATION_DAILY_ATTEMPTS;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_BANK_VERIFICATION_DAILY_ATTEMPTS;
  const { min, max } = BANK_VERIFICATION_DAILY_ATTEMPTS_RANGE;
  return Math.min(max, Math.max(min, n));
};

const cleanRetentionDays = (value: unknown) =>
  Math.max(1, Math.floor(Number(value)) || DEFAULT_DRAFT_RETENTION_DAYS);

const cleanMaxBackoutAttempts = (value: unknown) =>
  Math.max(1, Math.floor(Number(value)) || DEFAULT_MAX_BACKOUT_ATTEMPTS);

const cleanMaxFreeSpotCancellations = (value: unknown) =>
  Math.max(1, Math.floor(Number(value)) || DEFAULT_MAX_FREE_SPOT_CANCELLATIONS);

/** Minimum joining age, clamped to a sane 1..120 so a typo cannot lock every
 * new user out (or let every child in). */
const cleanMinSignupAge = (value: unknown) =>
  Math.min(
    MAX_ACCOUNT_AGE_YEARS,
    Math.max(1, Math.floor(Number(value)) || DEFAULT_MIN_SIGNUP_AGE),
  );

// 0 is a legal value here (it disables the penalty), so the `|| DEFAULT` idiom
// the cleaners above use would silently turn a saved 0 back into 5.
const cleanVenueCancelHealthPenalty = (value: unknown) => {
  const n = Math.floor(Number(value ?? Number.NaN));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : DEFAULT_VENUE_CANCEL_HEALTH_PENALTY;
};

/** Auto-cancel lead window, clamped to 1 hour – 1 year. */
const cleanPodAutoCancelLeadHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_AUTO_CANCEL_LEAD_HOURS));
const cleanPodCancelRiskWindowHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_CANCEL_RISK_WINDOW_HOURS));
const cleanPodCancelRiskAlertHours = (value: unknown) =>
  Math.min(168, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_CANCEL_RISK_ALERT_HOURS));

/** Host's window to complete a pod, clamped to 1 hour – 1 year. */
const cleanPodCompleteTimeoutHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_COMPLETE_TIMEOUT_HOURS));

/** When the complete-pod reminder goes out, clamped to 1 hour – 1 year. */
const cleanPodCompleteReminderHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_COMPLETE_REMINDER_HOURS));

/** Pod reminder lead, clamped to 1 hour – 1 year. */
const cleanPodReminderLeadHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_REMINDER_LEAD_HOURS));

/** Venue slot-request chase lead, clamped to 1 hour – 1 year. */
const cleanVenueSlotReminderLeadHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_VENUE_SLOT_REMINDER_LEAD_HOURS));

/** Feedback delay, clamped to 0 hours – 1 year. 0 is a legal value here (ask
 * the moment the pod ends), so this cannot use the `|| DEFAULT` idiom above —
 * that would silently turn a saved 0 back into 1. */
const cleanPodFeedbackDelayHours = (value: unknown) => {
  const n = Math.floor(Number(value ?? Number.NaN));
  return Number.isFinite(n) ? Math.min(8760, Math.max(0, n)) : DEFAULT_POD_FEEDBACK_DELAY_HOURS;
};

/** Same-day reminder, clamped to 0–23 hours. 0 is legal (off), so like the
 * feedback delay it cannot use the `|| DEFAULT` idiom. */
const cleanPodSamedayReminderHours = (value: unknown) => {
  const n = Math.floor(Number(value ?? Number.NaN));
  return Number.isFinite(n) ? Math.min(23, Math.max(0, n)) : DEFAULT_POD_SAMEDAY_REMINDER_HOURS;
};

/** Checkout nudge delay, clamped to 0–1440 minutes; 0 is off. */
const cleanCheckoutNudgeMinutes = (value: unknown) => {
  const n = Math.floor(Number(value ?? Number.NaN));
  return Number.isFinite(n) ? Math.min(1440, Math.max(0, n)) : DEFAULT_CHECKOUT_NUDGE_MINUTES;
};

/** Auto Pod slot window, clamped to 1 – 60 days. */
const cleanAutoPodSlotWindowDays = (value: unknown) =>
  Math.min(60, Math.max(1, Math.floor(Number(value)) || DEFAULT_AUTO_POD_SLOT_WINDOW_DAYS));

/** Happening nearby window, clamped to 1 – 60 days. */
const cleanHappeningNearbyDays = (value: unknown) =>
  Math.min(60, Math.max(1, Math.floor(Number(value)) || DEFAULT_HAPPENING_NEARBY_DAYS));

/** Pod chat retention after the pod ends, clamped to 1 hour – 1 year. */
export const cleanPodChatRetentionHours = (value: unknown) =>
  Math.min(8760, Math.max(1, Math.floor(Number(value)) || DEFAULT_POD_CHAT_RETENTION_HOURS));

/** Club chat message age limit, clamped to 1 day – 10 years. */
export const cleanClubChatRetentionDays = (value: unknown) =>
  Math.min(3650, Math.max(1, Math.floor(Number(value)) || DEFAULT_CLUB_CHAT_RETENTION_DAYS));

/** Auto Pod venue window, clamped to 1 hour – 30 days. */
const cleanAutoPodVenueExpiryHours = (value: unknown) =>
  Math.min(720, Math.max(1, Math.floor(Number(value)) || DEFAULT_AUTO_POD_VENUE_EXPIRY_HOURS));

/** Auto Pod assignment window, clamped to 1 hour – 30 days. */
const cleanAutoPodAssignmentExpiryHours = (value: unknown) =>
  Math.min(
    720,
    Math.max(1, Math.floor(Number(value)) || DEFAULT_AUTO_POD_ASSIGNMENT_EXPIRY_HOURS),
  );

/** Venue offer minimum guests, clamped to 1 – 1000. */
const cleanVenueOfferMinGuests = (value: unknown) =>
  Math.min(1000, Math.max(1, Math.floor(Number(value)) || DEFAULT_VENUE_OFFER_MIN_GUESTS));

/** Venue offer response window, clamped to 1 hour – 30 days. */
const cleanVenueOfferResponseHours = (value: unknown) =>
  Math.min(720, Math.max(1, Math.floor(Number(value)) || DEFAULT_VENUE_OFFER_RESPONSE_HOURS));

/**
 * Counter offers per booking in all, 2–20 and even: the total is split equally
 * between the host and the venue, so an odd number rounds down to the even
 * one below it (7 → 6).
 */
const cleanVenueOfferMaxCounters = (value: unknown) => {
  const n = Math.floor(Number(value)) || DEFAULT_VENUE_OFFER_MAX_COUNTERS;
  const bounded = Math.min(VENUE_OFFER_MAX_COUNTERS_CAP, Math.max(2, n));
  return bounded - (bounded % 2);
};

const DEFAULT_VENUE_REQUEST_REMINDER_MINUTES = 60;
const DEFAULT_VENUE_REQUEST_URGENT_MINUTES = 60;

/** Minutes between booking request reminders: 0 turns them off, else 15 minutes – 1 day. */
const cleanVenueRequestReminderMinutes = (value: unknown) => {
  const n = Math.floor(Number(value ?? DEFAULT_VENUE_REQUEST_REMINDER_MINUTES));
  if (Number.isNaN(n)) return DEFAULT_VENUE_REQUEST_REMINDER_MINUTES;
  return n <= 0 ? 0 : Math.min(1440, Math.max(15, n));
};

/** Minutes left at which the countdown turns red, 1 minute – 1 day. */
const cleanVenueRequestUrgentMinutes = (value: unknown) =>
  Math.min(1440, Math.max(1, Math.floor(Number(value)) || DEFAULT_VENUE_REQUEST_URGENT_MINUTES));

/** Minimum Advance Days for Pod Creation, held to 1 – 30. An unset value is
 * the default, not the minimum (`Number(null)` is 0). */
export const DEFAULT_POD_BOOKING_CUTOFF_HOURS = 24;
export const POD_BOOKING_CUTOFF_HOURS_RANGE = { min: 1, max: 168 } as const;

/**
 * A new booking cutoff is shown on every upcoming undecided booking at once.
 * The sweep works the deadline out live and rewrites these copies on its next
 * tick anyway, so a failure here is logged and never fails the save.
 */
async function resyncCutoffsAfterSave(hours: unknown) {
  try {
    const { resyncBookingCutoffs } = await import("@modules/pods/pod/pod.bookingCutoff");
    await resyncBookingCutoffs(cleanPodBookingCutoffHours(hours));
  } catch (error) {
    logs.server.error("settings", "resyncBookingCutoffs", { error });
  }
}

/** The booking cutoff as the minimum-paid-guests sweep applies it, with its audit facts. */
export interface PodBookingCutoffPolicy {
  hours: number;
  source: "APP_SETTINGS" | "DEFAULT";
  version: string | null;
}

/** Booking cutoff hours, held to 1 – 168. An unset value is the default, not the minimum. */
export const cleanPodBookingCutoffHours = (value: unknown) => {
  if (value === null || value === undefined || value === "") return DEFAULT_POD_BOOKING_CUTOFF_HOURS;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_POD_BOOKING_CUTOFF_HOURS;
  return Math.min(POD_BOOKING_CUTOFF_HOURS_RANGE.max, Math.max(POD_BOOKING_CUTOFF_HOURS_RANGE.min, n));
};

export const cleanPodMinAdvanceDays = (value: unknown) => {
  if (value === null || value === undefined || value === "") return DEFAULT_POD_MIN_ADVANCE_DAYS;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_POD_MIN_ADVANCE_DAYS;
  return Math.min(POD_MIN_ADVANCE_DAYS_RANGE.max, Math.max(POD_MIN_ADVANCE_DAYS_RANGE.min, n));
};

// 0 is a legal value here (it disables the penalty), so the `|| DEFAULT` idiom
// would silently turn a saved 0 back into 5.
const cleanAutoPodCancelHealthPenalty = (value: unknown) => {
  const n = Math.floor(Number(value ?? Number.NaN));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : DEFAULT_AUTO_POD_CANCEL_HEALTH_PENALTY;
};

/** Account Health points a partner loses for filing a Request Change. One
 * default for all three roles — an admin sets each of them separately in
 * Admin > Pods > Pod Settings > Request Change Setting. */
const DEFAULT_CHANGE_REQUEST_HEALTH_PENALTY = 5;

/** 0 is a legal value (it disables the deduction), so this takes the
 * Number.isFinite form rather than `|| DEFAULT`. Capped at 10, which is what
 * the three cards and the mongoose schema also cap at. */
const cleanChangeRequestHealthPenalty = (value: unknown) => {
  const n = Math.floor(Number(value ?? Number.NaN));
  return Number.isFinite(n)
    ? Math.min(10, Math.max(0, n))
    : DEFAULT_CHANGE_REQUEST_HEALTH_PENALTY;
};

const toAppPub = (d: any) => ({
  jwt_expires_in: d?.jwt_expires_in ?? null,
  jwt_no_expiry: true,
  date_format: d?.date_format ?? "dd MMM yyyy",
  time_format: d?.time_format ?? "hh:mm a",
  time_zone: d?.time_zone ?? DEFAULT_REOPEN_ZONE,
  time_source: d?.time_source ?? "SERVER",
  custom_time: d?.custom_time?.toISOString?.() ?? null,
  custom_time_set_at: d?.custom_time_set_at?.toISOString?.() ?? null,
  min_signup_age: d?.min_signup_age ?? DEFAULT_MIN_SIGNUP_AGE,
  draft_retention_days: d?.draft_retention_days ?? DEFAULT_DRAFT_RETENTION_DAYS,
  max_backout_attempts: d?.max_backout_attempts ?? DEFAULT_MAX_BACKOUT_ATTEMPTS,
  max_free_spot_cancellations: cleanMaxFreeSpotCancellations(d?.max_free_spot_cancellations),
  venue_cancel_health_penalty:
    d?.venue_cancel_health_penalty ?? DEFAULT_VENUE_CANCEL_HEALTH_PENALTY,
  // Defaults ON: a host marking someone present by hand is the one attendance
  // path with no scan behind it, so it starts verified until an admin says
  // otherwise.
  attendance_otp_required: d?.attendance_otp_required ?? DEFAULT_ATTENDANCE_OTP_REQUIRED,
  pod_complete_timeout_hours: cleanPodCompleteTimeoutHours(d?.pod_complete_timeout_hours),
  pod_complete_reminder_hours: cleanPodCompleteReminderHours(d?.pod_complete_reminder_hours),
  pod_reminder_lead_hours: cleanPodReminderLeadHours(d?.pod_reminder_lead_hours),
  venue_slot_reminder_lead_hours: cleanVenueSlotReminderLeadHours(
    d?.venue_slot_reminder_lead_hours,
  ),
  pod_feedback_delay_hours: cleanPodFeedbackDelayHours(d?.pod_feedback_delay_hours),
  pod_sameday_reminder_hours: cleanPodSamedayReminderHours(d?.pod_sameday_reminder_hours),
  checkout_nudge_minutes: cleanCheckoutNudgeMinutes(d?.checkout_nudge_minutes),
  pod_cancel_refund_hold: d?.pod_cancel_refund_hold ?? DEFAULT_POD_CANCEL_REFUND_HOLD,
  pod_auto_cancel_enabled: d?.pod_auto_cancel_enabled ?? DEFAULT_POD_AUTO_CANCEL_ENABLED,
  pod_auto_cancel_lead_hours:
    d?.pod_auto_cancel_lead_hours ?? DEFAULT_POD_AUTO_CANCEL_LEAD_HOURS,
  pod_cancel_risk_window_hours: cleanPodCancelRiskWindowHours(d?.pod_cancel_risk_window_hours),
  pod_cancel_risk_alert_hours: cleanPodCancelRiskAlertHours(d?.pod_cancel_risk_alert_hours),
  auto_pod_slot_window_days: cleanAutoPodSlotWindowDays(d?.auto_pod_slot_window_days),
  happening_nearby_days: cleanHappeningNearbyDays(d?.happening_nearby_days),
  pod_chat_retention_hours: cleanPodChatRetentionHours(d?.pod_chat_retention_hours),
  club_chat_retention_days: cleanClubChatRetentionDays(d?.club_chat_retention_days),
  auto_pod_venue_expiry_hours: cleanAutoPodVenueExpiryHours(d?.auto_pod_venue_expiry_hours),
  auto_pod_assignment_expiry_hours: cleanAutoPodAssignmentExpiryHours(
    d?.auto_pod_assignment_expiry_hours,
  ),
  auto_pod_cancel_health_penalty: cleanAutoPodCancelHealthPenalty(d?.auto_pod_cancel_health_penalty),
  venue_change_request_health_penalty: cleanChangeRequestHealthPenalty(
    d?.venue_change_request_health_penalty,
  ),
  host_change_request_health_penalty: cleanChangeRequestHealthPenalty(
    d?.host_change_request_health_penalty,
  ),
  club_admin_change_request_health_penalty: cleanChangeRequestHealthPenalty(
    d?.club_admin_change_request_health_penalty,
  ),
  venue_offer_min_guests_default: cleanVenueOfferMinGuests(d?.venue_offer_min_guests_default),
  venue_offer_response_hours_default: cleanVenueOfferResponseHours(
    d?.venue_offer_response_hours_default,
  ),
  venue_offer_max_counters: cleanVenueOfferMaxCounters(d?.venue_offer_max_counters),
  venue_request_reminder_minutes: cleanVenueRequestReminderMinutes(d?.venue_request_reminder_minutes),
  venue_request_urgent_minutes: cleanVenueRequestUrgentMinutes(d?.venue_request_urgent_minutes),
  pod_min_advance_days: cleanPodMinAdvanceDays(d?.pod_min_advance_days),
  pod_booking_cutoff_hours: cleanPodBookingCutoffHours(d?.pod_booking_cutoff_hours),
  ...hostEngagementPub(d),
  updated_at: d?.updated_at?.toISOString?.() ?? "",
});

const toFlagPub = (d: any) => {
  if (!d) return null;
  return {
    id: String(d._id),
    key: d.key,
    name: d.name,
    description: d.description ?? "",
    enabled: !!d.enabled,
    is_system: !!d.is_system,
    parent_key: d.parent_key ?? null,
    created_at: d.created_at.toISOString(),
    updated_at: d.updated_at.toISOString(),
  };
};

/** Allowlists for the shared table engine (featureFlagsTable — DUNCIT TABLE CONTRACT v1). */
const FEATURE_FLAG_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ["key", "name", "description"],
  sortFields: {
    key: "key",
    name: "name",
    description: "description",
    enabled: "enabled",
    is_system: "is_system",
    created_at: "created_at",
    updated_at: "updated_at",
  },
  filterFields: {
    enabled: { type: "boolean" },
    is_system: { type: "boolean" },
    key: { type: "string" },
    parent_key: { type: "string" },
    name: { type: "string" },
    description: { type: "string" },
  },
  defaultSort: { key: 1 },
};

function notFound(what: string): never {
  throw new GraphQLError(`${what} not found`, {
    extensions: { code: "NOT_FOUND" },
  });
}

const BRANDING_FIELDS = [
  "app_name",
  "logo_url",
  "primary_color",
  "support_email",
  "support_phone",
  "mweb_favicon_url",
  "mweb_logo_url",
  "mweb_splash_url",
  "mweb_splash_type",
  "mweb_splash_fold_url",
  "mweb_splash_fold_type",
  "mobile_favicon_url",
  "mobile_logo_url",
  "mobile_splash_url",
  "mobile_splash_type",
  "mobile_splash_fold_url",
  "mobile_splash_fold_type",
  "portals_favicon_url",
  "portals_logo_url",
  "portals_splash_url",
  "portals_splash_type",
  "venues_card_video_url",
  "login_background_image_url",
  "login_background_video_url",
  "mobile_font_family",
  "mweb_font_family",
  "portals_font_family",
  "website_header_logo_url",
  "website_footer_logo_url",
  "website_favicon_url",
  "android_app_url",
  "ios_app_url",
  "terms_url",
  "privacy_url",
  "home_all_vibe_icon_url",
  "home_all_vibe_icon_dark_url",
  "home_all_vibe_line_icon_url",
  "home_vibe_heading",
  "home_vibe_subheading",
  "home_header_tagline",
  "home_host_cta_image_url",
  "home_discover_card_image_url",
  "app_latest_version",
  "app_min_supported_version",
] as const;
type BrandingField = (typeof BRANDING_FIELDS)[number];

const VIBE_ICON_POSITIONS = new Set(["TOP", "BOTTOM", "LEFT", "RIGHT"]);
const DEFAULT_VIBE_ICON_SIZE = 40;

/** Clamp an icon dimension to 1–200 px, defaulting a missing/0/NaN value. */
const clampVibeIconSize = (value: unknown): number => {
  const rounded = Math.round(Number(value)) || DEFAULT_VIBE_ICON_SIZE;
  return Math.min(200, Math.max(1, rounded));
};

/**
 * Normalise the "All" tab icon-layout input: position defaults to TOP, width /
 * height are clamped to 1–200. Passing null/undefined clears the layout.
 */
const normalizeVibeIconLayout = (
  input?: { position?: string | null; width?: number | null; height?: number | null } | null,
) => {
  if (!input) return null;
  const rawPosition = input.position ?? "";
  return {
    position: VIBE_ICON_POSITIONS.has(rawPosition) ? rawPosition : "TOP",
    width: clampVibeIconSize(input.width),
    height: clampVibeIconSize(input.height),
  };
};

/** Stored "All" tab layout → GraphQL CategoryIconLayout (null when unset). */
const vibeIconLayoutToPub = (
  layout?: { position: string; width: number; height: number } | null,
) => (layout ? { position: layout.position, width: layout.width, height: layout.height } : null);

/**
 * The theme-token part of a branding update: the source (GraphQL's enum already
 * limits it to LOCAL/SERVER) and each mode's tokens, validated as colours.
 * A mode left out of the input is left as stored.
 */
const themeTokenUpdate = (input: {
  theme_token_source?: string;
  theme_tokens_light?: ThemeTokensInput | null;
  theme_tokens_dark?: ThemeTokensInput | null;
}) => {
  const update: Record<string, unknown> = {};
  if (input.theme_token_source !== undefined) update.theme_token_source = input.theme_token_source;
  if (input.theme_tokens_light !== undefined) {
    update.theme_tokens_light = normalizeThemeTokens(input.theme_tokens_light, "light");
  }
  if (input.theme_tokens_dark !== undefined) {
    update.theme_tokens_dark = normalizeThemeTokens(input.theme_tokens_dark, "dark");
  }
  return update;
};

/** A legal-page link must be an absolute web address; blank resets it to the default. */
const assertLegalUrl = (label: string, value?: string | null) => {
  if (!value || /^https?:\/\/\S+$/i.test(value)) return;
  throw new GraphQLError(`${label} must start with https:// (or http://)`, {
    extensions: { code: "BAD_USER_INPUT" },
  });
};

/**
 * A slide's button opens a web address in a new tab or an in-app path
 * (/shop/...). Anything else — javascript:, data:, a protocol-relative //host —
 * is refused rather than stored and rendered as a link.
 */
const assertSlideCtaUrl = (value: string) => {
  if (!value || /^https?:\/\/\S+$/i.test(value) || /^\/(?!\/)\S*$/.test(value)) return;
  throw new GraphQLError("Slide button link must be an https:// address or an in-app path starting with /", {
    extensions: { code: "BAD_USER_INPUT" },
  });
};

const brandingToPub = (doc: any) => ({
  app_name: doc.app_name ?? "Duncit",
  logo_url: doc.logo_url ?? "",
  primary_color: doc.primary_color ?? "#1976d2",
  support_email: doc.support_email ?? "",
  support_phone: doc.support_phone ?? "",
  mweb_favicon_url: doc.mweb_favicon_url ?? "",
  mweb_logo_url: doc.mweb_logo_url ?? "",
  mweb_splash_url: doc.mweb_splash_url ?? "",
  mweb_splash_type: doc.mweb_splash_type ?? "IMAGE",
  mweb_splash_fold_url: doc.mweb_splash_fold_url ?? "",
  mweb_splash_fold_type: doc.mweb_splash_fold_type ?? "IMAGE",
  mobile_favicon_url: doc.mobile_favicon_url ?? "",
  mobile_logo_url: doc.mobile_logo_url ?? "",
  mobile_splash_url: doc.mobile_splash_url ?? "",
  mobile_splash_type: doc.mobile_splash_type ?? "IMAGE",
  mobile_splash_fold_url: doc.mobile_splash_fold_url ?? "",
  mobile_splash_fold_type: doc.mobile_splash_fold_type ?? "IMAGE",
  portals_favicon_url: doc.portals_favicon_url ?? "",
  portals_logo_url: doc.portals_logo_url ?? "",
  portals_splash_url: doc.portals_splash_url ?? "",
  portals_splash_type: doc.portals_splash_type ?? "IMAGE",
  venues_card_video_url:
    doc.venues_card_video_url ??
    "https://ik.imagekit.io/esdata1/pods/13903093_1920_1080_60fps_CGCbnkfjK.mp4?tr=orig",
  login_background_image_enabled: !!doc.login_background_image_enabled,
  login_background_image_url: doc.login_background_image_url ?? "",
  login_background_video_enabled: !!doc.login_background_video_enabled,
  login_background_video_url: doc.login_background_video_url ?? "",
  launch_media: launchMediaOf(doc.launch_media),
  mobile_font_family: doc.mobile_font_family ?? "",
  mweb_font_family: doc.mweb_font_family ?? "",
  portals_font_family: doc.portals_font_family ?? "",
  website_header_logo_url: doc.website_header_logo_url ?? "",
  website_footer_logo_url: doc.website_footer_logo_url ?? "",
  website_favicon_url: doc.website_favicon_url ?? "",
  android_app_url: doc.android_app_url ?? "",
  ios_app_url: doc.ios_app_url ?? "",
  // Blank means "not set", never "no link" — the auth screens always need one.
  terms_url: doc.terms_url || DEFAULT_TERMS_URL,
  privacy_url: doc.privacy_url || DEFAULT_PRIVACY_URL,
  home_all_vibe_icon_url: doc.home_all_vibe_icon_url ?? "",
  home_all_vibe_icon_dark_url: doc.home_all_vibe_icon_dark_url ?? "",
  home_all_vibe_line_icon_url: doc.home_all_vibe_line_icon_url ?? "",
  home_all_vibe_icon_layout: vibeIconLayoutToPub(doc.home_all_vibe_icon_layout),
  home_show_all_vibe_categories: !!doc.home_show_all_vibe_categories,
  home_vibe_heading: doc.home_vibe_heading ?? "",
  home_vibe_subheading: doc.home_vibe_subheading ?? "",
  home_header_tagline: doc.home_header_tagline ?? "It All Starts Here!",
  app_latest_version: doc.app_latest_version ?? "",
  app_min_supported_version: doc.app_min_supported_version ?? "",
  theme_token_source: doc.theme_token_source ?? DEFAULT_THEME_TOKEN_SOURCE,
  theme_tokens_light: themeTokensToPub(doc.theme_tokens_light),
  theme_tokens_dark: themeTokensToPub(doc.theme_tokens_dark),
  ...colorThemesToPub(doc),
  home_host_cta_image_url: doc.home_host_cta_image_url ?? "",
  home_discover_card_image_url: doc.home_discover_card_image_url ?? "",
  pod_shop_slider: (doc.pod_shop_slider ?? []).map((m: any) => ({
    url: m.url,
    type: m.type,
    order: m.order,
    heading: m.heading,
    subheading: m.subheading,
    cta_label: m.cta_label,
    cta_url: m.cta_url,
  })),
  occasional_icons: (doc.occasional_icons ?? []).map((o: any) => ({
    slug: o.slug,
    label: o.label,
    starts_at: o.starts_at.toISOString(),
    ends_at: o.ends_at.toISOString(),
    icon_url: o.icon_url,
    fallback_icon: o.fallback_icon || "occasion",
    is_active: o.is_active !== false,
    sort_order: o.sort_order,
  })),
  updated_at: doc.updated_at.toISOString(),
});

/** Default Play Store URL when the admin hasn't set an explicit one. */
const DEFAULT_ANDROID_STORE_URL = "https://play.google.com/store/apps/details?id=com.duncit.mobile";

const DEFAULT_FLAGS: {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
}[] = [
  // Groups first, so every child's group row exists by the time it is seeded.
  ...GROUP_FLAGS,
  {
    key: "public_signup",
    name: "Public Signup",
    description: "Allow new users to register from the web app.",
    enabled: true,
  },
  {
    key: "venue_booking",
    name: "Venue Booking",
    description: "Enable venue booking flow.",
    enabled: true,
  },
  {
    key: "pod_creation",
    name: "Pod Creation",
    description: "Allow hosts to create pods.",
    enabled: true,
  },
  {
    key: "maintenance_mode",
    name: "Maintenance Mode",
    description: "Show maintenance banner across apps.",
    enabled: false,
  },
  {
    key: "legal_sign_draw",
    name: "Contract Signing — Draw",
    description: "Allow signing a contract by drawing the signature.",
    enabled: true,
  },
  {
    key: "legal_sign_type",
    name: "Contract Signing — Type",
    description: "Allow signing a contract by typing the signature.",
    enabled: true,
  },
  {
    key: "legal_sign_upload",
    name: "Contract Signing — Upload",
    description: "Allow signing a contract by uploading a signature image.",
    enabled: true,
  },
  {
    key: "pod_plans_section",
    name: "Pod Plans Section",
    description: "Show the Pod Plans nav entry in the mobile web app.",
    enabled: false,
  },
  {
    // The one system kill switch for e-commerce. Off, and the server refuses
    // every product operation as well — hiding a button is never the only thing
    // holding the line. Seeded OFF: a fresh install ships without a shop.
    key: "is_product_visible",
    name: "Product Features Visible",
    description:
      "Show every product feature — the Pod Shop on a pod, the cart, the catalogue, the Create-a-Pod products step, brand and ShipRocket pickup address registration, product orders and the E-commerce studio — across the apps and the portals. Off, and product operations are refused server-side too.",
    enabled: false,
  },
  {
    // Seeded OFF: the Gig Jobs app always offers Report; this opens it here too.
    key: "gig_reports",
    name: "Report a Gig",
    description:
      "Show Report on a gig's page in the mobile app and mobile web, which files it with Legal. The Gig Jobs app always shows it.",
    enabled: false,
  },
  {
    key: "leaderboard",
    name: "Leaderboard",
    description:
      "Show the Leaderboard section (boards, points and rewards) in the mobile app and mobile web sidebar.",
    enabled: false,
  },
  {
    // Seeded OFF so a deploy never exposes the assistant before it is
    // configured. Off, and the server refuses new Ask Duncit turns too
    // (askDuncit.context unavailableReason) — the menu row is not the only gate.
    key: "ask_duncit",
    name: "Ask Duncit",
    description:
      "Show Ask Duncit, the role-based AI assistant, in the mobile app and mobile web sidebar. Off, and new Ask Duncit messages are refused server-side.",
    enabled: false,
  },
  {
    // Seeded ON: the tiers ship as "coming soon" with every CTA disabled, so
    // showing the page costs nothing — this flag is the switch to pull it back.
    key: "membership",
    name: "Membership",
    description:
      "Show the Membership section (tier pricing, comparison table and the notify-me form) in the mobile app and mobile web sidebar.",
    enabled: true,
  },
  {
    key: "tour_guide",
    name: "Tour Guide",
    description:
      "Show the guided walkthroughs in the mobile app and mobile web — the Tour Guide row in the profile menu and the tour overlay itself.",
    enabled: false,
  },
  {
    key: "gift_cards",
    name: "Gift Cards",
    description:
      "Show the Gift Cards section (buy a themed card, redeem a code into Duncit Coins) in the mobile app and mobile web sidebar, and allow purchases.",
    enabled: false,
  },
  {
    key: "auto_pods",
    name: "Auto Pods",
    description:
      "Show the Auto Pod sections (a venue accepts an admin-written pod, then a host and a club admin enrol) in the mobile app, mobile web, the Partners portal and Admin.",
    enabled: false,
  },
  {
    // Seeded ON so enabling this feature changes nothing for users already on
    // the current build — turning it OFF is the deliberate act.
    key: "force_app_update",
    name: "Force App Update",
    description:
      "Show the blocking App Update screen in the Android and iOS apps when the installed build is behind the latest published version. Turn off and an outdated build keeps working — nobody is forced to update.",
    enabled: true,
  },
  {
    // Seeded OFF: `app_latest_version` is auto-synced on every deploy, so the
    // soft nudge is turned on by an operator once the stores carry the release.
    key: "small_update_app_section",
    name: "Small Update App Section",
    description:
      "Show a small, dismissible Update App card above the bottom navigation in the Android and iOS apps when a newer release (major or minor version) is out. Update opens the store listing; closing it hides the card until the next release. It never blocks the app.",
    enabled: false,
  },
  {
    // Seeded OFF: the switcher stays hidden until an operator turns it on. A
    // saved locale still applies everywhere (emails, the catalogue swap) — the
    // flag hides the control, it does not undo the choice.
    key: "language_preference",
    name: "Language Preference",
    description:
      "Show the Language preference (the language switcher) on the mobile app and mobile web account page, and on every portal's profile page and taskbar clock tray.",
    enabled: false,
  },
  {
    // Seeded OFF so turning it on is the deliberate act — it needs the MSG91
    // widget in Tech → Environment first, or every code is the test code.
    key: PHONE_OTP_FLAG,
    name: "Phone Number OTP Verification",
    description:
      "Prove the mobile number with an SMS code (sent through MSG91) when someone adds or changes it in the mobile app and mobile web. Off, the number is saved as typed and stored unverified. The WhatsApp number is not affected.",
    enabled: false,
  },
  ...STUDIO_APP_FLAGS,
  ...STUDIO_OPTION_FLAGS,
  ...SUPPORT_FLAGS,
  ...ONBOARDING_FLAGS,
  ...VENUE_SMART_FLAGS,
];

type AppSettingsUpdateInput = {
  jwt_expires_in?: string | null;
  jwt_no_expiry?: boolean;
  date_format?: string;
  time_format?: string;
  time_zone?: string;
  time_source?: string;
  custom_time?: string | null;
  min_signup_age?: number;
  draft_retention_days?: number;
  max_backout_attempts?: number;
  max_free_spot_cancellations?: number;
  venue_cancel_health_penalty?: number;
  attendance_otp_required?: boolean;
  pod_cancel_refund_hold?: boolean;
  pod_complete_timeout_hours?: number;
  pod_complete_reminder_hours?: number;
  pod_reminder_lead_hours?: number;
  venue_slot_reminder_lead_hours?: number;
  pod_feedback_delay_hours?: number;
  pod_sameday_reminder_hours?: number;
  checkout_nudge_minutes?: number;
  pod_auto_cancel_enabled?: boolean;
  pod_auto_cancel_lead_hours?: number;
  pod_cancel_risk_window_hours?: number;
  pod_cancel_risk_alert_hours?: number;
  auto_pod_slot_window_days?: number;
  happening_nearby_days?: number;
  pod_chat_retention_hours?: number;
  club_chat_retention_days?: number;
  auto_pod_venue_expiry_hours?: number;
  auto_pod_assignment_expiry_hours?: number;
  auto_pod_cancel_health_penalty?: number;
  venue_change_request_health_penalty?: number;
  host_change_request_health_penalty?: number;
  club_admin_change_request_health_penalty?: number;
  venue_offer_min_guests_default?: number;
  venue_offer_response_hours_default?: number;
  venue_offer_max_counters?: number;
  venue_request_reminder_minutes?: number;
  venue_request_urgent_minutes?: number;
  pod_min_advance_days?: number;
  pod_booking_cutoff_hours?: number;
  host_inactivity_days?: number;
  host_monthly_pod_target?: number;
  host_engagement_statuses?: HostEngagementStatusInput[] | null;
  host_performance_notify_enabled?: boolean;
  host_performance_notify_day?: number;
  host_performance_notify_hosts?: boolean;
  host_performance_notify_club_admins?: boolean;
  host_underperform_threshold_pct?: number;
};

/** Fields copied to the update as-is when the caller supplied them. */
const APP_SETTING_PASSTHROUGH_FIELDS = [
  "jwt_no_expiry",
  "jwt_expires_in",
  "date_format",
  "time_format",
  "time_zone",
  "time_source",
  "attendance_otp_required",
  "pod_cancel_refund_hold",
  "pod_auto_cancel_enabled",
  ...HOST_ENGAGEMENT_BOOLEAN_FIELDS,
] as const;

/** Saving an anchor stamps the server clock beside it, so every device can
 * advance the custom clock by the same elapsed amount. */
const customTimeUpdate = (raw: string | null) => {
  const anchor = raw ? new Date(raw) : null;
  const valid = anchor && !Number.isNaN(anchor.getTime()) ? anchor : null;
  return { custom_time: valid, custom_time_set_at: valid ? new Date() : null };
};

/** Fields run through their own clamp when the caller supplied them, in update order. */
const APP_SETTING_CLEANED_FIELDS: ReadonlyArray<
  readonly [keyof AppSettingsUpdateInput, (value: unknown) => unknown]
> = [
  ["min_signup_age", cleanMinSignupAge],
  ["draft_retention_days", cleanRetentionDays],
  ["max_backout_attempts", cleanMaxBackoutAttempts],
  ["max_free_spot_cancellations", cleanMaxFreeSpotCancellations],
  ["venue_cancel_health_penalty", cleanVenueCancelHealthPenalty],
  ["pod_complete_timeout_hours", cleanPodCompleteTimeoutHours],
  ["pod_complete_reminder_hours", cleanPodCompleteReminderHours],
  ["pod_reminder_lead_hours", cleanPodReminderLeadHours],
  ["venue_slot_reminder_lead_hours", cleanVenueSlotReminderLeadHours],
  ["pod_feedback_delay_hours", cleanPodFeedbackDelayHours],
  ["pod_sameday_reminder_hours", cleanPodSamedayReminderHours],
  ["checkout_nudge_minutes", cleanCheckoutNudgeMinutes],
  ["pod_auto_cancel_lead_hours", cleanPodAutoCancelLeadHours],
  ["pod_cancel_risk_window_hours", cleanPodCancelRiskWindowHours],
  ["pod_cancel_risk_alert_hours", cleanPodCancelRiskAlertHours],
  ["auto_pod_slot_window_days", cleanAutoPodSlotWindowDays],
  ["happening_nearby_days", cleanHappeningNearbyDays],
  ["pod_chat_retention_hours", cleanPodChatRetentionHours],
  ["club_chat_retention_days", cleanClubChatRetentionDays],
  ["auto_pod_venue_expiry_hours", cleanAutoPodVenueExpiryHours],
  ["auto_pod_assignment_expiry_hours", cleanAutoPodAssignmentExpiryHours],
  ["auto_pod_cancel_health_penalty", cleanAutoPodCancelHealthPenalty],
  ["venue_change_request_health_penalty", cleanChangeRequestHealthPenalty],
  ["host_change_request_health_penalty", cleanChangeRequestHealthPenalty],
  ["club_admin_change_request_health_penalty", cleanChangeRequestHealthPenalty],
  ["venue_offer_min_guests_default", cleanVenueOfferMinGuests],
  ["venue_offer_response_hours_default", cleanVenueOfferResponseHours],
  ["venue_offer_max_counters", cleanVenueOfferMaxCounters],
  ["venue_request_reminder_minutes", cleanVenueRequestReminderMinutes],
  ["venue_request_urgent_minutes", cleanVenueRequestUrgentMinutes],
  ["pod_min_advance_days", cleanPodMinAdvanceDays],
  ["pod_booking_cutoff_hours", cleanPodBookingCutoffHours],
  ...HOST_ENGAGEMENT_CLEANED_FIELDS,
];

const buildAppSettingsUpdate = (input: AppSettingsUpdateInput) => {
  const update: any = {};
  for (const field of APP_SETTING_PASSTHROUGH_FIELDS) {
    if (input[field] !== undefined) update[field] = input[field];
  }
  if (input.custom_time !== undefined)
    Object.assign(update, customTimeUpdate(input.custom_time));
  for (const [field, clean] of APP_SETTING_CLEANED_FIELDS) {
    if (input[field] !== undefined) update[field] = clean(input[field]);
  }
  return update;
};

export const settingsService = {
  async getAppSettings() {
    let doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    if (!doc) doc = await AppSettingsModel.create({ singleton_key: "app" });
    return toAppPub(doc);
  },

  async getPublicAppSettings() {
    let doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    if (!doc) doc = await AppSettingsModel.create({ singleton_key: "app" });
    return {
      date_format: doc.date_format ?? "dd MMM yyyy",
      time_format: doc.time_format ?? "hh:mm a",
      time_zone: doc.time_zone ?? DEFAULT_REOPEN_ZONE,
      time_source: doc.time_source ?? "SERVER",
      custom_time: doc.custom_time?.toISOString?.() ?? null,
      custom_time_set_at: doc.custom_time_set_at?.toISOString?.() ?? null,
      // Stamped per response so clients keep the server clock ticking.
      server_time: new Date().toISOString(),
      min_signup_age: doc.min_signup_age ?? DEFAULT_MIN_SIGNUP_AGE,
      draft_retention_days: doc.draft_retention_days ?? DEFAULT_DRAFT_RETENTION_DAYS,
      max_backout_attempts: doc.max_backout_attempts ?? DEFAULT_MAX_BACKOUT_ATTEMPTS,
      venue_cancel_health_penalty:
        doc.venue_cancel_health_penalty ?? DEFAULT_VENUE_CANCEL_HEALTH_PENALTY,
      attendance_otp_required:
        doc.attendance_otp_required ?? DEFAULT_ATTENDANCE_OTP_REQUIRED,
      pod_complete_timeout_hours: cleanPodCompleteTimeoutHours(doc.pod_complete_timeout_hours),
      happening_nearby_days: cleanHappeningNearbyDays(doc.happening_nearby_days),
    };
  },

  /**
   * The complete-pod window: how long after a pod ends its host may still
   * settle it, and when they are nudged about it.
   *
   * Read as a pair because they are one rule stated twice — the reminder only
   * means anything relative to the deadline it is warning about — and because
   * the attendance board and the WhatsApp sweep would otherwise each make their
   * own round trip for half of it.
   */
  /** The platform's venue booking offer defaults — what a venue that set none of its own uses. */
  async getVenueOfferDefaults(): Promise<{ min_guests: number; response_hours: number }> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" })
      .select("venue_offer_min_guests_default venue_offer_response_hours_default")
      .lean();
    return {
      min_guests: cleanVenueOfferMinGuests(doc?.venue_offer_min_guests_default),
      response_hours: cleanVenueOfferResponseHours(doc?.venue_offer_response_hours_default),
    };
  },

  /** Counter offers each side of a venue booking may make — half the platform's total (Pod Settings). */
  async getVenueOfferCountersPerSide(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" }).select("venue_offer_max_counters").lean();
    return cleanVenueOfferMaxCounters(doc?.venue_offer_max_counters) / 2;
  },

  /** How often an unanswered booking request is reminded, and when its countdown turns red. */
  async getVenueRequestPushSettings(): Promise<{ reminder_minutes: number; urgent_minutes: number }> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" })
      .select("venue_request_reminder_minutes venue_request_urgent_minutes")
      .lean();
    return {
      reminder_minutes: cleanVenueRequestReminderMinutes(doc?.venue_request_reminder_minutes),
      urgent_minutes: cleanVenueRequestUrgentMinutes(doc?.venue_request_urgent_minutes),
    };
  },

  /** The platform's Minimum Advance Days for Pod Creation (Pod Settings) — what a host with no override of their own gets. */
  async getPodMinAdvanceDays(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" }).select("pod_min_advance_days").lean();
    return cleanPodMinAdvanceDays(doc?.pod_min_advance_days);
  },

  /** Booking cutoff hours (Pod Settings): when a venue-booked pod's paid guests are counted against its minimum. */
  async getPodBookingCutoffHours(): Promise<number> {
    return (await this.getPodBookingCutoffPolicy()).hours;
  },

  /** The booking cutoff with where it came from and which save of Pod Settings it is — read fresh every call, never cached. */
  async getPodBookingCutoffPolicy(): Promise<PodBookingCutoffPolicy> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" }).select("pod_booking_cutoff_hours updated_at").lean();
    const stored = doc?.pod_booking_cutoff_hours;
    return {
      hours: cleanPodBookingCutoffHours(stored),
      source: stored === null || stored === undefined ? "DEFAULT" : "APP_SETTINGS",
      version: doc?.updated_at ? new Date(doc.updated_at).toISOString() : null,
    };
  },

  /** ₹1 bank checks one person may start in 24 hours (Account verification). */
  async getBankVerificationDailyAttempts(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" }).select("bank_verification_daily_attempts").lean();
    return cleanBankVerificationDailyAttempts(doc?.bank_verification_daily_attempts);
  },

  /** Everything Club Admin host engagement reads from Pod Settings, clamped — one read for the whole group. */
  async getHostEngagementSettings(): Promise<HostEngagementSettings> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" })
      .select(
        "host_inactivity_days host_monthly_pod_target host_engagement_statuses host_performance_notify_enabled host_performance_notify_day host_performance_notify_hosts host_performance_notify_club_admins host_underperform_threshold_pct",
      )
      .lean();
    return hostEngagementSettingsOf(doc as Record<string, unknown> | null);
  },

  async getPodCompletionSettings(): Promise<{ timeout_hours: number; reminder_hours: number }> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return {
      timeout_hours: cleanPodCompleteTimeoutHours(doc?.pod_complete_timeout_hours),
      reminder_hours: cleanPodCompleteReminderHours(doc?.pod_complete_reminder_hours),
    };
  },

  /**
   * Every clock the WhatsApp/email reminder sweeps run on, in ONE read.
   *
   * The sweeps fire five scenarios off four settings, and they used to hold
   * three of them as constants in the scheduler while the shipped email copy
   * told the admin the window was theirs to set. Returned together because a
   * single tick needs all of them, and because the complete-pod nudge has to
   * quote the same deadline `attendanceLock` enforces — two reads are two
   * chances for them to disagree.
   */
  /** Minutes an unpaid pod checkout waits for its one nudge; 0 is off. */
  async getCheckoutNudgeMinutes(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" }).select("checkout_nudge_minutes").lean();
    return cleanCheckoutNudgeMinutes(doc?.checkout_nudge_minutes);
  },

  async getReminderSweepSettings(): Promise<{
    pod_reminder_lead_hours: number;
    venue_slot_reminder_lead_hours: number;
    pod_feedback_delay_hours: number;
    pod_sameday_reminder_hours: number;
    complete_reminder_hours: number;
    complete_timeout_hours: number;
  }> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return {
      pod_reminder_lead_hours: cleanPodReminderLeadHours(doc?.pod_reminder_lead_hours),
      venue_slot_reminder_lead_hours: cleanVenueSlotReminderLeadHours(
        doc?.venue_slot_reminder_lead_hours,
      ),
      pod_feedback_delay_hours: cleanPodFeedbackDelayHours(doc?.pod_feedback_delay_hours),
      pod_sameday_reminder_hours: cleanPodSamedayReminderHours(doc?.pod_sameday_reminder_hours),
      complete_reminder_hours: cleanPodCompleteReminderHours(doc?.pod_complete_reminder_hours),
      complete_timeout_hours: cleanPodCompleteTimeoutHours(doc?.pod_complete_timeout_hours),
    };
  },

  /** Clamped minimum joining age (1–120, default 18) — the age gate every DOB
   * input on every surface is validated against. */
  async getMinSignupAge(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return cleanMinSignupAge(doc?.min_signup_age);
  },

  /** Clamped max-backout-attempts setting for the backout flow (min 1, default 3). */
  async getMaxBackoutAttempts(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return cleanMaxBackoutAttempts(doc?.max_backout_attempts);
  },

  /** Clamped max free-pod spot cancellations per member per pod (min 1, default 5). */
  async getMaxFreeSpotCancellations(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return cleanMaxFreeSpotCancellations(doc?.max_free_spot_cancellations);
  },

  /** Clamped Account Health penalty (0–100, default 5) charged to a venue when
   * its owner cancels a pod booked there. */
  async getVenueCancelHealthPenalty(): Promise<number> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return cleanVenueCancelHealthPenalty(doc?.venue_cancel_health_penalty);
  },

  /**
   * The three Request Change deductions (0–10 each, default 5), read together.
   *
   * One round trip rather than three: a request only ever charges ONE of them,
   * but the studio cards state all three before anybody taps, and the
   * autoPodService.windows() batch is the precedent for reading a related set
   * in one go.
   */
  async getChangeRequestHealthPenalties(): Promise<{
    VENUE: number;
    HOST: number;
    CLUB_ADMIN: number;
  }> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return {
      VENUE: cleanChangeRequestHealthPenalty(doc?.venue_change_request_health_penalty),
      HOST: cleanChangeRequestHealthPenalty(doc?.host_change_request_health_penalty),
      CLUB_ADMIN: cleanChangeRequestHealthPenalty(
        doc?.club_admin_change_request_health_penalty,
      ),
    };
  },

  /** Whether a cancellation holds its refunds until the pod's start (default
   * off). Read on every cancellation and by the release sweep, so it is a
   * single boolean rather than a bundle. */
  async getPodCancelRefundHold(): Promise<boolean> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return doc?.pod_cancel_refund_hold ?? DEFAULT_POD_CANCEL_REFUND_HOLD;
  },

  /** The auto-cancel sweep's knobs: whether it acts at all (default off), how
   * many hours before a pod's start the finance check runs (default 24), how
   * far ahead a pod is watched for the risk of it (default 72) and how often
   * its host and club admins are re-alerted while at risk (default 4). Read
   * as one bundle because the risk sweep and the cancel sweep are one loop. */
  async getPodAutoCancelSettings(): Promise<{
    enabled: boolean;
    lead_hours: number;
    risk_window_hours: number;
    risk_alert_hours: number;
  }> {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    return {
      enabled: doc?.pod_auto_cancel_enabled ?? DEFAULT_POD_AUTO_CANCEL_ENABLED,
      lead_hours: cleanPodAutoCancelLeadHours(doc?.pod_auto_cancel_lead_hours),
      risk_window_hours: cleanPodCancelRiskWindowHours(doc?.pod_cancel_risk_window_hours),
      risk_alert_hours: cleanPodCancelRiskAlertHours(doc?.pod_cancel_risk_alert_hours),
    };
  },

  // The Duncit Coin earn rate used to be read here. It is a coin payout rule
  // now, alongside the others, in coinSettingsService (Loyalty > Duncit Coin >
  // Coin Settings) — and split in two, since a pod join and a shop order earn at
  // their own rates.

  /**
   * Public, non-secret client config the web/native apps need before login
   * (Google OAuth client id, Maps key, and the Sign in with Apple identifiers).
   * Sourced from the Tech portal's GOOGLE_OAUTH / GOOGLE_MAPS / APPLE_SIGNIN env
   * categories so nothing is hardcoded in the frontends. Every value is
   * inherently public (already exposed to browsers) — the Apple key never is.
   */
  async getPublicClientConfig() {
    const [
      googleClientId,
      googleAndroidClientId,
      googleIosClientId,
      googleMapsApiKey,
      appleBundleId,
      appleServicesId,
      appleWebRedirectUri,
      appleTeamId,
      truecallerAndroidClientId,
      truecallerAppKey,
      truecallerIosAppLink,
      truecallerPartnerName,
      appLinksSha256,
      remotionLicenseKey,
      crmDemoServerUrl,
      googleServicesJson,
      { serverUrl, partnersUrl },
    ] = await Promise.all([
      getRuntimeEnvValue("GOOGLE_CLIENT_ID"),
      getRuntimeEnvValue("GOOGLE_ANDROID_CLIENT_ID"),
      getRuntimeEnvValue("GOOGLE_IOS_CLIENT_ID"),
      getRuntimeEnvValue("GOOGLE_MAP_API"),
      getRuntimeEnvValue("APPLE_BUNDLE_ID"),
      getRuntimeEnvValue("APPLE_SERVICES_ID"),
      getRuntimeEnvValue("APPLE_WEB_REDIRECT_URI"),
      getRuntimeEnvValue("APPLE_TEAM_ID"),
      getRuntimeEnvValue("TRUECALLER_ANDROID_CLIENT_ID"),
      getRuntimeEnvValue("TRUECALLER_APP_KEY"),
      getRuntimeEnvValue("TRUECALLER_IOS_APP_LINK"),
      getRuntimeEnvValue("TRUECALLER_PARTNER_NAME"),
      getRuntimeEnvValue("GOOGLE_PLAY_APP_LINKS_SHA256"),
      getRuntimeEnvValue("REMOTION_LICENSE_KEY"),
      getRuntimeEnvValue("CRM_DEMO_SERVER_URL"),
      getRuntimeEnvValue("FIREBASE_ANDROID_GOOGLE_SERVICES_JSON"),
      getUrlConfigs(),
    ]);
    return {
      // A pasted `https://…` is not an id — Google answers it with invalid_client.
      google_client_id: cleanGoogleClientId(googleClientId),
      google_android_client_id: cleanGoogleClientId(googleAndroidClientId),
      google_ios_client_id: cleanGoogleClientId(googleIosClientId),
      google_maps_api_key: googleMapsApiKey,
      apple_bundle_id: appleBundleId.trim(),
      apple_services_id: appleServicesId.trim(),
      apple_web_redirect_uri: appleWebRedirectUri.trim(),
      apple_relay_url: `${trimTrailingSlash(serverUrl)}/apple/callback`,
      // Public by nature: it prefixes the app id in apple-app-site-association.
      apple_team_id: appleTeamId.trim(),
      truecaller_android_client_id: truecallerAndroidClientId.trim(),
      truecaller_app_key: truecallerAppKey.trim(),
      truecaller_ios_app_link: truecallerIosAppLink.trim(),
      truecaller_partner_name: truecallerPartnerName.trim(),
      // Public by nature: mWeb serves them in /.well-known/assetlinks.json.
      android_app_links_sha256: appLinksSha256.trim(),
      // Public by design: Remotion takes the licence key in client code.
      remotion_license_key: remotionLicenseKey.trim(),
      crm_demo_server_url: trimTrailingSlash(crmDemoServerUrl.trim()),
      // Public by nature: every "open in the Partner app" link the apps draw.
      partners_url: trimTrailingSlash(partnersUrl),
      // Public by nature: it ships inside every Android APK.
      firebase_google_services_json: publicGoogleServicesJson(googleServicesJson),
    };
  },

  async updateAppSettings(input: AppSettingsUpdateInput) {
    const update = buildAppSettingsUpdate(input);
    // The status list merges onto what is stored (keys are permanent), so it
    // needs the stored list — read only when the caller sent one.
    if (input.host_engagement_statuses) {
      const current = await AppSettingsModel.findOne({ singleton_key: "app" }).select("host_engagement_statuses").lean();
      update.host_engagement_statuses = mergeHostEngagementStatuses(
        input.host_engagement_statuses,
        readHostEngagementStatuses(current?.host_engagement_statuses),
      );
    }
    const doc = await AppSettingsModel.findOneAndUpdate(
      { singleton_key: "app" },
      { $set: update },
      { new: true, upsert: true },
    );
    // Every printed time, and the reopen-window day boundaries, follow the
    // zone and patterns just saved.
    setAppTimeSettings(doc);
    if (input.pod_booking_cutoff_hours !== undefined) await resyncCutoffsAfterSave(doc.pod_booking_cutoff_hours);
    return toAppPub(doc);
  },

  /**
   * Refresh process-level caches that derive from app settings — the zone and
   * patterns every printed time is read in, which the support reopen window
   * shares. Called once on boot after the singleton is seeded.
   */
  async refreshDerivedCaches() {
    const doc = await AppSettingsModel.findOne({ singleton_key: "app" });
    setAppTimeSettings({
      time_zone: doc?.time_zone ?? null,
      date_format: doc?.date_format ?? null,
      time_format: doc?.time_format ?? null,
    });
  },

  async listFlags() {
    const all = await FeatureFlagModel.find().sort({ key: 1 });
    return all.map(toFlagPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the featureFlagsTable query. */
  async flagsTable(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery(
      FeatureFlagModel,
      {},
      input,
      FEATURE_FLAG_TABLE_CONFIG,
    );
    return { rows: docs.map(toFlagPub), total, page, page_size };
  },

  async getFlag(key: string) {
    const f = await FeatureFlagModel.findOne({ key: key.toLowerCase() });
    return toFlagPub(f);
  },

  /**
   * What the apps read. `enabled` is the EFFECTIVE state (own AND group), so
   * an app build that predates groups still hides a feature whose group is
   * off without knowing groups exist.
   */
  async listPublicFlags() {
    const all = await FeatureFlagModel.find({}, { key: 1, enabled: 1, parent_key: 1 })
      .sort({ key: 1 })
      .lean();
    const effective = effectiveStates(all);
    return all.map((d) => ({
      key: d.key,
      enabled: effective.get(d.key) === true,
      parent_key: d.parent_key ?? null,
    }));
  },

  async createFlag(input: {
    key: string;
    name: string;
    description?: string;
    enabled?: boolean;
    parent_key?: string | null;
  }) {
    const key = input.key.toLowerCase().trim();
    const exists = await FeatureFlagModel.findOne({ key });
    if (exists)
      throw new GraphQLError("Flag key exists", {
        extensions: { code: "CONFLICT" },
      });
    const parent_key = (await checkParentKey(key, input.parent_key)) ?? null;
    const created = await FeatureFlagModel.create({
      key,
      name: input.name,
      description: input.description ?? "",
      enabled: !!input.enabled,
      parent_key,
    });
    invalidateFeatureFlagCache();
    return toFlagPub(created);
  },

  async updateFlag(
    id: string,
    input: { name?: string; description?: string; enabled?: boolean; parent_key?: string | null },
  ) {
    const { parent_key: wantedParent, ...rest } = input;
    const current = await FeatureFlagModel.findById(id, { key: 1, is_system: 1, parent_key: 1 }).lean();
    if (!current) notFound("FeatureFlag");
    const parent_key = await checkParentKey(current.key, wantedParent);
    // A system flag's group comes from the catalogue and is re-applied on
    // every boot, so a change here would silently revert: refuse it instead.
    if (parent_key !== undefined && current.is_system && parent_key !== (current.parent_key ?? null)) {
      throw new GraphQLError("A system flag's group is fixed by the platform.", {
        extensions: { code: "BAD_USER_INPUT", field: "parent_key" },
      });
    }
    const patch = parent_key === undefined ? rest : { ...rest, parent_key };
    const updated = await FeatureFlagModel.findByIdAndUpdate(id, patch, {
      new: true,
    });
    if (!updated) notFound("FeatureFlag");
    invalidateFeatureFlagCache();
    return toFlagPub(updated);
  },

  async setFlagEnabled(id: string, enabled: boolean) {
    const updated = await FeatureFlagModel.findByIdAndUpdate(
      id,
      { enabled },
      { new: true },
    );
    if (!updated) notFound("FeatureFlag");
    invalidateFeatureFlagCache();
    return toFlagPub(updated);
  },

  /**
   * Restore flags from an exported file. Matching is on key because an export
   * exists to be carried between environments, where the ids of the machine it
   * came from mean nothing.
   *
   * A key this server already has is updated in place — including a system
   * flag, whose key is seeded on boot and whose enabled state is exactly what
   * an operator is moving.
   */
  async importFlags(
    flags: Array<{
      key: string;
      name: string;
      description?: string | null;
      enabled?: boolean | null;
      parent_key?: string | null;
    }>,
  ) {
    const created: string[] = [];
    const updated: string[] = [];
    const skipped: string[] = [];

    for (const flag of flags) {
      const key = flag.key.toLowerCase().trim();
      const name = flag.name.trim();
      if (!key || !name) {
        skipped.push(flag.key || "(no key)");
        continue;
      }
      const existing = await FeatureFlagModel.findOne({ key });
      const input = {
        name,
        description: flag.description ?? "",
        enabled: !!flag.enabled,
        // A system flag keeps the group the platform gives it, and a file
        // that says nothing about groups (taken before them) moves nothing.
        ...(existing?.is_system || flag.parent_key === undefined ? {} : { parent_key: flag.parent_key }),
      };
      if (existing) {
        await this.updateFlag(existing.id, input);
        updated.push(key);
      } else {
        await this.createFlag({ ...input, key });
        created.push(key);
      }
    }

    return { created, updated, skipped };
  },

  async deleteFlag(id: string) {
    const f = await FeatureFlagModel.findById(id);
    if (!f) notFound("FeatureFlag");
    if (f.is_system) {
      throw new GraphQLError("System flag cannot be deleted", {
        extensions: { code: "FORBIDDEN" },
      });
    }
    await assertNoChildren(f.key);
    await f.deleteOne();
    invalidateFeatureFlagCache();
    return true;
  },

  async getBranding() {
    let doc = await BrandingModel.findOne({ singleton_key: "branding" });
    if (!doc) doc = await BrandingModel.create({ singleton_key: "branding" });
    return brandingToPub(doc);
  },

  /** Public app-version info for the mobile force-update gate. */
  async getAppVersionInfo() {
    const b = await this.getBranding();
    return {
      latest_version: b.app_latest_version,
      // Never falls back to app_latest_version: that is auto-synced on every
      // deploy, so defaulting to it would re-create the very lockout this
      // field exists to prevent. Blank blocks nobody.
      min_supported_version: b.app_min_supported_version,
      android_store_url: b.android_app_url || DEFAULT_ANDROID_STORE_URL,
      ios_store_url: b.ios_app_url,
    };
  },

  /**
   * Sync the DB's latest app version from the APP_VERSION env (set by the
   * deploy workflow from app/mobile-app/app.json) on every boot — this is how
   * "the version updates in the database on every push". No-op when the env is
   * unset or already matches, so it is safe to run each boot.
   */
  async applyEnvVersion() {
    const version = (process.env.APP_VERSION ?? "").trim();
    if (!version) return;
    await BrandingModel.updateOne(
      { singleton_key: "branding" },
      { $set: { app_latest_version: version } },
      { upsert: true },
    );
  },

  async updateBranding(
    input: Partial<Record<BrandingField, string>> & {
      home_all_vibe_icon_layout?: {
        position?: string | null;
        width?: number | null;
        height?: number | null;
      } | null;
      home_show_all_vibe_categories?: boolean;
      login_background_image_enabled?: boolean;
      login_background_video_enabled?: boolean;
      launch_media?: LaunchMediaInput | null;
      theme_token_source?: string;
      theme_tokens_light?: ThemeTokensInput | null;
      theme_tokens_dark?: ThemeTokensInput | null;
    } & ColorThemeInput,
  ) {
    const update: any = {};
    for (const k of BRANDING_FIELDS) {
      if (input[k] !== undefined) update[k] = input[k];
    }
    assertLegalUrl("Terms & Conditions URL", input.terms_url);
    assertLegalUrl("Privacy Policy URL", input.privacy_url);
    // The "All" tab icon layout is an object, not a plain string field — normalise
    // it (default position, clamp size) before storing; null clears it.
    if (input.home_all_vibe_icon_layout !== undefined) {
      update.home_all_vibe_icon_layout = normalizeVibeIconLayout(input.home_all_vibe_icon_layout);
    }
    // Boolean toggle can't ride the string-typed BRANDING_FIELDS loop.
    if (input.home_show_all_vibe_categories !== undefined) {
      update.home_show_all_vibe_categories = !!input.home_show_all_vibe_categories;
    }
    // Same reason: the two login-backdrop switches are Booleans, and a URL
    // saved without its switch would be an asset that never draws.
    if (input.login_background_image_enabled !== undefined) {
      update.login_background_image_enabled = !!input.login_background_image_enabled;
    }
    if (input.login_background_video_enabled !== undefined) {
      update.login_background_video_enabled = !!input.login_background_video_enabled;
    }
    // The launch page media is one object, replaced whole; null clears every field.
    if (input.launch_media !== undefined) {
      update.launch_media = launchMediaOf(
        await validate<LaunchMediaInput>(launchMediaSchema, input.launch_media ?? {}),
      );
    }
    Object.assign(update, themeTokenUpdate(input), colorThemeUpdate(input));
    const doc = await BrandingModel.findOneAndUpdate(
      { singleton_key: "branding" },
      { $set: update },
      { new: true, upsert: true },
    );
    return brandingToPub(doc);
  },

  /** Replace the global Pod Shop slider media (products portal). Normalises the
   * media type and backfills the display order from array position. */
  async updatePodShopSlider(
    input: {
      url: string;
      type?: string;
      order?: number;
      heading?: string | null;
      subheading?: string | null;
      cta_label?: string | null;
      cta_url?: string | null;
    }[],
  ) {
    const media = input.map((m, i) => ({
      url: m.url,
      type: m.type === "VIDEO" ? "VIDEO" : "IMAGE",
      order: m.order ?? i,
      heading: (m.heading ?? "").trim(),
      subheading: (m.subheading ?? "").trim(),
      cta_label: (m.cta_label ?? "").trim(),
      cta_url: (m.cta_url ?? "").trim(),
    }));
    for (const m of media) {
      assertLegalUrl("Slide media", m.url);
      assertSlideCtaUrl(m.cta_url);
    }
    const doc = await BrandingModel.findOneAndUpdate(
      { singleton_key: "branding" },
      { $set: { pod_shop_slider: media } },
      { new: true, upsert: true },
    );
    return brandingToPub(doc).pod_shop_slider;
  },

  /** Replace the festive icon windows (admin Branding). Rows with an unusable
   * slug or date range are dropped rather than stored half-formed. */
  async updateOccasionalIcons(
    input: {
      slug: string;
      label?: string | null;
      starts_at: string;
      ends_at: string;
      icon_url?: string | null;
      fallback_icon?: string | null;
      is_active?: boolean | null;
      sort_order?: number | null;
    }[],
  ) {
    const rows = input
      .map((o, i) => ({
        slug: o.slug.trim().toLowerCase(),
        label: (o.label ?? "").trim(),
        starts_at: new Date(o.starts_at),
        ends_at: new Date(o.ends_at),
        icon_url: (o.icon_url ?? "").trim(),
        // Stored as-is: the canonical name list lives in @duncit/fallback-icons,
        // which the server cannot import, and a second copy here would drift. The
        // admin Select constrains the choice; clients resolve an unknown name to
        // their own default rather than rendering nothing.
        fallback_icon: (o.fallback_icon ?? "").trim().toLowerCase(),
        is_active: o.is_active !== false,
        sort_order: o.sort_order ?? i,
      }))
      .filter(
        (o) =>
          o.slug !== "" &&
          !Number.isNaN(o.starts_at.getTime()) &&
          !Number.isNaN(o.ends_at.getTime()) &&
          o.ends_at.getTime() >= o.starts_at.getTime(),
      );
    const doc = await BrandingModel.findOneAndUpdate(
      { singleton_key: "branding" },
      { $set: { occasional_icons: rows } },
      { new: true, upsert: true },
    );
    return brandingToPub(doc).occasional_icons;
  },

  async seedDefaults() {
    await AppSettingsModel.updateOne(
      { singleton_key: "app" },
      { $setOnInsert: { jwt_expires_in: null, jwt_no_expiry: true } },
      { upsert: true },
    );
    await BrandingModel.updateOne(
      { singleton_key: "branding" },
      {
        $setOnInsert: {
          app_name: "Duncit",
          logo_url: "",
          primary_color: "#1976d2",
          support_email: "",
        },
      },
      { upsert: true },
    );
    for (const f of DEFAULT_FLAGS) {
      await FeatureFlagModel.updateOne(
        { key: f.key },
        {
          // `is_system` is $set, not $setOnInsert: a key in this catalogue is a
          // system flag even when the row already exists because an operator
          // created it by hand before the feature shipped. Left insert-only it
          // stayed `false` forever on exactly those servers, and the flag that
          // gates a whole feature stayed deletable from the Admin table.
          // `parent_key` is $set too: which group a system flag sits in is
          // platform structure, not an operator's choice.
          $set: { is_system: true, parent_key: parentOfSystemFlag(f.key) },
          // `enabled`, `name` and `description` stay insert-only — the seed
          // names a default, never the switch position an operator chose.
          $setOnInsert: {
            key: f.key,
            name: f.name,
            description: f.description,
            enabled: f.enabled,
          },
        },
        { upsert: true },
      );
    }
    invalidateFeatureFlagCache();
  },
};
