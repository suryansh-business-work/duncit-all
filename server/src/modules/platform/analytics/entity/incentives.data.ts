import type { Types } from 'mongoose';
import {
  CommissionOfferMemberModel,
  CommissionOfferModel,
  CommissionOfferUsageModel,
  type ICommissionOffer,
  type UsageStatus,
} from '@modules/engagement/commissionOffer/commissionOffer.model';
import { SmartIncentiveOfferModel } from '@modules/engagement/smartIncentive/smartIncentive.model';
import { MembershipNewsSubscriberModel } from '@modules/engagement/membership/membership.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import {
  PhysicalGiftCardBatchModel,
  PhysicalGiftCardEventModel,
  PhysicalGiftCardModel,
} from '@modules/finance/physicalGiftCard/physicalGiftCard.model';
import { GiftCardOrderModel } from '@modules/finance/giftcardOrder/giftCardOrder.model';
import { perDay, tallyOf, type CountRow, type Keyed, type Tally } from './aggregates';
import { dayKeyExpr, inEitherPeriod, inRange, type AnalyticsWindow } from './window';

/**
 * What the Incentives page reads: commission offers, smart incentives, printed
 * gift cards and the membership list. Offers and bookings are in rupees;
 * printed cards are counted in coins, as every other Duncit Coin figure is.
 */

/** Every usage status. A RELEASED use was given back, so it never counts as a pod on an offer. */
export const USAGE_STATUSES: UsageStatus[] = ['RESERVED', 'REDEEMED', 'RELEASED'];
const LIVE_USES: UsageStatus[] = ['RESERVED', 'REDEEMED'];

/** A booking that took an unlocked smart incentive, as Loyalty's dashboard counts one. */
const INCENTIVE_BOOKING = { status: 'SUCCESS', smart_incentive_amount: { $gt: 0 } } as const;

const sumIf = (field: string, value: string, amount: string | number) => ({
  $sum: { $cond: [{ $eq: [field, value] }, amount, 0] },
});

/** One pod on one day. A pod on a host's and a venue's offer is one pod. */
export interface PodDay {
  _id: { day: string; pod: Types.ObjectId; current: boolean };
}

/** Pods whose uses in `statuses` have `field` in either period. */
const podDays = (statuses: UsageStatus[], field: string, window: AnalyticsWindow) =>
  CommissionOfferUsageModel.aggregate<PodDay>([
    { $match: { status: { $in: statuses }, ...inEitherPeriod(field, window) } },
    {
      $group: {
        _id: { day: dayKeyExpr(field, window.zone), pod: '$pod_id', current: { $gte: [`$${field}`, window.from] } },
      },
    },
  ]);

export interface AmountDay extends CountRow {
  amount: number;
}

export interface PrintedDay extends CountRow {
  redeemed: number;
}

/** Both periods, one row per day per stream. */
export async function loadIncentiveDays(window: AnalyticsWindow) {
  const [taken, settled, released, waived, members, shown, bookings, printed, orders, news] = await Promise.all([
    podDays(LIVE_USES, 'reserved_at', window),
    podDays(['REDEEMED'], 'settled_at', window),
    podDays(['RELEASED'], 'released_at', window),
    CommissionOfferUsageModel.aggregate<CountRow>([
      { $match: { status: 'REDEEMED' } },
      ...perDay('settled_at', window, { value: { $sum: '$waived_duncit' } }),
    ]),
    CommissionOfferMemberModel.aggregate<CountRow>([{ $match: { status: 'ACTIVE' } }, ...perDay('added_at', window)]),
    SmartIncentiveOfferModel.aggregate<CountRow>(perDay('created_at', window)),
    PaymentModel.aggregate<AmountDay>([
      { $match: INCENTIVE_BOOKING },
      ...perDay('created_at', window, { value: { $sum: 1 }, amount: { $sum: '$smart_incentive_amount' } }),
    ]),
    PhysicalGiftCardEventModel.aggregate<PrintedDay>(
      perDay('created_at', window, {
        value: sumIf('$type', 'GENERATED', '$coins'),
        redeemed: sumIf('$type', 'REDEEMED', '$coins'),
      })
    ),
    GiftCardOrderModel.aggregate<CountRow>([{ $match: { payment_status: 'PAID' } }, ...perDay('paid_at', window)]),
    MembershipNewsSubscriberModel.aggregate<CountRow>(perDay('created_at', window)),
  ]);
  return { taken, settled, released, waived, members, shown, bookings, printed, orders, news };
}

type OfferDates = Pick<ICommissionOffer, 'status' | 'starts_at' | 'ends_at'>;

/** A host, or a venue: two venues of one owner are two members. */
const BENEFICIARY = { kind: '$kind', who: { $cond: [{ $eq: ['$kind', 'HOST'] }, '$user_id', '$venue_id'] } };

