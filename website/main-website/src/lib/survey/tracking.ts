import type { SurveyTracking } from './api';

/**
 * Where a visitor came from, sent once when their response starts: the
 * campaign tags on the link, the page that linked here and the kind of device.
 * Nothing that tells one person from another.
 */

/** The API's cap on each value (EXTERNAL_SURVEY_LIMITS.trackingValue). */
const MAX_VALUE = 200;

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const;

/** Narrower than this is a phone; up to the next a tablet. */
const PHONE_MAX = 640;
const TABLET_MAX = 1024;

/** As the API takes it (trackingInputSchema) and the survey dashboard groups by it. */
export type DeviceClass = 'MOBILE' | 'TABLET' | 'DESKTOP';

export function deviceClass(width: number, userAgent: string): DeviceClass {
  if (/iPad|Tablet/i.test(userAgent)) return 'TABLET';
  if (/Mobi|Android|iPhone/i.test(userAgent) || width < PHONE_MAX) return 'MOBILE';
  return width < TABLET_MAX ? 'TABLET' : 'DESKTOP';
}

const clip = (value: string): string => value.trim().slice(0, MAX_VALUE);

/** The referrer, unless it is this site itself (a reload, the page's own links). */
function outsideReferrer(referrer: string, ownOrigin: string): string {
  if (!referrer) return '';
  try {
    return new URL(referrer).origin === ownOrigin ? '' : referrer;
  } catch {
    return '';
  }
}

export interface TrackingSource {
  search: string;
  referrer: string;
  origin: string;
  width: number;
  userAgent: string;
  locale: string;
}

/** The tracking a response starts with; empty values are left out. */
export function trackingFrom(source: TrackingSource): SurveyTracking {
  const params = new URLSearchParams(source.search);
  const tracking: SurveyTracking = {};
  for (const name of UTM_KEYS) {
    const value = clip(params.get(name) ?? '');
    if (value) tracking[name] = value;
  }
  const referrer = clip(outsideReferrer(source.referrer, source.origin));
  if (referrer) tracking.referrer = referrer;
  tracking.device = deviceClass(source.width, source.userAgent);
  const locale = clip(source.locale);
  if (locale) tracking.locale = locale;
  return tracking;
}
