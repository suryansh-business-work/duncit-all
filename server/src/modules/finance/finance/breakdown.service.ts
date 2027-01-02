import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { isFreePod, PodModel } from '@modules/pods/pod/pod.model';
import { POD_LIVE_TAIL_MS } from '@modules/pods/pod/pod.lifecycle';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PaymentReleaseModel, type IPaymentRelease } from './paymentRelease.model';
import { getFinanceSettings } from './finance.model';
import { venueGstPct } from './gstRegistration';
import { venueRentGstPct } from './gstRates';
import { collectibleGstin } from '@modules/venues/venue/venue.tax';
import {
  collectedSplitForPod,
  freePodWaterfall,
  resolveEffectiveRates,
  venueCapacityCostForPod,
  venueTermsForPod,
  waivedOnLivePod,
  waterfallForAmount,
  SETTLEMENT_ENGINE_VERSION,
  type SettlementWaterfall,
} from './settlement.service';
import { payableSpots, type BreakdownRates } from './breakdown.math';
import { podExpenseSpend } from '@modules/finance/podExpense/podExpense.totals';
import { evaluatePodViability, type PodViability, type PodViabilityReason, type VenueCost } from './podViability';
import { ownVenueCommissionOf } from '@modules/venues/hostVenue/hostVenue.model';
import { hoursBetween, slotBasisOf, venueMinimumFor } from './bookingMinimum';
import { resolvePricingInclusion } from './pricingInclusion';
import { splitVenuePrice, type PriceInclusion } from '@modules/venues/venuePricing/venuePricing.split';
import {
  applicableOffers,
  applyDiscount,
  discountedVenueCost,
  discountOf,
  hasDiscount,
  NOTHING_WAIVED,
  type CommissionDiscount,
  type CommissionWaived,
  type PodCommissionOffer,
} from '@modules/engagement/commissionOffer/commissionOffer.rules';
import { discountForNextPod, offersForNextPod } from '@modules/engagement/commissionOffer/commissionOffer.live';
import { round2 } from '@utils/money';

export type SettlementStatus = 'LIVE' | 'PENDING_APPROVAL' | 'SETTLED';

/** Create-a-Pod earnings projection: what the host would take home if every
 * PAYABLE spot sells. The host's own seat is free, so payable = total - 1. */
export interface PodEarningsProjection {
  total_spots: number;
  payable_spots: number;
  /** The highest venue slot price the pod can still carry — see venueBudgetOf. */
  venue_budget: number;
  waterfall: SettlementWaterfall;
  /** True when the projection is for a FREE pod: nothing to earn, every figure
   * 0, and clients hide the calculation rather than print it. */
  is_free: boolean;
  /** The same projection at the venue booking's fewest guests, when asked for.
   * Shown as the low end of a range; viability is judged at capacity. */
  minimum?: PodEarningsProjection | null;
  /** The pod passes the create/edit economics guard (podViability): its ticket
   * money less Duncit's venue commission is more than the venue's minimum
   * business, it covers the venue, and the host earns more than ₹0. Always
   * true for a free pod. */
  viable: boolean;
  /** The first of those rules it breaks; null when viable. */
  viability_reason: PodViabilityReason | null;
  /** The fewest whole rupees per ticket that would make it viable, on the same
   * rules; null when no price up to ₹99,999 does, and for a free pod. */
  minimum_viable_ticket_price: number | null;
  /** The venue's minimum business for this booking (Partners > Fees & Minimum
   * Spend) that the ticket money was held to; 0 = none. */
  venue_min_business: number;
  /** The Loyalty commission offers this pod would be created with — every figure
   * above is already at their reduced rates. */
  commission_offers: PodCommissionOffer[];
  /** What the host earns more than at the standard rates, with every spot sold. */
  commission_saving: number;
}

/**
 * The most a venue's slot can cost before the host earns nothing: the pool
 * after GST, the platform fee and the club-admin cut. The venue's price comes
 * off that pool and the host owns the rest, so a slot priced AT it leaves a
 * host amount of 0 — which `assertViablePodEconomics` refuses. Stated on every
 * projection so a console can show the ceiling before a venue exists.
 */
function venueBudgetOf(waterfall: SettlementWaterfall): number {
  return round2(waterfall.pool_amount - waterfall.club_admin_amount);
}

/** One projection shape for every earnings preview: bill the payable spots
 * (the host's own seat is free) and run the unclamped waterfall, so a venue
 * that costs more than the pool shows as negative host earnings rather than
 * being quietly shrunk. */
function projectionFor(
  podAmount: number,
  noOfSpots: number,
  venuePrice: number,
  rates: BreakdownRates,
  commissionOnTop: number | null = null,
  minBusiness = 0
): PodEarningsProjection {
  // The same verdict the create/edit guard throws on, so a projection that
  // says viable is one the server accepts.
  const verdict = evaluatePodViability({
    podAmount,
    noOfSpots,
    rates,
    venue: { amount: venuePrice, commissionOnTop },
    minBusiness,
  });
  return {
    total_spots: Math.max(0, Math.floor(noOfSpots) || 0),
    payable_spots: verdict.paying_seats,
    venue_budget: venueBudgetOf(verdict.waterfall),
    waterfall: verdict.waterfall,
    is_free: false,
    viable: verdict.viable,
    viability_reason: verdict.reason,
    minimum_viable_ticket_price: verdict.minimum_viable_ticket_price,
    venue_min_business: verdict.min_business?.minimum ?? 0,
    commission_offers: [],
    commission_saving: 0,
  };
}

/**
 * The low end of a pod's earnings: only the venue booking's fewest guests come
 * (the host's seat among them), and the venue is paid its amount at that
 * minimum. Null when no minimum was asked for, or it is not below the spots.
 */
function minimumProjection(
  podAmount: number,
  noOfSpots: number,
  venueId: string | null | undefined,
  rates: BreakdownRates,
  atMinimum: { spots: number; venueAmount: number | null; commissionOnTop: number | null } | null | undefined,
  venuePrice: number,
  venueCommissionOnTop: number | null | undefined
): PodEarningsProjection | null {
  const spots = Math.floor(Number(atMinimum?.spots) || 0);
  if (!atMinimum || spots < 1 || spots >= noOfSpots) return null;
  const amount = assertPreviewInputs(spots, venueId, atMinimum.venueAmount ?? venuePrice);
  const onTop = Number(atMinimum.commissionOnTop ?? venueCommissionOnTop);
  return projectionFor(podAmount, spots, amount, rates, Number.isFinite(onTop) && onTop >= 0 ? onTop : null);
}

