import type { CrmTone } from './crm-quality-labels';
import { formatINR } from './format-money';

/**
 * Strategic Onboarding for the screens: how its values read, and the sums the
 * map needs. Framework-free, so the Onboarding, CRM and User Management portals
 * and the CRM app say the same thing. Every key is written out in full so the
 * localization gate sees it.
 */

export type StrategicTranslate = (key: string, options?: { vars?: Record<string, string | number>; count?: number }) => string;

/**
 * The server's `StrategicType`. Written here rather than imported from
 * @duncit/gql-types: the native apps also compile this package and do not
 * install gql-types.
 */
type StrategicType = 'HOST' | 'VENUE' | 'COMMUNITY';

export const STRATEGIC_TYPES: readonly StrategicType[] = ['HOST', 'VENUE', 'COMMUNITY'];

export const STRATEGIC_TYPE_KEY: Readonly<Record<StrategicType, string>> = {
  HOST: 'strategic.types.HOST',
  VENUE: 'strategic.types.VENUE',
  COMMUNITY: 'strategic.types.COMMUNITY',
};

export const STRATEGIC_TYPE_TAB_KEY: Readonly<Record<StrategicType, string>> = {
  HOST: 'strategic.typeTabs.HOST',
  VENUE: 'strategic.typeTabs.VENUE',
  COMMUNITY: 'strategic.typeTabs.COMMUNITY',
};

export const STRATEGIC_RESEARCH_STATUS_KEY = {
  NEVER: 'strategic.researchStatuses.NEVER',
  RUNNING: 'strategic.researchStatuses.RUNNING',
  COMPLETED: 'strategic.researchStatuses.COMPLETED',
  FAILED: 'strategic.researchStatuses.FAILED',
  CANCELLED: 'strategic.researchStatuses.CANCELLED',
} as const;

export const STRATEGIC_RESEARCH_STATUS_TONE: Readonly<Record<keyof typeof STRATEGIC_RESEARCH_STATUS_KEY, CrmTone>> = {
  NEVER: 'default',
  RUNNING: 'info',
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELLED: 'warning',
};

export const STRATEGIC_ONBOARDING_STATUS_KEY = {
  ONBOARDED: 'strategic.onboardingStatuses.ONBOARDED',
  IN_PROGRESS: 'strategic.onboardingStatuses.IN_PROGRESS',
  NOT_ONBOARDED: 'strategic.onboardingStatuses.NOT_ONBOARDED',
} as const;

export const STRATEGIC_ONBOARDING_STATUS_TONE: Readonly<Record<keyof typeof STRATEGIC_ONBOARDING_STATUS_KEY, CrmTone>> = {
  ONBOARDED: 'success',
  IN_PROGRESS: 'warning',
  NOT_ONBOARDED: 'default',
};

export const STRATEGIC_CRM_STATUS_KEY = {
  NEW: 'strategic.crmStatuses.NEW',
  EXISTING: 'strategic.crmStatuses.EXISTING',
  ONBOARDED: 'strategic.crmStatuses.ONBOARDED',
  PENDING: 'strategic.crmStatuses.PENDING',
} as const;

export const STRATEGIC_CRM_STATUS_TONE: Readonly<Record<keyof typeof STRATEGIC_CRM_STATUS_KEY, CrmTone>> = {
  NEW: 'info',
  EXISTING: 'default',
  ONBOARDED: 'success',
  PENDING: 'warning',
};

export const STRATEGIC_CENTRE_KEY = {
  PERMANENT: 'strategic.centreKinds.PERMANENT',
  VERIFIED_VENUE: 'strategic.centreKinds.VERIFIED_VENUE',
  HISTORICAL_EVENT: 'strategic.centreKinds.HISTORICAL_EVENT',
  APPROXIMATE: 'strategic.centreKinds.APPROXIMATE',
} as const;

