import { z } from 'zod';
import { formatMoney } from '@duncit/utils';
import { zodRules } from '../zodRules';

/**
 * Asking for an ad: the vocabulary (types, placements, review states, prices),
 * the request's rules and its mutation input. Shared by the web form in
 * `@duncit/ad-request-form` and the phone's "Run ad" sheet. Copy lives under
 * `adRequest.*` (AD_REQUEST_BUNDLE).
 */

/** The host's `t`: day counts are plurals, so it takes a `count` as well. */
export type AdTranslate = (
  key: string,
  options?: { count?: number; vars?: Record<string, string | number> },
) => string;

const { optionalText, requiredText } = zodRules;

export const AD_MEDIA_TYPE_VALUES = ['IMAGE', 'VIDEO'] as const;
export type AdMediaType = (typeof AD_MEDIA_TYPE_VALUES)[number];

export const adMediaTypeOptions = (
  t: AdTranslate,
): ReadonlyArray<{ value: AdMediaType; label: string }> => [
  { value: 'IMAGE', label: t('adRequest.type.image') },
  { value: 'VIDEO', label: t('adRequest.type.video') },
];

export const AD_POSITION_VALUES = [
  'AUTO',
  'HOME_BOTTOM',
  'SIDEBAR',
  'EXPLORE_SCROLL',
  'STATUS',
  'VENUE_LIST',
  'CLUB_LIST',
  'POD_LIST',
  'POD_DETAILS',
] as const;
export type AdPosition = (typeof AD_POSITION_VALUES)[number];

export const adPositionOptions = (
  t: AdTranslate,
): ReadonlyArray<{ value: AdPosition; label: string }> => [
  { value: 'AUTO', label: t('adRequest.position.auto') },
  { value: 'HOME_BOTTOM', label: t('adRequest.position.homeBottom') },
  { value: 'SIDEBAR', label: t('adRequest.position.sidebar') },
  { value: 'EXPLORE_SCROLL', label: t('adRequest.position.exploreScroll') },
  { value: 'STATUS', label: t('adRequest.position.status') },
  { value: 'VENUE_LIST', label: t('adRequest.position.venueList') },
  { value: 'CLUB_LIST', label: t('adRequest.position.clubList') },
  { value: 'POD_LIST', label: t('adRequest.position.podList') },
  { value: 'POD_DETAILS', label: t('adRequest.position.podDetails') },
];

export const adPositionLabel = (position: string, t: AdTranslate): string =>
  adPositionOptions(t).find((option) => option.value === position)?.label ?? position;

export const adTypeLabel = (type: string, t: AdTranslate): string =>
  adMediaTypeOptions(t).find((option) => option.value === type)?.label ?? type;

export const AD_STATUS_VALUES = ['PENDING', 'APPROVED', 'REJECTED', 'LIVE', 'EXPIRED'] as const;
export type AdRequestStatus = (typeof AD_STATUS_VALUES)[number];

export const adStatusOptions = (
  t: AdTranslate,
): ReadonlyArray<{ value: AdRequestStatus; label: string }> => [
  { value: 'PENDING', label: t('adRequest.status.pending') },
  { value: 'APPROVED', label: t('adRequest.status.approved') },
  { value: 'LIVE', label: t('adRequest.status.live') },
  { value: 'REJECTED', label: t('adRequest.status.rejected') },
  { value: 'EXPIRED', label: t('adRequest.status.expired') },
];

export type AdPricingRateKey =
  | 'auto_per_day'
  | 'home_bottom_per_day'
  | 'sidebar_per_day'
  | 'explore_scroll_per_day'
  | 'status_per_day'
  | 'venue_list_per_day'
  | 'club_list_per_day'
  | 'pod_list_per_day'
  | 'pod_details_per_day';

export const AD_PRICING_KEY_BY_POSITION: Readonly<Record<AdPosition, AdPricingRateKey>> = {
  AUTO: 'auto_per_day',
  HOME_BOTTOM: 'home_bottom_per_day',
  SIDEBAR: 'sidebar_per_day',
  EXPLORE_SCROLL: 'explore_scroll_per_day',
  STATUS: 'status_per_day',
  VENUE_LIST: 'venue_list_per_day',
  CLUB_LIST: 'club_list_per_day',
  POD_LIST: 'pod_list_per_day',
  POD_DETAILS: 'pod_details_per_day',
};

/** The per-day pricing shape the estimate reads (mirrors the AdPricing query). */
export type AdPricing = Record<AdPricingRateKey, number> & {
  currency_symbol: string;
  /** The booking window Marketing set. Absent on a caller that has not selected it. */
  min_days?: number;
  max_days?: number;
};

/**
 * The window to hand the form, from whatever pricing the caller has loaded.
 *
 * A pricing row that predates the setting, or a query that did not select it,
 * falls back to the shipped 1–30 rather than to a slider with no range at all.
 */
export const adDurationWindow = (pricing?: AdPricing | null) => ({
  min: Math.max(1, Math.round(Number(pricing?.min_days) || 1)),
  max: Math.max(1, Math.round(Number(pricing?.max_days) || 30)),
});

/** Money display for ad costs: whole amounts show no decimals, fractional show 2. */
export const formatAdCost = (value: number, symbol: string): string =>
  formatMoney(value, { symbol, decimals: Number.isInteger(value) ? 0 : 2 });