/** A free pod's projection: no ticket money, no venue amount, no negative host
 * figure — the host pays the venue off the platform. */
function freeProjection(noOfSpots: number): PodEarningsProjection {
  return {
    total_spots: Math.max(0, Math.floor(noOfSpots) || 0),
    payable_spots: 0,
    venue_budget: 0,
    waterfall: freePodWaterfall(),
    is_free: true,
    viable: true,
    viability_reason: null,
    minimum_viable_ticket_price: null,
    venue_min_business: 0,
    commission_offers: [],
    commission_saving: 0,
  };
}

/** The same projection at the offers' rates, saying what the host gains by them. */
function withOffers(
  discounted: PodEarningsProjection,
  standardVenue: VenueCost,
  standardRates: BreakdownRates,
  offers: readonly PodCommissionOffer[]
): PodEarningsProjection {
  if (offers.length === 0) return discounted;
  const before = waterfallForAmount(discounted.waterfall.amount, standardVenue.amount, standardRates, {
    clampVenueToPool: false,
    venueCommissionOnTopPaise:
      standardVenue.commissionOnTop === null ? null : Math.round(standardVenue.commissionOnTop * 100),
  });
  return {
    ...discounted,
    commission_offers: [...offers],
    commission_saving: round2(discounted.waterfall.host_receives - before.host_receives),
  };
}

/**
 * One projection per slot price at ONE rate lookup: what the venue would be
 * paid for that slot and what the host would be left with. The Auto Pod slot
 * picker lists a venue's free slots this way, so every choice carries its own
 * price tag before the venue commits — and a slot the pod's money cannot
 * cover (the same rule assertViablePodEconomics refuses on) is marked so.
 */
export async function venueSlotProjections(input: {
  hostUserId: string | null;
  venueId: string;
  podAmount: number;
  noOfSpots: number;
  slotPrices: number[];
}): Promise<
  { venue_receives: number; venue_commission_pct: number; host_receives: number; viable: boolean }[]
> {
  const discount = await discountForNextPod({ hostUserIds: [input.hostUserId], venueId: input.venueId });
  const rates = await resolveEffectiveRates({ hostUserId: input.hostUserId, venueId: input.venueId, discount });
  return input.slotPrices.map((price) => {
    const { waterfall } = projectionFor(input.podAmount, input.noOfSpots, price, rates);
    return {
      venue_receives: waterfall.venue_receives,
      venue_commission_pct: waterfall.venue_commission_pct,
      host_receives: waterfall.host_receives,
      viable: waterfall.host_receives > 0,
    };
  });
}

/** One row of the Step-4 "Suggested Ticket Prices" table. */
export interface SuggestedTicketPrice {
  price: number;
  host_receives: number;
}

// ₹x99 candidate ladder for suggestedTicketPrices: 99, 199, 299, … capped so a
// pathological venue price can never spin the loop unbounded.
const SUGGESTED_PRICE_FIRST = 99;
const SUGGESTED_PRICE_STEP = 100;
const SUGGESTED_PRICE_CAP = 99_999;
const SUGGESTED_PRICE_COUNT = 5;

export interface PodFinanceBreakdownView {
  pod_id: string;
  pod_title: string;
  settlement_status: SettlementStatus;
  /** true when rendered from a frozen v2 completion snapshot (never drifts). */
  frozen: boolean;
  bookings_count: number;
  collected_total: number;
  /** Coins spent across this pod's bookings, before any coin refund. */
  coins_redeemed_total: number;
  /** The coins inside collected_total at ₹1 each — Duncit-funded (see collectedSplitForPod). */
  coins_converted_total: number;
  /** Coins those bookings paid back to buyers as reward. */
  coins_earned_total: number;
  /** Smart Incentive discounts those bookings got — already off collected_total too. */
  smart_incentive_total: number;
  /** Money handed back to buyers on this pod, across every booking. */
  refunded_total: number;
  /** How many bookings got money back. */
  refunded_count: number;
  currency_symbol: string;
  has_venue: boolean;
  completed_at: string | null;
  waterfall: SettlementWaterfall;
  /** True for a free pod — the waterfall is all zeros and is not to be drawn. */
  is_free: boolean;
  /** The commission offers on this pod, and what they take off Duncit's lines. */
  commission_offers: PodCommissionOffer[];
  commission_waived: CommissionWaived;
}

export interface EarningsSummary {
  currency_symbol: string;
  lifetime_earnings: number;
  pending_amount: number;
  pods_completed: number;
  this_month_earnings: number;
}

export interface HostStatusCounts {
  upcoming: number;
  ongoing: number;
  completed: number;
  cancelled: number;
}

export interface HostMonthlyEarning {
  /** "YYYY-MM" bucket key. */
  month: string;
  total: number;
}

export interface HostInsights {
  status_counts: HostStatusCounts;
  monthly_earnings: HostMonthlyEarning[];
}

export interface FinanceStat {
  total: number;
  this_month: number;
  last_month: number;
  mom_change_pct: number;
}

export interface FinanceDashboardStats {
  currency_symbol: string;
  total_revenue: FinanceStat;
  duncit_revenue: FinanceStat;
  gst_collected: FinanceStat;
  pending_payouts: FinanceStat;
  completed_payouts: FinanceStat;
  /** What Duncit itself spent to run pods (Finance > Pod Expenses). */
  pod_expenses: FinanceStat;
}

const monthWindows = (now = new Date()) => {
  const thisStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { thisStart, lastStart };
};

/** Month-over-month % change; +100 when growing from zero. Exported for tests. */
export const momPct = (thisMonth: number, lastMonth: number) => {
  if (lastMonth > 0) return round2(((thisMonth - lastMonth) / lastMonth) * 100);
  return thisMonth > 0 ? 100 : 0;
};

const stat = (total: number, thisMonth: number, lastMonth: number): FinanceStat => ({
  total: round2(total),
  this_month: round2(thisMonth),
  last_month: round2(lastMonth),
  mom_change_pct: momPct(round2(thisMonth), round2(lastMonth)),
});