export const STRATEGIC_LOCATION_SOURCE_KEY = {
  BUSINESS_COORDINATES: 'strategic.locationSources.BUSINESS_COORDINATES',
  PARTNER_ADDRESS: 'strategic.locationSources.PARTNER_ADDRESS',
  CRM_ADDRESS: 'strategic.locationSources.CRM_ADDRESS',
  GOOGLE_MAPS: 'strategic.locationSources.GOOGLE_MAPS',
  WEBSITE: 'strategic.locationSources.WEBSITE',
  INSTAGRAM: 'strategic.locationSources.INSTAGRAM',
  EVENT_VENUE: 'strategic.locationSources.EVENT_VENUE',
  LOCALITY: 'strategic.locationSources.LOCALITY',
} as const;

export const STRATEGIC_EVENT_STATE_KEY = {
  COMPLETED: 'strategic.eventStates.COMPLETED',
  UPCOMING: 'strategic.eventStates.UPCOMING',
  UNCONFIRMED: 'strategic.eventStates.UNCONFIRMED',
} as const;

/** The API sends these three as plain text, so an unknown one falls back to what it says. */
const PHASE_KEY: Readonly<Record<string, string>> = {
  LOCATE: 'strategic.phases.LOCATE',
  INTERNAL: 'strategic.phases.INTERNAL',
  PLAN: 'strategic.phases.PLAN',
  DISCOVER: 'strategic.phases.DISCOVER',
  SYNC: 'strategic.phases.SYNC',
  ENRICH: 'strategic.phases.ENRICH',
  ROUTE: 'strategic.phases.ROUTE',
  SCORE: 'strategic.phases.SCORE',
  DONE: 'strategic.phases.DONE',
};

const FACTOR_KEY: Readonly<Record<string, string>> = {
  category: 'strategic.factors.category',
  proximity: 'strategic.factors.proximity',
  events: 'strategic.factors.events',
  pricing: 'strategic.factors.pricing',
  capacity: 'strategic.factors.capacity',
  contact: 'strategic.factors.contact',
  distance: 'strategic.factors.distance',
  quality: 'strategic.factors.quality',
  onboarding: 'strategic.factors.onboarding',
  crm_status: 'strategic.factors.crm_status',
};

const REASON_KEY: Readonly<Record<string, string>> = {
  CATEGORY_UNKNOWN: 'strategic.reasons.CATEGORY_UNKNOWN',
  CATEGORY_SAME_SUB: 'strategic.reasons.CATEGORY_SAME_SUB',
  CATEGORY_SAME: 'strategic.reasons.CATEGORY_SAME',
  CATEGORY_TOPIC: 'strategic.reasons.CATEGORY_TOPIC',
  CATEGORY_SAME_SUPER: 'strategic.reasons.CATEGORY_SAME_SUPER',
  CATEGORY_DIFFERENT: 'strategic.reasons.CATEGORY_DIFFERENT',
  LOCATION_UNKNOWN: 'strategic.reasons.LOCATION_UNKNOWN',
  DISTANCE_EXACT: 'strategic.reasons.DISTANCE_EXACT',
  DISTANCE_APPROXIMATE: 'strategic.reasons.DISTANCE_APPROXIMATE',
  EVENTS_NONE_PROVEN: 'strategic.reasons.EVENTS_NONE_PROVEN',
  EVENTS_PROVEN: 'strategic.reasons.EVENTS_PROVEN',
  PRICE_FITS: 'strategic.reasons.PRICE_FITS',
  PRICE_CLOSE: 'strategic.reasons.PRICE_CLOSE',
  PRICE_TOO_HIGH: 'strategic.reasons.PRICE_TOO_HIGH',
  PRICE_SIMILAR: 'strategic.reasons.PRICE_SIMILAR',
  PRICE_FAR: 'strategic.reasons.PRICE_FAR',
  PRICE_UNKNOWN: 'strategic.reasons.PRICE_UNKNOWN',
  SIZE_UNKNOWN: 'strategic.reasons.SIZE_UNKNOWN',
  SIZE_TOO_SMALL: 'strategic.reasons.SIZE_TOO_SMALL',
  SIZE_BELOW_MINIMUM: 'strategic.reasons.SIZE_BELOW_MINIMUM',
  SIZE_FITS: 'strategic.reasons.SIZE_FITS',
  SIZE_SIMILAR: 'strategic.reasons.SIZE_SIMILAR',
  SIZE_DIFFERENT: 'strategic.reasons.SIZE_DIFFERENT',
  CONTACT_AND_BOOKING: 'strategic.reasons.CONTACT_AND_BOOKING',
  CONTACT_ONLY: 'strategic.reasons.CONTACT_ONLY',
  BOOKING_ONLY: 'strategic.reasons.BOOKING_ONLY',
  CONTACT_UNKNOWN: 'strategic.reasons.CONTACT_UNKNOWN',
  QUALITY_UNKNOWN: 'strategic.reasons.QUALITY_UNKNOWN',
  QUALITY_SCORED: 'strategic.reasons.QUALITY_SCORED',
  ONBOARDED: 'strategic.reasons.ONBOARDED',
  IN_PROGRESS: 'strategic.reasons.IN_PROGRESS',
  NOT_ONBOARDED: 'strategic.reasons.NOT_ONBOARDED',
  STAGE_WON: 'strategic.reasons.STAGE_WON',
  STAGE_OPEN: 'strategic.reasons.STAGE_OPEN',
  STAGE_LOST: 'strategic.reasons.STAGE_LOST',
  STAGE_NONE: 'strategic.reasons.STAGE_NONE',
};

