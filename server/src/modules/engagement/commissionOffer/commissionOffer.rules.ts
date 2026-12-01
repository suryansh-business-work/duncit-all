/**
 * Commission offers — the server's one copy of the rules.
 *
 * A Loyalty campaign promises chosen hosts and venues that Duncit takes less
 * (or nothing) on their next few pods. What it can reduce are the four Duncit
 * lines of the pod waterfall (finance/breakdown.math): the platform fee, the
 * host commission, the venue commission and the club admin's cut. GST is tax,
 * never Duncit's money, so no offer touches it.
 *
 * The promise is FROZEN on the pod the moment it is created
 * (`Pod.commission_offers`), so ending, pausing or editing a campaign never
 * changes a pod that already has it. Every reader — the previews, the live
 * breakdown and the settlement — reduces the rates with the functions here.
 *
 * A leaf module: types and pure functions only, so finance, pods and venues
 * can all share it without an import cycle.
 */
import type { Types } from 'mongoose';
import type { BreakdownRates } from '@modules/finance/finance/breakdown.math';
import {
  inclusionOf,
  quotedPriceOf,
  splitVenuePrice,
  type PriceInclusion,
} from '@modules/venues/venuePricing/venuePricing.split';

/** The Duncit lines an offer may reduce. */
export const COMMISSION_COMPONENTS = ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'] as const;
export type CommissionComponent = (typeof COMMISSION_COMPONENTS)[number];

/** Who an offer was given to: a host, or one venue. */
export const BENEFICIARY_KINDS = ['HOST', 'VENUE'] as const;
export type BeneficiaryKind = (typeof BENEFICIARY_KINDS)[number];

/** What a campaign's status says; the dates then say whether it runs today. */
export const OFFER_STATUSES = ['DRAFT', 'ACTIVE', 'PAUSED', 'ENDED'] as const;
export type CommissionOfferStatus = (typeof OFFER_STATUSES)[number];

/** Status and dates together — what a console and a host read. */
export type CommissionOfferState = 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'PAUSED' | 'ENDED';

export const MAX_PODS_PER_MEMBER = 100;
/** Duncit takes nothing on the chosen lines. */
export const FREE_DISCOUNT_PCT = 100;

/** One campaign's promise as frozen on a pod. Ids are strings or ObjectIds. */
export interface PodCommissionOffer {
  offer_id: unknown;
  member_id: unknown;
  kind: BeneficiaryKind;
  user_id: unknown;
  /** The venue the offer was given to; null on a HOST offer. */
  venue_id?: Types.ObjectId | string | null;
  name: string;
  discount_pct: number;
  components: CommissionComponent[];
}

/** Percent taken off each Duncit line, 0–100. */
export type CommissionDiscount = Record<CommissionComponent, number>;

export const NO_DISCOUNT: Readonly<CommissionDiscount> = Object.freeze({
  PLATFORM_FEE: 0,
  HOST_COMMISSION: 0,
  VENUE_COMMISSION: 0,
  CLUB_ADMIN: 0,
});

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
const clampPct = (n: unknown) => Math.min(100, Math.max(0, Number(n) || 0));

/** `rate` with `discountPct` percent of it taken off. */
export const reduceRate = (rate: number, discountPct: number): number => round4(rate * (1 - clampPct(discountPct) / 100));

/** The best discount any of these offers gives each line. */
export function discountOf(offers: readonly Pick<PodCommissionOffer, 'discount_pct' | 'components'>[]): CommissionDiscount {
  const out: CommissionDiscount = { ...NO_DISCOUNT };
  for (const offer of offers) {
    for (const component of offer.components) {
      if (component in out) out[component] = Math.max(out[component], clampPct(offer.discount_pct));
    }
  }
  return out;
}

export const hasDiscount = (discount: Readonly<CommissionDiscount> | null | undefined): discount is CommissionDiscount =>
  !!discount && COMMISSION_COMPONENTS.some((component) => discount[component] > 0);

/** The same rates with the discount taken off each Duncit line; GST is untouched. */
export function applyDiscount(
  rates: BreakdownRates,
  discount: Readonly<CommissionDiscount> | null | undefined
): BreakdownRates {
  if (!hasDiscount(discount)) return rates;
  return {
    gst_percent: rates.gst_percent,
    platform_fee_percent: reduceRate(rates.platform_fee_percent, discount.PLATFORM_FEE),
    host_commission_percent: reduceRate(rates.host_commission_percent, discount.HOST_COMMISSION),
    venue_commission_percent: reduceRate(rates.venue_commission_percent, discount.VENUE_COMMISSION),
    club_admin_percent: reduceRate(rates.club_admin_percent, discount.CLUB_ADMIN),
  };
}

