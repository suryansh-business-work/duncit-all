import {
  COMPATIBILITY_FACTORS,
  COMPATIBILITY_RULES_VERSION,
  type CompatibilityFactor,
  type CompatibilityWeights,
  type LocationPrecision,
  type RecordType,
} from './strategic.constants';

/**
 * How well a target suits an anchor, out of 100. Separate from the Lead Quality
 * Score, which says how good a lead is on its own: this is about the pair, and
 * it has a direction (what a host needs of a venue is not what the venue needs
 * of the host).
 *
 * Pure. Every factor earns a share (0 to 1) of its weight from facts somebody
 * recorded or a page proved; a fact nobody has earns nothing and is listed as
 * missing, so a low score always says whether it is a poor fit or an unknown one.
 */

export interface SideFacts {
  type: RecordType;
  super_category_id: string | null;
  /** Category and sub-category ids. */
  category_ids: readonly string[];
  /** Lower-case category names and interests. */
  topics: readonly string[];
  completed_events: number;
  precision: LocationPrecision | null;
  /** What one guest pays at their events, or for a seat at the venue. */
  price_per_person: number | null;
  /** What the space costs for a session; null when unknown. */
  session_cost: number | null;
  /** The most a host or community will spend on a space. */
  budget_max: number | null;
  /** Venue seats, or the crowd a host or community brings. */
  size_min: number | null;
  size_max: number | null;
  has_contact: boolean;
  has_booking: boolean;
}

export interface FactorResult {
  factor: CompatibilityFactor;
  points: number;
  max: number;
  reason: string;
  detail: string;
  verified: boolean;
}

export interface CompatibilityResult {
  score: number;
  breakdown: FactorResult[];
  matching_topics: string[];
  rules_version: number;
}

/** How much of a factor's weight a pair earns, and why. Nearby mapping scores with the same rules and its own weights. */
export interface Share {
  share: number;
  reason: string;
  detail?: string;
  verified?: boolean;
}

const unknown = (reason: string): Share => ({ share: 0, reason, verified: false });

/** Nearest band first: up to this many km earns this share. */
const PROXIMITY_BANDS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [3, 0.85],
  [5, 0.7],
  [10, 0.5],
  [15, 0.35],
  [25, 0.2],
  [50, 0.1],
];
/** A locality's centre can be a couple of km off, so an approximate distance earns at most this share. */
const APPROXIMATE_CAP = 0.7;

/** Most first: at least this many proven past events earns this share. */
const EVENT_BANDS: ReadonlyArray<readonly [number, number]> = [
  [10, 1],
  [5, 0.8],
  [3, 0.6],
  [1, 0.4],
];

export function sharedTopics(a: SideFacts, b: SideFacts): string[] {
  const theirs = new Set(b.topics);
  return [...new Set(a.topics)].filter((topic) => theirs.has(topic));
}

const hasCategory = (side: SideFacts) => side.category_ids.length > 0 || side.topics.length > 0 || side.super_category_id !== null;

export function categoryShare(anchor: SideFacts, target: SideFacts, shared: readonly string[]): Share {
  if (!hasCategory(anchor) || !hasCategory(target)) return unknown('CATEGORY_UNKNOWN');
  const common = target.category_ids.filter((id) => anchor.category_ids.includes(id)).length;
  const detail = shared.join(', ');
  if (common >= 2) return { share: 1, reason: 'CATEGORY_SAME_SUB', detail };
  if (common === 1) return { share: 0.75, reason: 'CATEGORY_SAME', detail };
  if (shared.length > 0) return { share: 0.6, reason: 'CATEGORY_TOPIC', detail };
  const sameSuper = anchor.super_category_id !== null && anchor.super_category_id === target.super_category_id;
  return sameSuper ? { share: 0.4, reason: 'CATEGORY_SAME_SUPER' } : { share: 0, reason: 'CATEGORY_DIFFERENT' };
}

export function proximityShare(distanceKm: number | null, anchor: SideFacts, target: SideFacts): Share {
  if (distanceKm === null) return unknown('LOCATION_UNKNOWN');
  const band = PROXIMITY_BANDS.find(([km]) => distanceKm <= km)?.[1] ?? 0;
  const detail = `${distanceKm.toFixed(1)} km`;
  if (anchor.precision === 'EXACT' && target.precision === 'EXACT') return { share: band, reason: 'DISTANCE_EXACT', detail };
  return { share: Math.min(band, APPROXIMATE_CAP), reason: 'DISTANCE_APPROXIMATE', detail };
}

export function eventsShare(target: SideFacts): Share {
  const share = EVENT_BANDS.find(([from]) => target.completed_events >= from)?.[1];
  return share === undefined ? unknown('EVENTS_NONE_PROVEN') : { share, reason: 'EVENTS_PROVEN', detail: String(target.completed_events) };
}