const CONTACT_SOURCE_KEY: Readonly<Record<string, string>> = {
  PARTNER: 'strategic.contact.sources.PARTNER',
  CRM: 'strategic.contact.sources.CRM',
  RESEARCH: 'strategic.contact.sources.RESEARCH',
};

const labelIn = (keys: Readonly<Record<string, string>>) => (t: StrategicTranslate, value: string) => {
  const key = Object.hasOwn(keys, value) ? keys[value] : undefined;
  return key ? t(key) : value;
};

export const strategicPhaseLabel = labelIn(PHASE_KEY);
export const strategicFactorLabel = labelIn(FACTOR_KEY);
export const strategicReasonLabel = labelIn(REASON_KEY);
export const strategicContactSourceLabel = labelIn(CONTACT_SOURCE_KEY);

/* ------------------------------- amounts ------------------------------ */

const round1 = (value: number) => Math.round(value * 10) / 10;

/** "4.2 km", "350 m" under a kilometre, "about 4.2 km" when either place is only known to its locality. */
export function strategicDistanceText(t: StrategicTranslate, km: number | null | undefined, approximate = false): string {
  if (km === null || km === undefined) return t('strategic.notKnown');
  if (approximate) return t('strategic.units.approxKm', { vars: { km: round1(km) } });
  const metres = Math.round(km * 1000);
  return metres < 1000 ? t('strategic.units.metres', { vars: { metres } }) : t('strategic.units.km', { vars: { km: round1(km) } });
}

/** "18 min" or "1 h 20 min". */
export function strategicMinutesText(t: StrategicTranslate, minutes: number): string {
  const whole = Math.max(1, Math.round(minutes));
  return whole < 60 ? t('strategic.units.minutes', { vars: { minutes: whole } }) : t('strategic.units.hours', { vars: { hours: Math.floor(whole / 60), minutes: whole % 60 } });
}

export function strategicRouteText(t: StrategicTranslate, route: { distance_km: number; minutes: number } | null | undefined): string {
  return route ? `${strategicDistanceText(t, route.distance_km)}, ${strategicMinutesText(t, route.minutes)}` : t('strategic.selected.noRoute');
}

type PriceField = 'ticket_price' | 'per_person_price' | 'session_cost' | 'hourly_charge' | 'minimum_spend' | 'budget_max';

const PRICE_KEYS: ReadonlyArray<readonly [PriceField, string]> = [
  ['ticket_price', 'strategic.prices.ticket'],
  ['per_person_price', 'strategic.prices.perPerson'],
  ['session_cost', 'strategic.prices.session'],
  ['hourly_charge', 'strategic.prices.hourly'],
  ['minimum_spend', 'strategic.prices.minimum'],
  ['budget_max', 'strategic.prices.budget'],
];

