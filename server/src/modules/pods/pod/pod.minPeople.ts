/**
 * The fewest people a pod needs to run — ONE number for every console.
 *
 * Three rules can each set a floor, and the pod needs the highest of them:
 * - ACTIVITY: the club's sub-category `min_pax` (a doubles game needs 4);
 * - VENUE: the venue's own minimum guests (Fees & Minimum Spend), else the
 *   platform default — only for a physical pod at a venue;
 * - POD: the pod's own `min_paid_guests` plus the host's seat, which that
 *   rule never counts while the seat counts here.
 *
 * The Pods console used to work this out in the browser from the activity
 * alone, so a park whose owner asked for 8 guests showed "minimum 3". Resolving
 * it here keeps the Pods, Clubs, Club Admin and Regional consoles on the same
 * answer. Every read is batched per request, so a page of rows costs one read
 * per collection, not one per pod.
 */
import { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import {
  effectiveOfferSettings,
  requestOfferDefaults,
  type IVenueOfferSettings,
} from '@modules/venues/venue/venue.offerSettings';
import { loadClub } from '@modules/clubs/club/club.loaders';
import { loadOne, type CacheCarrier } from '@utils/request-cache';

export type PodMinPeopleSource = 'ACTIVITY' | 'VENUE' | 'POD';

export interface PodMinPeople {
  /** 0 = no rule sets a floor. */
  min_people: number;
  /** Which rule set it; null when none did. */
  source: PodMinPeopleSource | null;
}

export interface MinPeopleParts {
  activity: number;
  venue: number;
  /** The pod's min_paid_guests (the host's seat not counted). */
  paidGuests: number;
}

const whole = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * The highest floor and the rule behind it. On a tie the venue's and the pod's
 * own terms name the reason before the activity's, since those are what the
 * people running the pod agreed to.
 */
export function pickMinPeople(parts: MinPeopleParts): PodMinPeople {
  const candidates: Array<[PodMinPeopleSource, number]> = [
    ['POD', parts.paidGuests > 0 ? whole(parts.paidGuests) + 1 : 0],
    ['VENUE', whole(parts.venue)],
    ['ACTIVITY', whole(parts.activity)],
  ];
  let best: PodMinPeople = { min_people: 0, source: null };
  for (const [source, value] of candidates) {
    if (value > best.min_people) best = { min_people: value, source };
  }
  return best;
}

/** The fields of a mapped pod this reads. */
export interface MinPeoplePod {
  club_id?: unknown;
  venue_id?: unknown;
  pod_mode?: string | null;
  min_paid_guests?: number | null;
}

/** A venue's own offer terms as stored (only `min_guests` is read here). */
type VenueOffers = Partial<IVenueOfferSettings> | null;

const validId = (id: unknown): string | null => {
  const text = id ? String(id) : '';
  return Types.ObjectId.isValid(text) ? text : null;
};

async function activityMinPax(ctx: CacheCarrier, clubId: string | null): Promise<number> {
  if (!clubId) return 0;
  const club: { category_id?: unknown } | null = await loadClub(ctx, clubId);
  const subId = validId(club?.category_id);
  if (!subId) return 0;
  const sub = await loadOne<{ min_pax?: number | null }>(ctx, 'categoryMinPax', subId, async (ids) => {
    const rows = await CategoryModel.find({ _id: { $in: ids } })
      .select('min_pax')
      .lean<Array<{ _id: Types.ObjectId; min_pax?: number | null }>>();
    return new Map(rows.map((row) => [String(row._id), { min_pax: row.min_pax ?? 0 }]));
  });
  return whole(sub?.min_pax);
}

async function venueMinGuests(ctx: CacheCarrier, pod: MinPeoplePod): Promise<number> {
  if ((pod.pod_mode ?? 'PHYSICAL') === 'VIRTUAL') return 0;
  const venueId = validId(pod.venue_id);
  if (!venueId) return 0;
  const venue = await loadOne<{ offers: VenueOffers }>(ctx, 'venueOfferMinGuests', venueId, async (ids) => {
    const rows = await VenueModel.find({ _id: { $in: ids } })
      .select('settings.offers.min_guests')
      .lean<Array<{ _id: Types.ObjectId; settings?: { offers?: VenueOffers } | null }>>();
    return new Map(rows.map((row) => [String(row._id), { offers: row.settings?.offers ?? null }]));
  });
  if (!venue) return 0;
  return effectiveOfferSettings(venue.offers, await requestOfferDefaults(ctx)).min_guests;
}

const memo = new WeakMap<object, Promise<PodMinPeople>>();

/**
 * The pod's minimum, read once per pod object however many fields ask. `ctx`
 * is any per-request object: the GraphQL context, or a fresh `{}` for a batch
 * outside a request (the dashboard).
 */
export function podMinPeople(ctx: CacheCarrier, pod: MinPeoplePod): Promise<PodMinPeople> {
  let found = memo.get(pod);
  if (!found) {
    found = Promise.all([activityMinPax(ctx, validId(pod.club_id)), venueMinGuests(ctx, pod)]).then(
      ([activity, venue]) => pickMinPeople({ activity, venue, paidGuests: whole(pod.min_paid_guests) })
    );
    memo.set(pod, found);
  }
  return found;
}
