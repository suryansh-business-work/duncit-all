import type { Types } from 'mongoose';
import {
  FreelancerProfileModel,
  GIG_JOB_STATUSES,
  GigCategoryModel,
  GigInterestModel,
  GigJobModel,
} from '@modules/engagement/gigJob/gigJob.model';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, whenTrue, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * What the Gig Jobs analytics page reads: the gigs partners post, the interest
 * freelancers show in them, and the freelancers themselves. Reads of gigs name
 * both statuses, so they use the board's index on status and date. Who revealed
 * a poster's contact is only logged, not stored, so the page cannot count it.
 */

const ANY_STATUS = { $in: [...GIG_JOB_STATUSES] };

const hasBudget = { $isNumber: '$budget' };
const hasInterest = { $gt: ['$interest_count', 0] };

const postedIn = (from: Date, to: Date) => ({ $match: { status: ANY_STATUS, created_at: inRange(from, to) } });

export interface GigDay {
  _id: PeriodDayKey;
  posted: number;
  /** Gigs at least one freelancer showed interest in. */
  answered: number;
  interests: number;
  openings: number;
  budgeted: number;
  budget_sum: number;
}

const loadGigDays = (window: AnalyticsWindow) =>
  GigJobModel.aggregate<GigDay>([
    { $match: { status: ANY_STATUS } },
    ...perDay('created_at', window, {
      posted: { $sum: 1 },
      answered: whenTrue(hasInterest),
      interests: { $sum: '$interest_count' },
      openings: { $sum: '$openings' },
      budgeted: whenTrue(hasBudget),
      budget_sum: { $sum: '$budget' },
    }),
  ]);

/** The period's gigs, one row per distinct combination of what the charts split them by. */
export interface GigCombo {
  _id: { role: string; status: string; event_type: string; city: string };
  count: number;
}

const loadGigCombos = (window: AnalyticsWindow) =>
  GigJobModel.aggregate<GigCombo>([
    postedIn(window.from, window.to),
    tallyOf({
      role: '$poster_role',
      status: '$status',
      event_type: '$event_type',
      city: { $ifNull: ['$city', ''] },
    }),
  ]);

/** How many of the period's gigs drew each number of interested freelancers. */
const loadInterestCounts = (window: AnalyticsWindow) =>
  GigJobModel.aggregate<{ _id: number; count: number }>([
    postedIn(window.from, window.to),
    tallyOf({ $ifNull: ['$interest_count', 0] }),
  ]);

/** Different people who posted a gig. */
async function countPosters(from: Date, to: Date): Promise<number> {
  const [row] = await GigJobModel.aggregate<{ count: number }>([
    postedIn(from, to),
    { $group: { _id: '$poster_user_id' } },
    { $count: 'count' },
  ]);
  return row?.count ?? 0;
}

export async function loadGigs(window: AnalyticsWindow) {
  const [days, combos, interestCounts, posters, postersBefore, statuses] = await Promise.all([
    loadGigDays(window),
    loadGigCombos(window),
    loadInterestCounts(window),
    countPosters(window.from, window.to),
    countPosters(window.prevFrom, window.prevTo),
    GigJobModel.aggregate<Tally>([tallyOf('$status')]),
  ]);
  return { days, combos, interestCounts, posters, postersBefore, statuses };
}

/** Interest shown, and freelancer profiles created, by day; and how many freelancers there are right now. */
export async function loadFreelancers(window: AnalyticsWindow) {
  const [interests, joined, freelancers, available] = await Promise.all([
    GigInterestModel.aggregate<CountRow>(perDay('created_at', window)),
    FreelancerProfileModel.aggregate<CountRow>(perDay('created_at', window)),
    FreelancerProfileModel.countDocuments(),
    FreelancerProfileModel.countDocuments({ is_available: { $ne: false } }),
  ]);
  return { interests, joined, freelancers, available };
}

export interface CategoryGigs {
  _id: Types.ObjectId;
  posted: number;
  interests: number;
}

export interface CategoryCount {
  _id: Types.ObjectId;
  count: number;
}

/** Every gig category, with what was posted in it, what is open and who can do it. */
export async function loadGigCategories(window: AnalyticsWindow) {
  const [categories, posted, open, freelancers] = await Promise.all([
    GigCategoryModel.find({}).select('title').lean<Array<{ _id: Types.ObjectId; title: string }>>(),
    GigJobModel.aggregate<CategoryGigs>([
      postedIn(window.from, window.to),
      { $group: { _id: '$category_id', posted: { $sum: 1 }, interests: { $sum: '$interest_count' } } },
    ]),
    GigJobModel.aggregate<CategoryCount>([{ $match: { status: 'OPEN' } }, tallyOf('$category_id')]),
    FreelancerProfileModel.aggregate<CategoryCount>([{ $unwind: '$category_ids' }, tallyOf('$category_ids')]),
  ]);
  return { categories, posted, open, freelancers };
}