/** Rebuild the waterfall from a frozen v2 HOST_PAYMENT snapshot (+ its sibling
 * VENUE_BILLING release for the venue side). v2 snapshots are written complete
 * by settlementToBreakdown, so fields are read directly. Frozen numbers never
 * drift when rates change after settlement. */
function waterfallFromSnapshot(hostRelease: IPaymentRelease, venueRelease: IPaymentRelease | null): SettlementWaterfall {
  const b = hostRelease.breakdown!;
  const vb = venueRelease?.breakdown ?? null;
  // The waterfall was computed from the ATTENDANCE basis, so that is the top
  // line it reconciles against — collected_total is the whole pod's money and
  // rendering it above attendance-based lines broke the invariant (and skewed
  // host_earn_pct). Older snapshots without attended_total fall back.
  const amount = b.attended_total || b.collected_total;
  return {
    version: b.version,
    amount,
    gst_pct: b.gst_pct,
    gst_amount: b.gst_amount,
    net_amount: b.net_amount,
    platform_fee_pct: b.platform_fee_pct,
    platform_fee_amount: b.platform_fee_amount,
    pool_amount: b.pool_amount,
    club_admin_pct: b.club_admin_pct ?? 0,
    club_admin_amount: b.club_admin_amount ?? 0,
    venue_amount: vb ? vb.share_amount : 0,
    venue_commission_pct: vb ? vb.commission_pct : 0,
    venue_commission_amount: vb ? vb.commission_amount : 0,
    venue_receives: vb ? vb.payout_amount : 0,
    host_amount: b.share_amount,
    host_commission_pct: b.commission_pct,
    host_commission_amount: b.commission_amount,
    host_receives: b.payout_amount,
    duncit_revenue: b.duncit_revenue,
    host_earn_pct: amount > 0 ? round2((b.payout_amount / amount) * 100) : 0,
  };
}

/** Shared input validation for the create-pod money previews
 * (potentialPodEarnings / suggestedTicketPrices). Returns the venue price that
 * actually applies: the given amount with a venue selected, 0 otherwise. */