/** Where every printed coin is. EXPIRED is never stored: it is a live card past its date. */
const cardState = (now: Date) => ({
  $cond: [{ $and: [{ $eq: ['$status', 'ACTIVE'] }, { $lte: ['$expires_at', now] }] }, 'EXPIRED', '$status'],
});

export interface CoinRow extends Keyed {
  coins: number;
}

/** The position right now, whatever the period. */
export async function loadIncentivesNow(now: Date) {
  const [offers, members, cards] = await Promise.all([
    CommissionOfferModel.find().select('status starts_at ends_at').lean<OfferDates[]>(),
    CommissionOfferMemberModel.aggregate<Tally>([
      { $match: { status: 'ACTIVE' } },
      { $group: { _id: BENEFICIARY } },
      tallyOf('$_id.kind'),
    ]),
    PhysicalGiftCardModel.aggregate<CoinRow>([{ $group: { _id: cardState(now), coins: { $sum: '$coins' } } }]),
  ]);
  return { offers, members, cards };
}

export interface WaivedLines {
  PLATFORM_FEE: number;
  HOST_COMMISSION: number;
  VENUE_COMMISSION: number;
  CLUB_ADMIN: number;
}

/** Which of Duncit's charges the settled pods would have paid. A charge that grew reads as none, as on Loyalty's chart. */
async function waivedLines(from: Date, to: Date): Promise<WaivedLines> {
  const [row] = await CommissionOfferUsageModel.aggregate<WaivedLines>([
    { $match: { status: 'REDEEMED', settled_at: inRange(from, to) } },
    {
      $group: {
        _id: null,
        PLATFORM_FEE: { $sum: '$waived_platform_fee' },
        HOST_COMMISSION: { $sum: '$waived_host_commission' },
        VENUE_COMMISSION: { $sum: '$waived_venue_commission' },
        CLUB_ADMIN: { $sum: '$waived_club_admin' },
      },
    },
  ]);
  return row ?? { PLATFORM_FEE: 0, HOST_COMMISSION: 0, VENUE_COMMISSION: 0, CLUB_ADMIN: 0 };
}

/** Who a batch was printed for: a paid order, chosen members, or to be handed out. */
const BATCH_SOURCE = {
  $cond: [{ $gt: ['$order_id', null] }, 'ORDER', { $cond: ['$assigned', 'MEMBERS', 'HANDED_OUT'] }],
};

/** The period's uses, given-up charges, printed coins and orders, split. */
export async function loadIncentiveMix(from: Date, to: Date) {
  const range = inRange(from, to);
  const [uses, waived, batches, orders] = await Promise.all([
    CommissionOfferUsageModel.aggregate<Tally>([
      { $match: { status: { $in: USAGE_STATUSES }, reserved_at: range } },
      tallyOf('$status'),
    ]),
    waivedLines(from, to),
    PhysicalGiftCardBatchModel.aggregate<CoinRow>([
      { $match: { created_at: range } },
      { $group: { _id: BATCH_SOURCE, coins: { $sum: { $multiply: ['$coins', '$quantity'] } } } },
    ]),
    GiftCardOrderModel.aggregate<Tally>([
      { $match: { payment_status: 'PAID', paid_at: range } },
      tallyOf('$delivery_mode'),
    ]),
  ]);
  return { uses, waived, batches, orders };
}

export interface OfferRow {
  _id: Types.ObjectId;
  /** Pods that settled in the period, what they took and what Duncit gave up on them. */
  pods: number;
  revenue: number;
  waived: number;
}

/** The ten offers that cost most in the period. Each pod's takings count once per offer, whoever it was given to. */
export const costliestOffers = (from: Date, to: Date) =>
  CommissionOfferUsageModel.aggregate<OfferRow>([
    { $match: { status: 'REDEEMED', settled_at: inRange(from, to) } },
    {
      $group: {
        _id: { offer: '$offer_id', pod: '$pod_id' },
        revenue: { $first: '$pod_revenue' },
        waived: { $sum: '$waived_duncit' },
      },
    },
    { $group: { _id: '$_id.offer', pods: { $sum: 1 }, revenue: { $sum: '$revenue' }, waived: { $sum: '$waived' } } },
    { $sort: { waived: -1, pods: -1, _id: 1 } },
    { $limit: 10 },
  ]);

export interface OfferDetails {
  _id: Types.ObjectId;
  name: string;
  discount_pct: number;
}

/** The ranked offers by name, with how many hosts and venues hold each now. */
export async function offerDetails(ids: readonly Types.ObjectId[]) {
  const [offers, members] = await Promise.all([
    CommissionOfferModel.find({ _id: { $in: ids } }).select('name discount_pct').lean<OfferDetails[]>(),
    CommissionOfferMemberModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { offer_id: { $in: ids }, status: 'ACTIVE' } },
      tallyOf('$offer_id'),
    ]),
  ]);
  return {
    offers: new Map(offers.map((offer) => [offer._id.toHexString(), offer])),
    members: new Map(members.map((row) => [row._id.toHexString(), row.count])),
  };
}