/** The venue of the pair and the side that would use it; null when neither or both are venues. */
function spaceAndUser(anchor: SideFacts, target: SideFacts): { space: SideFacts; user: SideFacts } | null {
  if ((anchor.type === 'VENUE') === (target.type === 'VENUE')) return null;
  return anchor.type === 'VENUE' ? { space: anchor, user: target } : { space: target, user: anchor };
}

function fitShare(cost: number, budget: number): Share {
  const detail = `${cost} / ${budget}`;
  if (cost <= budget) return { share: 1, reason: 'PRICE_FITS', detail };
  return cost <= budget * 1.25 ? { share: 0.5, reason: 'PRICE_CLOSE', detail } : { share: 0, reason: 'PRICE_TOO_HIGH', detail };
}

/** Two sides that sell to the same guests: similar ticket prices suit each other. */
function similarPriceShare(a: number, b: number): Share {
  const detail = `${a} / ${b}`;
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  if (high <= low * 1.5) return { share: 1, reason: 'PRICE_SIMILAR', detail };
  return high <= low * 2.5 ? { share: 0.5, reason: 'PRICE_CLOSE', detail } : { share: 0, reason: 'PRICE_FAR', detail };
}

function pricingShare(anchor: SideFacts, target: SideFacts): Share {
  const pair = spaceAndUser(anchor, target);
  if (typeof pair?.space.session_cost === 'number' && typeof pair.user.budget_max === 'number') return fitShare(pair.space.session_cost, pair.user.budget_max);
  if (anchor.price_per_person === null || target.price_per_person === null) return unknown('PRICE_UNKNOWN');
  if (pair) return fitShare(pair.space.price_per_person as number, pair.user.price_per_person as number);
  return similarPriceShare(anchor.price_per_person, target.price_per_person);
}

function seatsShare(space: SideFacts, crowd: number | null): Share {
  if (space.size_max === null || crowd === null) return unknown('SIZE_UNKNOWN');
  const detail = `${space.size_max} / ${crowd}`;
  if (space.size_max < crowd) return { share: 0, reason: 'SIZE_TOO_SMALL', detail };
  return (space.size_min ?? 0) > crowd ? { share: 0.5, reason: 'SIZE_BELOW_MINIMUM', detail } : { share: 1, reason: 'SIZE_FITS', detail };
}

export function capacityShare(anchor: SideFacts, target: SideFacts): Share {
  const pair = spaceAndUser(anchor, target);
  if (pair) return seatsShare(pair.space, pair.user.size_max ?? pair.user.size_min);
  if (anchor.size_max === null || target.size_max === null) return unknown('SIZE_UNKNOWN');
  const detail = `${anchor.size_max} / ${target.size_max}`;
  const similar = Math.min(anchor.size_max, target.size_max) * 2 >= Math.max(anchor.size_max, target.size_max);
  return similar ? { share: 1, reason: 'SIZE_SIMILAR', detail } : { share: 0.5, reason: 'SIZE_DIFFERENT', detail };
}

function contactShare(target: SideFacts): Share {
  if (target.has_contact && target.has_booking) return { share: 1, reason: 'CONTACT_AND_BOOKING' };
  if (target.has_contact) return { share: 0.7, reason: 'CONTACT_ONLY' };
  return target.has_booking ? { share: 0.4, reason: 'BOOKING_ONLY' } : unknown('CONTACT_UNKNOWN');
}

export const round1 = (value: number) => Math.round(value * 10) / 10;

/** `anchor` looking at `target`, `distanceKm` apart in a straight line (null when either place is unknown). */
export function scoreCompatibility(anchor: SideFacts, target: SideFacts, distanceKm: number | null, weights: CompatibilityWeights): CompatibilityResult {
  const shared = sharedTopics(anchor, target);
  const shares: Record<CompatibilityFactor, Share> = {
    category: categoryShare(anchor, target, shared),
    proximity: proximityShare(distanceKm, anchor, target),
    events: eventsShare(target),
    pricing: pricingShare(anchor, target),
    capacity: capacityShare(anchor, target),
    contact: contactShare(target),
  };
  const breakdown = COMPATIBILITY_FACTORS.map((factor): FactorResult => {
    const { share, reason, detail, verified } = shares[factor];
    return { factor, points: round1(share * weights[factor]), max: weights[factor], reason, detail: detail ?? '', verified: verified ?? true };
  });
  return {
    score: Math.round(breakdown.reduce((sum, row) => sum + row.points, 0)),
    breakdown,
    matching_topics: shared,
    rules_version: COMPATIBILITY_RULES_VERSION,
  };
}

/** The weights must be whole, not negative and add up to 100; the problem in words, or null. */
export function weightsProblem(weights: CompatibilityWeights): string | null {
  const values = COMPATIBILITY_FACTORS.map((factor) => weights[factor]);
  if (values.some((value) => !Number.isInteger(value) || value < 0)) return 'Every weight must be a whole number from 0 to 100.';
  const total = values.reduce((sum, value) => sum + value, 0);
  return total === 100 ? null : `The weights must add up to 100 (they add up to ${total}).`;
}