function assertPreviewInputs(
  noOfSpots: number,
  venueId?: string | null,
  venueAmount?: number | null
): number {
  if (!Number.isFinite(noOfSpots) || noOfSpots < 0) {
    throw new GraphQLError('Spots must be 0 or more', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const venuePrice = venueAmount ?? 0;
  if (!Number.isFinite(venuePrice) || venuePrice < 0) {
    throw new GraphQLError('Venue amount must be 0 or more', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (venueId && !Types.ObjectId.isValid(venueId)) {
    throw new GraphQLError('Invalid venue', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return venueId ? venuePrice : 0;
}

/**
 * What an open slot costs once it is booked, as venuePricing.freezeSlotPrice
 * freezes it: Duncit's venue commission on the slot's price, inside that price
 * (the venue is paid the rest) or on top of it, by the commission switch. The
 * slot's price carries no GST line of its own. Rupees, paise-exact (half-up).
 */
function openSlotCost(price: number, rates: BreakdownRates, inclusion: PriceInclusion): VenueCost {
  const split = splitVenuePrice(Math.round(price * 100), 0, rates.venue_commission_percent, inclusion);
  return { amount: split.payoutPaise / 100, commissionOnTop: split.feePaise / 100 };
}

/**
 * Reduces a quoted venue cost by the venue-commission discount, the way the
 * settlement re-splits the frozen quote. Identity without one, so a preview with
 * no offer reads nothing more than it did. GST belongs to an offer's quote only:
 * an open slot's price carries no GST line of its own.
 */
async function venueCostReducer(opts: {
  hostUserId: string | null;
  venueId?: string | null;
  discount: CommissionDiscount;
  standardRates: BreakdownRates;
  isOffer: boolean;
}): Promise<(cost: VenueCost) => VenueCost> {
  const reduces = opts.discount.VENUE_COMMISSION > 0;
  if (!opts.venueId || !reduces) return (cost) => cost;
  const [inclusion, fs, venue] = await Promise.all([
    resolvePricingInclusion({ hostUserId: opts.hostUserId, venueId: opts.venueId }),
    getFinanceSettings(),
    VenueModel.findById(opts.venueId).select('gstin tax_profile.registration').lean(),
  ]);
  // An offer's GST is the VENUE's, inside its agreed price — the same rate its
  // quote used (venuePricing moneyRates): none without the venue's GSTIN,
  // whatever Duncit's own GST registration says about the ticket.
  const offerGstPct = venueGstPct(venueRentGstPct(fs), collectibleGstin(venue));
  return (cost) =>
    discountedVenueCost(cost, {
      discountPct: opts.discount.VENUE_COMMISSION,
      feePct: opts.standardRates.venue_commission_percent,
      gstPct: opts.isOffer ? offerGstPct : 0,
      inclusion,
    });
}

/** The fewest-guests end of a preview with its venue cost reduced the same way. */
function reducedMinimum(
  atMinimum: { spots: number; venueAmount: number | null; commissionOnTop: number | null },
  full: VenueCost,
  reduce: (cost: VenueCost) => VenueCost
) {
  const venue = reduce({
    amount: atMinimum.venueAmount ?? full.amount,
    commissionOnTop: atMinimum.commissionOnTop ?? full.commissionOnTop,
  });
  return { spots: atMinimum.spots, venueAmount: venue.amount, commissionOnTop: venue.commissionOnTop };
}

/** What the create/edit economics guard is told about a pod. */
export interface ViabilityGuardInput {
  hostUserId: string | null;
  podAmount: number;
  noOfSpots: number;
  venueId?: string | null;
  /** What the venue costs with every spot filled. */
  venueAmount?: number | null;
  /** The venue price is an open slot whose price freezes with Duncit's
   * commission when it is booked — inside that price or on top of it, by the
   * host's / venue's commission switch (openSlotCost) — exactly as it settles. */
  commissionOnTop?: boolean;
  /** A frozen booking's own commission on top, in rupees — wins over the
   * percentage `commissionOnTop` would apply. */
  commissionOnTopAmount?: number | null;
  /** The venue's minimum business for this booking (bookingMinimum), in
   * rupees; the ticket money less Duncit's venue commission must be MORE. */
  minBusiness?: number | null;
  /** What the pod's commission offers take off Duncit's lines. Left out, the
   * offers this host and venue would create a pod with right now; null = none. */
  discount?: Readonly<CommissionDiscount> | null;
  /** The own-venue commission, when the pod is at the host's own venue. */
  hostCommissionPct?: number | null;
}

export const breakdownService = {
  /**
   * The complete financial breakdown for one pod. Settled/submitted pods with a
   * v2 snapshot render the frozen numbers; everything else computes live from
   * the money collected and the currently-effective dynamic rates.
   */
  async podFinanceBreakdown(podDocId: string): Promise<PodFinanceBreakdownView> {
    if (!Types.ObjectId.isValid(podDocId)) {
      throw new GraphQLError('Invalid pod', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // Cancelled pods are soft-deleted and every pod read strips them, so the
    // breakdown answered "Pod not found" for exactly the pod whose money most
    // needs explaining — seats were sold and then refunded. Opt in, like the
    // admin pod page itself does with include_deleted.
    const pod = await PodModel.findById(podDocId)
      .select('pod_title pod_hosts_id venue_id venue_slot_id completed_at pod_type commission_offers host_venue.commission_pct')
      .setOptions({ includeDeleted: true });
    if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });

    const fs = await getFinanceSettings();
    const { total: collected, coins: coinsConverted } = await collectedSplitForPod(pod._id);
    const bookings = await PaymentModel.countDocuments({ pod_id: pod._id, status: 'SUCCESS' });
    // Coins — and the Smart Incentive discounts — on the SAME set of payments
    // `collectedSplitForPod` counts, so the figures always describe one population
    // of bookings.
    const [coinTotals] = await PaymentModel.aggregate<{
      redeemed: number;
      earned: number;
      smart_incentive: number;
    }>([
      { $match: { pod_id: pod._id, status: 'SUCCESS' } },
      {
        $group: {
          _id: null,
          redeemed: { $sum: { $ifNull: ['$coins_redeemed', 0] } },
          earned: { $sum: { $ifNull: ['$coins_earned', 0] } },
          smart_incentive: { $sum: { $ifNull: ['$smart_incentive_amount', 0] } },
        },
      },
    ]);

    // Money handed back. A cancelled pod refunds every booking, which flips
    // it off SUCCESS — so `collected` is 0 and, unexplained, the card reads
    // "₹0 collected" on a pod whose page says six people were in it. Keyed on
    // the refunded amount rather than on status, so a Backout's PARTIAL refund
    // against a still-SUCCESS booking is counted too.
    const [refundTotals] = await PaymentModel.aggregate<{ total: number; count: number }>([
      { $match: { pod_id: pod._id, 'metadata.refunded_amount': { $gt: 0 } } },
      {
        $group: {
          _id: null,
          total: { $sum: { $ifNull: ['$metadata.refunded_amount', 0] } },
          count: { $sum: 1 },
        },
      },
    ]);

    const hostRelease = await PaymentReleaseModel.findOne({
      pod_id: pod._id,
      kind: 'HOST_PAYMENT',
      status: { $in: ['PENDING', 'APPROVED'] },
    }).sort({ created_at: -1 });

    let settlementStatus: SettlementStatus = 'LIVE';
    if (hostRelease) settlementStatus = hostRelease.status === 'APPROVED' ? 'SETTLED' : 'PENDING_APPROVAL';

    // A free pod has no money to break down. It completes without a payout
    // release, so its completion stamp is what says it is settled.
    const free = isFreePod(pod);
    if (free && !hostRelease && pod.completed_at) settlementStatus = 'SETTLED';

    const frozen =
      !free && !!hostRelease?.breakdown && hostRelease.breakdown.version >= SETTLEMENT_ENGINE_VERSION;
    let waterfall: SettlementWaterfall;
    let waived: CommissionWaived = { ...NOTHING_WAIVED };
    const offers = free ? [] : applicableOffers(pod);
    if (free) {
      waterfall = freePodWaterfall();
    } else if (frozen) {
      const venueRelease = await PaymentReleaseModel.findOne({
        pod_id: pod._id,
        kind: 'VENUE_BILLING',
        status: { $in: ['PENDING', 'APPROVED'] },
      }).sort({ created_at: -1 });
      waterfall = waterfallFromSnapshot(hostRelease, venueRelease);
      waived = hostRelease.breakdown?.commission_waived ?? waived;
    } else {
      const standardRates = await resolveEffectiveRates({
        hostUserId: pod.pod_hosts_id?.[0] ?? null,
        venueId: pod.venue_id ?? null,
        hostCommissionPct: ownVenueCommissionOf(pod),
      });
      const rates = applyDiscount(standardRates, discountOf(offers));
      // Live view: the venue side is its booked slot price (Partners portal);
      // no bill has been entered yet, so legacy pods without a slot show 0.
      // Unclamped like settlement itself — the venue is owed its booked price,
      // so the live view must quote the same venue money completion will pay
      // (a shortfall shows as a negative host amount here too).
      const venue = await venueTermsForPod(pod);
      waterfall = waterfallForAmount(collected, venue.amount, rates, venue.options);
      waived = await waivedOnLivePod(pod, collected, waterfall, standardRates);
    }

    return {
      pod_id: String(pod._id),
      pod_title: pod.pod_title,
      coins_redeemed_total: coinTotals?.redeemed ?? 0,
      coins_converted_total: coinsConverted,
      coins_earned_total: coinTotals?.earned ?? 0,
      smart_incentive_total: round2(coinTotals?.smart_incentive ?? 0),
      refunded_total: round2(refundTotals?.total ?? 0),
      refunded_count: refundTotals?.count ?? 0,
      settlement_status: settlementStatus,
      frozen,
      bookings_count: bookings,
      collected_total: collected,
      currency_symbol: fs.currency_symbol,
      has_venue: !!pod.venue_id,
      completed_at: (pod as any).completed_at?.toISOString?.() ?? null,
      waterfall,
      is_free: free,
      commission_offers: offers,
      commission_waived: waived,
    };
  },

  /** Whether the viewer may see a pod's breakdown: its host or its venue's owner
   * (admins are checked by the resolver before calling). */
  async canViewPodBreakdown(podDocId: string, userId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(podDocId)) return false;
    const pod = await PodModel.findById(podDocId)
      .select('pod_hosts_id venue_id')
      .setOptions({ includeDeleted: true });
    if (!pod) return false;
    if (pod.pod_hosts_id.some((id) => String(id) === userId)) return true;
    if (!pod.venue_id) return false;
    const venue = await VenueModel.findById(pod.venue_id).select('owner_user_id');
    return String(venue?.owner_user_id ?? '') === userId;
  },

  /** Potential earnings for the create-pod preview. `podAmount` is the
   * GST-inclusive ticket price PER SPOT; the pod is billed on payable spots
   * (total - 1) because the host's own seat is free. Uses the calling host's
   * effective rates (+ the chosen venue's commission); venueAmount is the picked
   * slot's price (Partners portal). */
  async potentialPodEarnings(
    hostUserId: string,
    podAmount: number,
    noOfSpots: number,
    venueId?: string | null,
    venueAmount?: number | null,
    podType?: string | null,
    venueCommissionOnTop?: number | null,
    atMinimum?: { spots: number; venueAmount: number | null; commissionOnTop: number | null } | null,
    /** How the booking pays the venue (an offer's model) and for how many hours —
     * what the venue's minimum business is worked out from. Left out (an app
     * from before it was sent): only the venue's minimum spend applies. */
    venueBooking?: { model?: string | null; hours?: number | null; hostCommissionPct?: number | null } | null,
    /** The offers an EXISTING pod already holds. Left out, the ones this host and
     * venue would create their next pod with. */
    heldOffers?: readonly PodCommissionOffer[]
  ): Promise<PodEarningsProjection> {
    if (!Number.isFinite(podAmount) || podAmount < 0) {
      throw new GraphQLError('Amount must be 0 or more', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const venuePrice = assertPreviewInputs(noOfSpots, venueId, venueAmount);
    // Only an explicit FREE answers free — a caller that names no type gets the
    // paid projection exactly as before.
    if (isFreePod({ pod_type: podType })) return freeProjection(noOfSpots);
    const [standardRates, offers, minBusiness] = await Promise.all([
      resolveEffectiveRates({ hostUserId, venueId: venueId ?? null, hostCommissionPct: venueBooking?.hostCommissionPct }),
      heldOffers ?? offersForNextPod({ hostUserIds: [hostUserId], venueId }),
      venueMinimumFor(venueId, {
        model: venueBooking?.model ?? null,
        guests: noOfSpots,
        hours: Math.max(0, Number(venueBooking?.hours) || 0),
      }),
    ]);
    // PREVIEW: the venue's fixed price is NEVER auto-reduced to fit the pool
    // — a shortfall renders as negative host earnings so the clients can show
    // the real gap. Settlement runs the same unclamped branch. An instant
    // booking previews exactly as it will settle: commission on top (v3).
    const onTop = Number(venueCommissionOnTop);
    const quoted: VenueCost = { amount: venuePrice, commissionOnTop: Number.isFinite(onTop) && onTop >= 0 ? onTop : null };
    const discount = discountOf(offers);
    const rates = applyDiscount(standardRates, discount);
    // The offers the pod would be created with, applied to what the client
    // quoted for the venue exactly as the settlement will apply them.
    const reduce = await venueCostReducer({
      hostUserId,
      venueId,
      discount,
      standardRates,
      isOffer: !!venueBooking?.model,
    });
    const venue = reduce(quoted);
    const atMost = withOffers(
      projectionFor(podAmount, noOfSpots, venue.amount, rates, venue.commissionOnTop, minBusiness),
      quoted,
      standardRates,
      offers
    );
    const minimum = atMinimum
      ? reducedMinimum(atMinimum, { amount: venuePrice, commissionOnTop: quoted.commissionOnTop }, reduce)
      : null;
    const fewest = minimumProjection(podAmount, noOfSpots, venueId, rates, minimum, venue.amount, venue.commissionOnTop);
    return fewest ? { ...atMost, minimum: fewest } : atMost;
  },

  /**
   * The admin consoles' projection for a pod being WRITTEN there.
   *
   * Two things differ from a host's own preview. The rates are the chosen
   * host's, not the caller's — an admin is not the host — and with no host
   * chosen they are the platform defaults, which is what `validateTemplate`
   * checks an Auto Pod against before anyone enrols; the console must show the
   * same picture the save is judged on. And the venue's money is read from the
   * slot document rather than sent by the client: the editor only holds the
   * slot's id, and the booked slot of a pod being edited is no longer in any
   * list the form reads.
   */
  async adminPotentialPodEarnings(input: {
    hostUserId: string | null;
    podAmount: number;
    noOfSpots: number;
    venueId?: string | null;
    venueSlotId?: string | null;
    podType?: string | null;
  }): Promise<PodEarningsProjection> {
    const { hostUserId, podAmount, noOfSpots } = input;
    if (!Number.isFinite(podAmount) || podAmount < 0) {
      throw new GraphQLError('Amount must be 0 or more', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    assertPreviewInputs(noOfSpots, input.venueId, 0);
    if (hostUserId && !Types.ObjectId.isValid(hostUserId)) {
      throw new GraphQLError('Invalid host', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (input.venueSlotId && !Types.ObjectId.isValid(input.venueSlotId)) {
      throw new GraphQLError('Invalid slot', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (isFreePod({ pod_type: input.podType })) return freeProjection(noOfSpots);
    const venueId = input.venueId ?? null;
    const [standardRates, offers] = await Promise.all([
      resolveEffectiveRates({ hostUserId, venueId }),
      offersForNextPod({ hostUserIds: [hostUserId], venueId }),
    ]);
    const discount = discountOf(offers);
    const rates = applyDiscount(standardRates, discount);
    if (!venueId) {
      return withOffers(
        projectionFor(podAmount, noOfSpots, 0, rates),
        { amount: 0, commissionOnTop: null },
        standardRates,
        offers
      );
    }
    // Priced as the pod settles: a frozen booking's own commission ON TOP of
    // the venue's money. Leaving it out is what showed an Admin −₹11.89 for a
    // pod that settled at −₹15.89. A slot with no frozen price yet freezes with
    // the venue's commission inside its price or on top when it is booked —
    // create's own rule (openSlotCost).
    const slotId = input.venueSlotId ? new Types.ObjectId(input.venueSlotId) : null;
    const [cost, slot] = await Promise.all([
      venueCapacityCostForPod({ venue_id: new Types.ObjectId(venueId), venue_slot_id: slotId, no_of_spots: noOfSpots }),
      slotId ? VenueSlotModel.findById(slotId).select('price_basis pricing_mode start_at end_at').lean() : null,
    ]);
    const minBusiness = await venueMinimumFor(venueId, {
      model: slotBasisOf(slot),
      guests: noOfSpots,
      hours: hoursBetween(slot?.start_at, slot?.end_at),
    });
    const openSlot = cost.commissionOnTop == null && !!slotId;
    const inclusion = openSlot || hasDiscount(discount) ? await resolvePricingInclusion({ hostUserId, venueId }) : null;
    const booked: VenueCost = { amount: cost.amount, commissionOnTop: cost.commissionOnTop };
    const standardVenue = openSlot && inclusion ? openSlotCost(cost.amount, standardRates, inclusion) : booked;
    const reduce = await venueCostReducer({ hostUserId, venueId, discount, standardRates, isOffer: !openSlot });
    const venue = openSlot && inclusion ? openSlotCost(cost.amount, rates, inclusion) : reduce(booked);
    return withOffers(
      projectionFor(podAmount, noOfSpots, venue.amount, rates, venue.commissionOnTop, minBusiness),
      standardVenue,
      standardRates,
      offers
    );
  },

  /**
   * The same projection for a signed-OUT visitor — the marketing site's
   * earnings estimator.
   *
   * Identical maths to potentialPodEarnings, run at the platform's DEFAULT
   * rates because there is no host to personalise for: no host commission
   * override, no venue's negotiated commission. The venue's cost is taken as a
   * plain rupee amount the visitor types, since a public page has no venue to
   * resolve a slot price from. That makes this an ESTIMATE at standard rates,
   * which is what the page says it is — and it is still the platform's own
   * waterfall, never a percentage copied into a website.
   */
  async publicPodEarningsEstimate(
    podAmount: number,
    noOfSpots: number,
    venueAmount?: number | null
  ): Promise<PodEarningsProjection> {
    if (!Number.isFinite(podAmount) || podAmount < 0) {
      throw new GraphQLError('Amount must be 0 or more', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const venuePrice = venueAmount ?? 0;
    if (!Number.isFinite(venuePrice) || venuePrice < 0) {
      throw new GraphQLError('Venue amount must be 0 or more', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    if (!Number.isFinite(noOfSpots) || noOfSpots < 0) {
      throw new GraphQLError('Spots must be 0 or more', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const rates = await resolveEffectiveRates({ hostUserId: null, venueId: null });
    // Same preview rule as the app: a venue that costs more than the pool
    // shows as a negative host payout rather than being quietly clamped.
    return projectionFor(podAmount, noOfSpots, venuePrice, rates);
  },

  /** Step-4 "Suggested Ticket Prices": walks the ₹x99 ladder (99, 199, 299, …)
   * at the caller's effective rates and returns the first candidates whose
   * projected host payout is STRICTLY positive (an exactly-₹0 payout is never
   * suggested) — up to 5 rows, fewer near the ₹99,999 cap, empty when no
   * candidate earns the host anything (unset spots, or a venue price no
   * candidate can cover). Same input surface as potentialPodEarnings minus the
   * ticket price. */
  async suggestedTicketPrices(
    hostUserId: string,
    noOfSpots: number,
    venueId?: string | null,
    venueAmount?: number | null,
    /** The own-venue commission, when the pod is at the host's own venue. */
    hostCommissionPct?: number | null
  ): Promise<SuggestedTicketPrice[]> {
    const venuePrice = assertPreviewInputs(noOfSpots, venueId, venueAmount);
    const billable = payableSpots(noOfSpots);
    if (billable <= 0) return [];
    const discount = await discountForNextPod({ hostUserIds: [hostUserId], venueId });
    const rates = await resolveEffectiveRates({ hostUserId, venueId: venueId ?? null, discount, hostCommissionPct });
    const rows: SuggestedTicketPrice[] = [];
    for (
      let price = SUGGESTED_PRICE_FIRST;
      price <= SUGGESTED_PRICE_CAP && rows.length < SUGGESTED_PRICE_COUNT;
      price += SUGGESTED_PRICE_STEP
    ) {
      const waterfall = waterfallForAmount(round2(price * billable), venuePrice, rates, {
        clampVenueToPool: false,
      });
      if (waterfall.host_receives > 0) {
        rows.push({ price, host_receives: waterfall.host_receives });
      }
    }
    return rows;
  },

  /**
   * Create/edit guard shared by every paid-pod write — create (all consoles,
   * the app and MCP), host resubmit, a portal edit, an Auto Pod claim and a
   * change-request assignment. A PAID pod at full capacity must (a) bring the
   * venue more than its minimum business after Duncit's venue commission,
   * (b) cover the venue's price with its ticket money and (c) leave the host a
   * strictly positive payout. Free pods (amount 0) are exempt. Settlement NEVER
   * calls this — already-created shortfall pods still settle.
   */
  async assertViablePodEconomics(input: ViabilityGuardInput): Promise<void> {
    const podAmount = Number(input.podAmount) || 0;
    if (podAmount <= 0) return;
    const verdict = await breakdownService.podViability(input);
    if (verdict.viable) return;
    const minPrice = verdict.minimum_viable_ticket_price;
    const floor = verdict.min_business;
    const extensions = {
      code: 'BAD_USER_INPUT',
      reason: verdict.reason,
      minimum_viable_ticket_price: minPrice,
      venue_min_business: floor?.minimum ?? 0,
    };
    const raiseTo = minPrice === null ? '' : ` The lowest ticket price that works is ₹${minPrice}.`;
    if (verdict.reason === 'BELOW_MIN_BUSINESS' && floor) {
      throw new GraphQLError(
        `This venue's minimum business is ₹${floor.minimum}. Your ticket money ₹${floor.ticket_money} less Duncit's commission ₹${floor.commission} comes to ₹${floor.net}, which must be more than that. Increase the ticket price or the spots.${raiseTo}`,
        { extensions }
      );
    }
    if (verdict.reason === 'VENUE_NOT_COVERED') {
      throw new GraphQLError(
        `Total pod value is less than the venue price. Increase the ticket price so the pod covers the venue.${raiseTo}`,
        { extensions }
      );
    }
    throw new GraphQLError(
      `Estimated host earnings are ₹0 for this ticket price. Increase the ticket price to earn from this pod.${raiseTo}`,
      { extensions }
    );
  },

  /**
   * The verdict assertViablePodEconomics acts on, for callers that report it
   * instead of throwing (the projections, the cancellation sweep). Resolves the
   * rates; every figure comes from the one waterfall (podViability.ts).
   */
  async podViability(input: ViabilityGuardInput): Promise<PodViability> {
    const discount =
      input.discount === undefined
        ? await discountForNextPod({ hostUserIds: [input.hostUserId], venueId: input.venueId })
        : input.discount;
    const rates = await resolveEffectiveRates({
      hostUserId: input.hostUserId,
      venueId: input.venueId ?? null,
      discount,
      hostCommissionPct: input.hostCommissionPct,
    });
    const venueAmount = input.venueId ? Math.max(0, Number(input.venueAmount) || 0) : 0;
    let venue: VenueCost;
    if (input.commissionOnTopAmount !== undefined && input.commissionOnTopAmount !== null) {
      venue = { amount: venueAmount, commissionOnTop: Math.max(0, Number(input.commissionOnTopAmount) || 0) };
    } else if (input.commissionOnTop && input.venueId) {
      // An open slot freezes with the venue's commission inside its price or on top.
      const inclusion = await resolvePricingInclusion({ hostUserId: input.hostUserId, venueId: input.venueId });
      venue = openSlotCost(venueAmount, rates, inclusion);
    } else {
      venue = { amount: venueAmount, commissionOnTop: null };
    }
    return evaluatePodViability({
      podAmount: Math.max(0, Number(input.podAmount) || 0),
      noOfSpots: Number(input.noOfSpots) || 0,
      rates,
      venue,
      minBusiness: input.venueId ? input.minBusiness : 0,
    });
  },

  /** Host Studio dashboard summary — lifetime/pending/this-month payout totals
   * from the host's own HOST_PAYMENT releases. */
  async hostEarningsSummary(userId: string): Promise<EarningsSummary> {
    const fs = await getFinanceSettings();
    return summaryFor(fs.currency_symbol, { kind: 'HOST_PAYMENT', host_user_id: new Types.ObjectId(userId) });
  },

  /** Host Insights charts (Host Studio dashboard): the pod-status distribution
   * — including CANCELLED (soft-deleted) pods that every other host read hides —
   * plus the host's monthly payout totals for the last `months` months. */
  async hostInsights(userId: string, months: number): Promise<HostInsights> {
    const uid = new Types.ObjectId(userId);
    const [status_counts, monthly_earnings] = await Promise.all([
      hostStatusCounts(uid),
      hostMonthlyEarnings(uid, months),
    ]);
    return { status_counts, monthly_earnings };
  },

  /** Venue Earnings dashboard summary across every venue the user owns. */
  async venueEarningsSummary(userId: string): Promise<EarningsSummary> {
    const fs = await getFinanceSettings();
    const venues = await VenueModel.find({ owner_user_id: new Types.ObjectId(userId) }).select('_id');
    if (venues.length === 0) {
      return {
        currency_symbol: fs.currency_symbol,
        lifetime_earnings: 0,
        pending_amount: 0,
        pods_completed: 0,
        this_month_earnings: 0,
      };
    }
    return summaryFor(fs.currency_symbol, {
      kind: 'VENUE_BILLING',
      venue_id: { $in: venues.map((v) => v._id) },
    });
  },

  /** Finance dashboard KPI cards: totals + month-over-month deltas, all
   * server-aggregated (revenue/GST from Payments, payouts from releases,
   * Duncit revenue from settlement snapshots — v2 pod-level, v1 host-side). */
  async dashboardStats(): Promise<FinanceDashboardStats> {
    const fs = await getFinanceSettings();
    const { thisStart, lastStart } = monthWindows();

    // Callers only ever pass all-time (no window), this-month (from only), or
    // last-month (from + to) — so the window key exists exactly when `from` does.
    const window = (from?: Date, to?: Date) =>
      from ? { $gte: from, ...(to ? { $lt: to } : {}) } : null;

    const paymentAgg = async (from?: Date, to?: Date) => {
      const range = window(from, to);
      const match: any = { status: 'SUCCESS', ...(range ? { created_at: range } : {}) };
      const rows = await PaymentModel.aggregate([
        { $match: match },
        { $group: { _id: null, total: { $sum: '$total' }, gst: { $sum: '$gst_amount' } } },
      ]);
      return { total: rows[0]?.total ?? 0, gst: rows[0]?.gst ?? 0 };
    };

    const releaseAgg = async (match: any, sumExpr: any, dateField: string, from?: Date, to?: Date) => {
      const range = window(from, to);
      const fullMatch: any = { ...match, ...(range ? { [dateField]: range } : {}) };
      const rows = await PaymentReleaseModel.aggregate([
        { $match: fullMatch },
        { $group: { _id: null, total: { $sum: sumExpr } } },
      ]);
      return rows[0]?.total ?? 0;
    };

    // Duncit revenue per settled pod: v2 snapshots carry the pod-level total on
    // the HOST_PAYMENT release; v1 host snapshots approximate it host-side.
    const duncitExpr = {
      $cond: [
        { $gte: ['$breakdown.version', SETTLEMENT_ENGINE_VERSION] },
        { $ifNull: ['$breakdown.duncit_revenue', 0] },
        { $ifNull: ['$breakdown.duncit_amount', 0] },
      ],
    };
    const approvedHost = { kind: 'HOST_PAYMENT', status: 'APPROVED', breakdown: { $ne: null } };
    const approvedAll = { status: 'APPROVED' };
    const pendingAll = { status: 'PENDING' };
    const approvedExpr = { $ifNull: ['$approved_amount', '$amount_requested'] };
    const requestedExpr = '$amount_requested';

    const [payAll, payThis, payLast] = await Promise.all([
      paymentAgg(),
      paymentAgg(thisStart),
      paymentAgg(lastStart, thisStart),
    ]);
    const [duncitAll, duncitThis, duncitLast] = await Promise.all([
      releaseAgg(approvedHost, duncitExpr, 'reviewed_at'),
      releaseAgg(approvedHost, duncitExpr, 'reviewed_at', thisStart),
      releaseAgg(approvedHost, duncitExpr, 'reviewed_at', lastStart, thisStart),
    ]);
    const [pendAll, pendThis, pendLast] = await Promise.all([
      releaseAgg(pendingAll, requestedExpr, 'requested_at'),
      releaseAgg(pendingAll, requestedExpr, 'requested_at', thisStart),
      releaseAgg(pendingAll, requestedExpr, 'requested_at', lastStart, thisStart),
    ]);
    const [doneAll, doneThis, doneLast] = await Promise.all([
      releaseAgg(approvedAll, approvedExpr, 'reviewed_at'),
      releaseAgg(approvedAll, approvedExpr, 'reviewed_at', thisStart),
      releaseAgg(approvedAll, approvedExpr, 'reviewed_at', lastStart, thisStart),
    ]);
    // Pod spend is dated by when the money LEFT (the expense date), not when
    // the row was typed — a bill entered late still belongs to its own month.
    const [podExAll, podExThis, podExLast] = await Promise.all([
      podExpenseSpend(),
      podExpenseSpend(thisStart),
      podExpenseSpend(lastStart, thisStart),
    ]);

    return {
      currency_symbol: fs.currency_symbol,
      total_revenue: stat(payAll.total, payThis.total, payLast.total),
      gst_collected: stat(payAll.gst, payThis.gst, payLast.gst),
      duncit_revenue: stat(duncitAll, duncitThis, duncitLast),
      pending_payouts: stat(pendAll, pendThis, pendLast),
      completed_payouts: stat(doneAll, doneThis, doneLast),
      pod_expenses: stat(podExAll, podExThis, podExLast),
    };
  },
};

const monthKey = (year: number, month: number): string => `${year}-${String(month).padStart(2, '0')}`;

/** Classifies one pod into a donut bucket. Cancelled = soft-deleted; Completed =
 * finance-settled OR past its end time; then Ongoing vs Upcoming by start time.
 * Exported: the Partners venue-pods list derives its status the same way. */
export function bucketForPod(
  pod: {
    pod_date_time?: Date | null;
    pod_end_date_time?: Date | null;
    completed_at?: Date | null;
    deleted_at?: Date | null;
  },
  now: number
): keyof HostStatusCounts {
  if (pod.deleted_at) return 'cancelled';
  const start = pod.pod_date_time ? new Date(pod.pod_date_time).getTime() : Number.NaN;
  if (Number.isNaN(start)) return 'upcoming';
  const end = pod.pod_end_date_time ? new Date(pod.pod_end_date_time).getTime() : start + POD_LIVE_TAIL_MS;
  if (pod.completed_at || now > end) return 'completed';
  if (now >= start) return 'ongoing';
  return 'upcoming';
}

/** Pod-status distribution for a host, INCLUDING soft-deleted (cancelled) pods —
 * opts into includeDeleted since every normal host read strips them. */
async function hostStatusCounts(uid: Types.ObjectId): Promise<HostStatusCounts> {
  const pods = await PodModel.find({ pod_hosts_id: uid })
    .select('pod_date_time pod_end_date_time completed_at deleted_at')
    .setOptions({ includeDeleted: true })
    .lean();
  const now = Date.now();
  const counts: HostStatusCounts = { upcoming: 0, ongoing: 0, completed: 0, cancelled: 0 };
  for (const pod of pods) {
    counts[bucketForPod(pod, now)] += 1;
  }
  return counts;
}

/** The host's approved HOST_PAYMENT payouts bucketed by review month, as a dense
 * series over the last `months` months (missing months are 0 so bars stay
 * continuous). Local-month bucketing keeps it aligned with the summary windows. */
async function hostMonthlyEarnings(uid: Types.ObjectId, months: number): Promise<HostMonthlyEarning[]> {
  const n = Math.min(36, Math.max(1, Math.floor(months) || 12));
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (n - 1), 1);
  const releases = await PaymentReleaseModel.find({
    kind: 'HOST_PAYMENT',
    status: 'APPROVED',
    host_user_id: uid,
    reviewed_at: { $gte: start },
  })
    .select('approved_amount amount_requested reviewed_at')
    .lean();

  const byKey = new Map<string, number>();
  for (const r of releases) {
    if (!r.reviewed_at) continue;
    const d = new Date(r.reviewed_at);
    const key = monthKey(d.getFullYear(), d.getMonth() + 1);
    const amount = r.approved_amount ?? r.amount_requested ?? 0;
    byKey.set(key, (byKey.get(key) ?? 0) + amount);
  }

  const out: HostMonthlyEarning[] = [];
  for (let i = 0; i < n; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1) + i, 1);
    const key = monthKey(d.getFullYear(), d.getMonth() + 1);
    out.push({ month: key, total: round2(byKey.get(key) ?? 0) });
  }
  return out;
}

/** Shared aggregation for host/venue earnings summaries. */
async function summaryFor(currencySymbol: string, releaseMatch: Record<string, unknown>): Promise<EarningsSummary> {
  const { thisStart } = monthWindows();
  const rows = await PaymentReleaseModel.aggregate([
    { $match: releaseMatch },
    {
      $group: {
        _id: null,
        lifetime: {
          $sum: {
            $cond: [
              { $eq: ['$status', 'APPROVED'] },
              { $ifNull: ['$approved_amount', '$amount_requested'] },
              0,
            ],
          },
        },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'PENDING'] }, '$amount_requested', 0] } },
        this_month: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'APPROVED'] },
                  { $gte: ['$reviewed_at', thisStart] },
                ],
              },
              { $ifNull: ['$approved_amount', '$amount_requested'] },
              0,
            ],
          },
        },
        pods: { $addToSet: { $cond: [{ $eq: ['$status', 'APPROVED'] }, '$pod_id', null] } },
      },
    },
  ]);
  const row = rows[0];
  const podsCompleted = row ? (row.pods as unknown[]).filter(Boolean).length : 0;
  return {
    currency_symbol: currencySymbol,
    lifetime_earnings: round2(row?.lifetime ?? 0),
    pending_amount: round2(row?.pending ?? 0),
    pods_completed: podsCompleted,
    this_month_earnings: round2(row?.this_month ?? 0),
  };
}
