import type { Types } from 'mongoose';
import { AdRequestModel } from '@modules/ads/ads.model';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { periodGroup, tallyOf, whenTrue, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * Everything the Ads analytics page reads: the requests advertisers submit,
 * what Marketing decided on them, and what is showing right now.
 */

const isStatus = (status: string) => ({ $eq: ['$status', status] });
const approvedCost = { $ifNull: ['$approved_cost', 0] };

export interface SubmittedDay extends CountRow {
  estimated: number;
}

export const submittedDays = (window: AnalyticsWindow) =>
  AdRequestModel.aggregate<SubmittedDay>([
    { $match: inEitherPeriod('created_at', window) },
    periodGroup('created_at', window, { value: { $sum: 1 }, estimated: { $sum: '$estimated_cost' } }),
  ]);

export interface ReviewDay {
  _id: PeriodDayKey;
  approved: number;
  rejected: number;
  cost: number;
  /** Milliseconds from submission to decision, summed over the day's reviews. */
  wait_ms: number;
}

export const reviewDays = (window: AnalyticsWindow) =>
  AdRequestModel.aggregate<ReviewDay>([
    { $match: { status: { $in: ['APPROVED', 'REJECTED'] }, ...inEitherPeriod('reviewed_at', window) } },
    periodGroup('reviewed_at', window, {
      approved: whenTrue(isStatus('APPROVED')),
      rejected: whenTrue(isStatus('REJECTED')),
      cost: whenTrue(isStatus('APPROVED'), approvedCost),
      wait_ms: { $sum: { $subtract: ['$reviewed_at', '$created_at'] } },
    }),
  ]);

export interface AdsNow {
  pending: number;
  overdue: number;
  live: number;
  scheduled: number;
  live_value: number;
}

const NOTHING_NOW: AdsNow = { pending: 0, overdue: 0, live: 0, scheduled: 0, live_value: 0 };

/** Where every unfinished request stands at `now`. Live and scheduled are windows of an approved ad, never stored. */
export async function adsNow(now: Date): Promise<AdsNow> {
  const started = { $lte: ['$start_at', now] };
  const approved = isStatus('APPROVED');
  const [row] = await AdRequestModel.aggregate<AdsNow>([
    { $match: { $or: [{ status: 'PENDING' }, { status: 'APPROVED', end_at: { $gt: now } }] } },
    {
      $group: {
        _id: null,
        pending: whenTrue(isStatus('PENDING')),
        overdue: whenTrue({ $and: [isStatus('PENDING'), started] }),
        live: whenTrue({ $and: [approved, started] }),
        scheduled: whenTrue({ $and: [approved, { $gt: ['$start_at', now] }] }),
        live_value: whenTrue({ $and: [approved, started] }, approvedCost),
      },
    },
  ]);
  return row ?? NOTHING_NOW;
}

/** The status every ads screen shows: `deriveAdStatus` (ads.service), written for a `$group`. */
const derivedStatus = (now: Date) => {
  const started = { $cond: [{ $lte: ['$start_at', now] }, 'LIVE', 'APPROVED'] };
  const approved = { $cond: [{ $lte: ['$end_at', now] }, 'EXPIRED', started] };
  return { $cond: [{ $ne: ['$status', 'APPROVED'] }, '$status', approved] };
};

const submittedIn = (from: Date, to: Date) => ({ $match: { created_at: inRange(from, to) } });

export const submittedByStatus = (from: Date, to: Date, now: Date) =>
  AdRequestModel.aggregate<Tally>([submittedIn(from, to), tallyOf(derivedStatus(now))]);

export interface PositionRow extends Tally {
  estimated: number;
}

export const submittedByPosition = (from: Date, to: Date) =>
  AdRequestModel.aggregate<PositionRow>([
    submittedIn(from, to),
    { $group: { _id: '$position', count: { $sum: 1 }, estimated: { $sum: '$estimated_cost' } } },
  ]);

/** A request from before ad kinds existed is a placement. */
export const submittedByKind = (from: Date, to: Date) =>
  AdRequestModel.aggregate<Tally>([submittedIn(from, to), tallyOf({ $ifNull: ['$ad_kind', 'PLACEMENT'] })]);

export const submittedByMedia = (from: Date, to: Date) =>
  AdRequestModel.aggregate<Tally>([submittedIn(from, to), tallyOf('$ad_type')]);

export interface AdvertiserRow {
  _id: Types.ObjectId;
  /** A brand this advertiser's ads name, or null for one that only booked placements. */
  brand: string | null;
  submitted: number;
  approved: number;
  rejected: number;
  estimated: number;
  cost: number;
}

/** The ten advertisers whose requests in the period were worth the most. */
export const topAdvertisers = (from: Date, to: Date) =>
  AdRequestModel.aggregate<AdvertiserRow>([
    submittedIn(from, to),
    {
      $group: {
        _id: '$submitted_by',
        brand: { $max: '$brand_name' },
        submitted: { $sum: 1 },
        approved: whenTrue(isStatus('APPROVED')),
        rejected: whenTrue(isStatus('REJECTED')),
        estimated: { $sum: '$estimated_cost' },
        cost: whenTrue(isStatus('APPROVED'), approvedCost),
      },
    },
    { $sort: { estimated: -1, submitted: -1, _id: 1 } },
    { $limit: 10 },
  ]);