/** What the rules read off a pod. */
export interface OfferedPod {
  commission_offers?: readonly PodCommissionOffer[] | null;
  pod_hosts_id?: readonly unknown[] | null;
  venue_id?: unknown;
}

/**
 * The frozen offers that still belong to this pod: a HOST offer only while that
 * host still hosts it, a VENUE offer only while it is still at that venue. A
 * pod handed to another host, or moved elsewhere, does not carry them along.
 */
export function applicableOffers(pod: OfferedPod): PodCommissionOffer[] {
  const hosts = new Set((pod.pod_hosts_id ?? []).map(String));
  const venues = new Set([pod.venue_id].filter(Boolean).map(String));
  return (pod.commission_offers ?? []).filter((offer) =>
    offer.kind === 'HOST' ? hosts.has(String(offer.user_id)) : venues.has(String(offer.venue_id))
  );
}

/** The discount a pod's own frozen offers give. */
export const discountForPod = (pod: OfferedPod): CommissionDiscount => discountOf(applicableOffers(pod));

/** The parts of a venue quote the re-split reads and writes. */
export interface QuoteParts {
  quoted_price?: number | null;
  venue_price?: number | null;
  gst_pct: number;
  platform_fee_pct: number;
  platform_fee: number;
  venue_payout: number;
  taxes?: number;
  total: number;
  gst_inclusive?: boolean;
  commission_inclusive?: boolean;
}

/** A stored quote as a plain object: a hydrated subdocument spreads to nothing. */
function plainQuote<T extends object>(quote: T): T {
  const hydrated = quote as T & { toObject?: () => T };
  return typeof hydrated.toObject === 'function' ? hydrated.toObject() : quote;
}

/**
 * A venue booking's agreed price with Duncit's venue commission reduced. The
 * price the host quoted stays as agreed; only how it splits changes. Commission
 * inside the price: the venue keeps what Duncit gives up. Commission on top:
 * the pod pays that much less. Settled by the same split that priced it.
 */
export function discountedQuote<T extends QuoteParts>(quote: T, discountPct: number): T {
  const reduces = discountPct > 0 && quote.platform_fee_pct > 0;
  if (!reduces) return quote;
  const plain = plainQuote(quote);
  const feePct = reduceRate(plain.platform_fee_pct, discountPct);
  const split = splitVenuePrice(Math.round(quotedPriceOf(plain) * 100), plain.gst_pct, feePct, inclusionOf(plain));
  return {
    ...plain,
    platform_fee_pct: feePct,
    platform_fee: split.feePaise / 100,
    venue_price: split.venuePricePaise / 100,
    taxes: split.taxesPaise / 100,
    venue_payout: split.payoutPaise / 100,
    total: split.totalPaise / 100,
  };
}

/**
 * A venue cost a client quotes back (what the venue is paid, and the commission
 * beside it) re-split at the reduced commission — the preview's twin of
 * {@link discountedQuote}, for callers that hold the two figures but not the
 * quote. Null commission is the legacy rule, where the rates already carry it.
 */
export function discountedVenueCost(
  cost: { amount: number; commissionOnTop: number | null },
  opts: { discountPct: number; feePct: number; gstPct: number; inclusion: Readonly<PriceInclusion> }
): { amount: number; commissionOnTop: number | null } {
  const reduces = opts.discountPct > 0;
  if (cost.commissionOnTop === null || cost.commissionOnTop <= 0 || !reduces) return cost;
  const payout = Math.round(cost.amount * 100);
  const fee = Math.round(cost.commissionOnTop * 100);
  const gst = Math.max(0, opts.gstPct);
  const share = opts.inclusion.gst_inclusive ? payout : Math.round((payout * 100) / (100 + gst));
  const quoted = opts.inclusion.commission_inclusive ? share + fee : share;
  const split = splitVenuePrice(quoted, gst, reduceRate(opts.feePct, opts.discountPct), opts.inclusion);
  return { amount: split.payoutPaise / 100, commissionOnTop: split.feePaise / 100 };
}

/** A campaign's status and dates as one answer. */
export function offerState(
  offer: { status: CommissionOfferStatus; starts_at: Date; ends_at: Date },
  now: Date = new Date()
): CommissionOfferState {
  if (offer.status !== 'ACTIVE') return offer.status;
  if (now < offer.starts_at) return 'SCHEDULED';
  return now > offer.ends_at ? 'ENDED' : 'RUNNING';
}

type Ranked = { discount_pct: number; components: readonly unknown[]; ends_at: Date };