/** Every price somebody stated, in words; an unstated one is left out, never shown as ₹0. */
export function strategicPriceLines(t: StrategicTranslate, pricing: Partial<Record<PriceField, number | null>>): string[] {
  return PRICE_KEYS.flatMap(([field, key]) => {
    const amount = pricing[field];
    return amount === null || amount === undefined ? [] : [t(key, { vars: { price: formatINR(amount) } })];
  });
}

export function strategicCapacityText(t: StrategicTranslate, { min, max }: { min?: number | null; max?: number | null }): string {
  if (min && max) return min === max ? t('strategic.units.people', { vars: { count: max } }) : t('strategic.units.peopleRange', { vars: { min, max } });
  if (max) return t('strategic.units.peopleUpTo', { vars: { max } });
  if (min) return t('strategic.units.peopleFrom', { vars: { min } });
  return t('strategic.notKnown');
}

/** Area before city, each once. */
export const strategicPlaceText = ({ area, city }: { area: string; city: string }): string => [...new Set([area, city].filter(Boolean))].join(', ');

/* ------------------------------- scores ------------------------------- */

const GOOD = 70;
const FAIR = 45;

/** The colour of a compatibility score; an unscored pair stays neutral. */
export function strategicScoreTone(score: number | null | undefined): CrmTone {
  if (score === null || score === undefined) return 'default';
  if (score >= GOOD) return 'success';
  return score >= FAIR ? 'warning' : 'error';
}

/** What earned points (or was measured and earned none), apart from what nobody has proven. */
export function strategicScoreParts<Factor extends { verified: boolean }>(compatibility: { breakdown: readonly Factor[] }): { proven: Factor[]; missing: Factor[] } {
  return {
    proven: compatibility.breakdown.filter((part) => part.verified),
    missing: compatibility.breakdown.filter((part) => !part.verified),
  };
}

/* ------------------------------- contact ------------------------------ */

const LOCAL_DIGITS = 10;

/** A wa.me link; a ten-digit number is read as Indian. Empty when there is no usable number. */
export function strategicWhatsappUrl(number: string): string {
  const digits = number.replaceAll(/\D/g, '').replace(/^0+/, '');
  if (digits.length < LOCAL_DIGITS) return '';
  const country = digits.length === LOCAL_DIGITS ? '91' : '';
  return `https://wa.me/${country}${digits}`;
}

/** Web addresses only: a link read off a public page is never opened as anything else. */
export const strategicWebUrl = (url: string | null | undefined): string => (url && /^https?:\/\//i.test(url) ? url : '');

/* --------------------------------- map -------------------------------- */

export interface StrategicPoint {
  lat: number;
  lng: number;
}

export interface StrategicPin<T> {
  key: string;
  x: number;
  y: number;
  items: T[];
}

/**
 * Pins closer together than `gap` pixels become one pin that carries them all,
 * so a crowded street stays readable. Each joins the nearest pin placed before
 * it; the same input always gives the same pins.
 */
export function clusterPins<T>(placed: ReadonlyArray<{ id: string; x: number; y: number; item: T }>, gap: number): StrategicPin<T>[] {
  const pins: StrategicPin<T>[] = [];
  for (const { id, x, y, item } of placed) {
    const near = pins.find((pin) => Math.hypot(pin.x - x, pin.y - y) < gap);
    if (near) near.items.push(item);
    else pins.push({ key: id, x, y, items: [item] });
  }
  return pins;
}

/** Kilometres in one degree of latitude. */
const KM_PER_DEGREE = 111.32;

/** The box that holds every point, plus a circle of `radiusKm` around the first one. */
export function strategicBounds(points: readonly StrategicPoint[], radiusKm = 0): { north: number; south: number; east: number; west: number } | null {
  const [centre] = points;
  if (!centre) return null;
  const dLat = radiusKm / KM_PER_DEGREE;
  const dLng = dLat / Math.max(0.01, Math.cos((centre.lat * Math.PI) / 180));
  const lats = points.map((point) => point.lat);
  const lngs = points.map((point) => point.lng);
  return {
    north: Math.max(centre.lat + dLat, ...lats),
    south: Math.min(centre.lat - dLat, ...lats),
    east: Math.max(centre.lng + dLng, ...lngs),
    west: Math.min(centre.lng - dLng, ...lngs),
  };
}