/** Shape sent to the `submitAdRequest` mutation (server SubmitAdRequestInput). */
export interface SubmitAdRequestInput {
  ad_title: string;
  ad_description: string;
  ad_type: AdMediaType;
  media_url: string;
  position: AdPosition;
  start_at: string;
  duration_days: number;
  redirect_url?: string;
  target_audience?: string;
}

/** Midnight today, local time. */
const startOfToday = () => new Date().setHours(0, 0, 0, 0);

const isTodayOrLater = (value: string): boolean => {
  const date = new Date(value);
  // An unparseable value is reported by the previous refine — skip here.
  if (Number.isNaN(date.getTime())) return true;
  return date.getTime() >= startOfToday();
};

const isHttpUrl = (value: string): boolean => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Ad request contract — RHF + Zod. Mirrors the server SubmitAdRequestInput
 * rules.
 *
 * Built from the caller's translator: a validation message is copy the
 * advertiser reads, so it follows their language like every other string on
 * the screen (rule 38). The field NAMES handed to `requiredText`/`optionalText`
 * come from the same catalogue rows the labels do.
 */
export const buildAdRequestSchema = (t: AdTranslate) =>
  z.object({
    ad_title: requiredText(t('adRequest.form.title'), 3, 120),
    ad_description: requiredText(t('adRequest.form.description'), 10, 1000),
    ad_type: z.enum(AD_MEDIA_TYPE_VALUES, { error: t('adRequest.errors.typeRequired') }),
    media_url: z.string().trim().min(1, t('adRequest.errors.mediaRequired')),
    position: z.enum(AD_POSITION_VALUES, {
      error: t('adRequest.errors.positionRequired'),
    }),
    start_at: z
      .string()
      .trim()
      .min(1, t('adRequest.errors.startRequired'))
      .refine(
        (value) => !Number.isNaN(new Date(value).getTime()),
        t('adRequest.errors.startInvalid'),
      )
      .refine(isTodayOrLater, t('adRequest.errors.startPast')),
    duration_days: z
      .number({ error: t('adRequest.errors.durationNumber') })
      .int(t('adRequest.errors.durationWhole'))
      .min(1, t('adRequest.errors.durationMin')),
    redirect_url: z
      .string()
      .trim()
      .default('')
      .refine(isHttpUrl, t('adRequest.errors.redirectInvalid')),
    target_audience: optionalText(t('adRequest.form.targetAudience'), 500, { defaultEmpty: true }),
  });

export type AdRequestFormValues = z.infer<ReturnType<typeof buildAdRequestSchema>>;

/**
 * The booking window when the caller has not loaded one yet.
 *
 * The real one is on the AdPricing row, which both consumers already query for
 * the estimate. These are only what the form validates against while that
 * query is in flight — the server checks the live window on submit either way.
 */
export const AD_DURATION_FALLBACK = { min: 1, max: 30 } as const;

/**
 * The contract with the configured window applied.
 *
 * A factory rather than a constant because the window is a setting now:
 * Marketing can sell a 90-day campaign, and a schema compiled at import time
 * would still be refusing it at 31.
 */
export function makeAdRequestSchema(window: { min: number; max: number }, t: AdTranslate) {
  const max = Math.max(window.min, window.max);
  return buildAdRequestSchema(t).refine((values) => values.duration_days <= max, {
    message: t('adRequest.errors.durationMax', {
      vars: { max: t('adRequest.days', { count: max }) },
    }),
    path: ['duration_days'],
  });
}

export function blankAdRequestValues(): AdRequestFormValues {
  return {
    ad_title: '',
    ad_description: '',
    ad_type: 'IMAGE',
    media_url: '',
    position: 'AUTO',
    start_at: new Date().toISOString(),
    duration_days: 7,
    redirect_url: '',
    target_audience: '',
  };
}

/**
 * Validates and maps the form values to the mutation input (empty optionals
 * dropped).
 *
 * Runs the schema again for its coercions and defaults, never for its messages
 * — the form has already blocked anything invalid — so the keys themselves
 * stand in for the copy here.
 */
export function toSubmitAdRequestInput(values: AdRequestFormValues): SubmitAdRequestInput {
  const cast = buildAdRequestSchema((key) => key).parse(values);
  return {
    ad_title: cast.ad_title,
    ad_description: cast.ad_description,
    ad_type: cast.ad_type,
    media_url: cast.media_url,
    position: cast.position,
    start_at: new Date(cast.start_at).toISOString(),
    duration_days: cast.duration_days,
    redirect_url: cast.redirect_url || undefined,
    target_audience: cast.target_audience || undefined,
  };
}

/**
 * A day count in the words a person would use.
 *
 * The old marks said "1 month" for 30, which was true only while 30 was the
 * ceiling. Now that the ceiling is a setting, the label has to be derived or it
 * will one day sit under a 90.
 */
export function adDayLabel(days: number, t: AdTranslate): string {
  if (days > 1 && days % 30 === 0) return t('adRequest.months', { count: days / 30 });
  if (days > 1 && days % 7 === 0) return t('adRequest.weeks', { count: days / 7 });
  return t('adRequest.days', { count: days });
}