/** The better of two promises first: the bigger total discount, then the one ending sooner. */
export function compareOffers(a: Ranked, b: Ranked): number {
  const worth = (o: Ranked) => o.discount_pct * o.components.length;
  return worth(b) - worth(a) || a.ends_at.getTime() - b.ends_at.getTime();
}

/** Whether an offer lowers any line further than these already do. */
export function addsDiscount(
  held: readonly Pick<PodCommissionOffer, 'discount_pct' | 'components'>[],
  offer: Pick<PodCommissionOffer, 'discount_pct' | 'components'>
): boolean {
  const without = discountOf(held);
  const withIt = discountOf([...held, offer]);
  return COMMISSION_COMPONENTS.some((c) => withIt[c] > without[c]);
}

/**
 * The offers one pod uses: the best HOST one, and the best VENUE one only when
 * it lowers a line the host's does not already lower as far — a use of a
 * venue's offer is never spent for nothing.
 */
export function pickOffersForPod<T extends PodCommissionOffer & { ends_at: Date }>(candidates: readonly T[]): T[] {
  const best = (kind: BeneficiaryKind) => candidates.filter((c) => c.kind === kind).sort(compareOffers)[0];
  const host = best('HOST');
  const venue = best('VENUE');
  if (!venue) return host ? [host] : [];
  if (!host) return [venue];
  return addsDiscount([host], venue) ? [host, venue] : [host];
}

/** What an offer cost, line by line: the standard settlement less the discounted one. */
export interface CommissionWaived {
  platform_fee: number;
  host_commission: number;
  venue_commission: number;
  club_admin: number;
  /** Platform fee + both commissions: what Duncit itself did not earn. */
  duncit_total: number;
}

export const NOTHING_WAIVED: Readonly<CommissionWaived> = Object.freeze({
  platform_fee: 0,
  host_commission: 0,
  venue_commission: 0,
  club_admin: 0,
  duncit_total: 0,
});

/** The Duncit lines of a settlement waterfall, in rupees. */
export interface DuncitLines {
  platform_fee_amount: number;
  host_commission_amount: number;
  venue_commission_amount: number;
  club_admin_amount: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The standard waterfall's Duncit lines less the discounted one's. A line the
 * offer does not reduce can come out NEGATIVE — with the platform fee waived,
 * the host's remainder grows and so does an unwaived commission on it — and is
 * kept so, since the total is what Duncit really gave up.
 */
export function waivedBetween(standard: DuncitLines, discounted: DuncitLines): CommissionWaived {
  const platform_fee = round2(standard.platform_fee_amount - discounted.platform_fee_amount);
  const host_commission = round2(standard.host_commission_amount - discounted.host_commission_amount);
  const venue_commission = round2(standard.venue_commission_amount - discounted.venue_commission_amount);
  return {
    platform_fee,
    host_commission,
    venue_commission,
    club_admin: round2(standard.club_admin_amount - discounted.club_admin_amount),
    duncit_total: round2(platform_fee + host_commission + venue_commission),
  };
}

const WAIVED_LINE = {
  PLATFORM_FEE: 'platform_fee',
  HOST_COMMISSION: 'host_commission',
  VENUE_COMMISSION: 'venue_commission',
  CLUB_ADMIN: 'club_admin',
} as const satisfies Record<CommissionComponent, Exclude<keyof CommissionWaived, 'duncit_total'>>;

type OfferTerms = Pick<PodCommissionOffer, 'discount_pct' | 'components'>;

/** Which of the offers gave the biggest discount on a line; the first on a tie or when none did. */
function winnerOn(component: CommissionComponent, offers: readonly OfferTerms[]): number {
  const pctOf = (offer: OfferTerms) => (offer.components.includes(component) ? offer.discount_pct : 0);
  let winner = 0;
  for (let i = 1; i < offers.length; i += 1) {
    if (pctOf(offers[i]) > pctOf(offers[winner])) winner = i;
  }
  return winner;
}

/**
 * One pod's waived money shared between the offers on it: each line goes to the
 * offer that gave the biggest discount on it (the first on a tie). A line no
 * offer reduced moves only because another did, so it stays with the first.
 * The parts always add up to the whole.
 */
export function shareWaived(offers: readonly OfferTerms[], waived: CommissionWaived): CommissionWaived[] {
  const shares: CommissionWaived[] = offers.map(() => ({ ...NOTHING_WAIVED }));
  if (shares.length === 0) return shares;
  for (const component of COMMISSION_COMPONENTS) {
    const line = WAIVED_LINE[component];
    shares[winnerOn(component, offers)][line] = waived[line];
  }
  return shares.map((share) => ({
    ...share,
    duncit_total: round2(share.platform_fee + share.host_commission + share.venue_commission),
  }));
}
