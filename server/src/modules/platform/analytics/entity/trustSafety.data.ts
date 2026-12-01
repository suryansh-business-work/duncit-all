import type { Types } from 'mongoose';
import { addDays } from 'date-fns';
import { AccountDeletionRequestModel } from '@modules/access/accountDeletion/accountDeletion.model';
import { HealthAdjustmentModel } from '@modules/access/accountHealth/accountHealth.model';
import { HealthAppealModel } from '@modules/access/accountHealth/healthAppeal.model';
import { UserBlockModel } from '@modules/access/block/userBlock.model';
import { UserVerificationModel } from '@modules/access/verification/verification.model';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * What the Trust and Safety analytics page reads: members asking to leave,
 * account health deductions and their appeals, blocks between members, and the
 * identity and address checks staff review. Content reports are on the Legal page.
 */

/** Decisions per day: `first` and `second` are the two ways one can end. */
export interface DecisionRow {
  _id: PeriodDayKey;
  first: number;
  second: number;
}

const sumWhen = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });
const inStatus = (...statuses: readonly string[]) => sumWhen({ $in: ['$status', statuses] });

/* --------------------------- account deletions -------------------------- */

export const loadDeletionsRequested = (window: AnalyticsWindow) =>
  AccountDeletionRequestModel.aggregate<CountRow>(perDay('requested_at', window));

/** Requests carried out (`first`) and called off by the member or by staff (`second`). */
export const loadDeletionsClosed = (window: AnalyticsWindow) =>
  AccountDeletionRequestModel.aggregate<DecisionRow>(
    perDay('reviewed_at', window, { first: inStatus('COMPLETED'), second: inStatus('CANCELLED', 'REJECTED') })
  );

/** Members write their reason in their own words, so only whether one was given is counted. */
const REASON = { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$reason', ''] } }, 0] }, 'GIVEN', 'NOT_GIVEN'] };

/** The status and reason of the requests made in the period. */
export async function loadDeletionMix(from: Date, to: Date) {
  const [mix] = await AccountDeletionRequestModel.aggregate<{ status: Tally[]; reason: Tally[] }>([
    { $match: { requested_at: inRange(from, to) } },
    { $facet: { status: [tallyOf('$status')], reason: [tallyOf(REASON)] } },
  ]);
  return mix;
}

/** When the open requests fall due. One from before dates were stamped is due since it was made. */
export function loadDeletionQueue(now: Date) {
  const due = { $ifNull: ['$scheduled_delete_at', '$requested_at'] };
  const ahead = { $cond: [{ $lte: [due, addDays(now, 7)] }, 'THIS_WEEK', 'LATER'] };
  return AccountDeletionRequestModel.aggregate<Tally>([
    { $match: { status: 'PENDING' } },
    tallyOf({ $cond: [{ $lte: [due, now] }, 'OVERDUE', ahead] }),
  ]);
}

/* ------------------------- health and its appeals ------------------------ */

/** Deductions, whether or not the points were given back later. A bonus is not one. */
export const loadDeductions = (window: AnalyticsWindow) =>
  HealthAdjustmentModel.aggregate<CountRow>([{ $match: { delta: { $lt: 0 } } }, ...perDay('created_at', window)]);

export const loadDeductionSubjects = (from: Date, to: Date) =>
  HealthAdjustmentModel.aggregate<Tally>([
    { $match: { delta: { $lt: 0 }, created_at: inRange(from, to) } },
    tallyOf('$subject_type'),
  ]);

export const loadAppeals = (window: AnalyticsWindow) =>
  HealthAppealModel.aggregate<CountRow>(perDay('created_at', window));

/** Appeals accepted (`first`) and denied (`second`). */
export const loadAppealsDecided = (window: AnalyticsWindow) =>
  HealthAppealModel.aggregate<DecisionRow>(
    perDay('decided_at', window, { first: inStatus('ACCEPTED'), second: inStatus('DENIED') })
  );

/** Where the appeals filed in the period stand now. */
export const loadAppealStatus = (from: Date, to: Date) =>
  HealthAppealModel.aggregate<Tally>([{ $match: { created_at: inRange(from, to) } }, tallyOf('$status')]);

/* ------------------------- blocks and verification ----------------------- */

export const loadBlocks = (window: AnalyticsWindow) =>
  UserBlockModel.aggregate<CountRow>(perDay('blocked_at', window));

export const loadUnblocks = (window: AnalyticsWindow) =>
  UserBlockModel.aggregate<CountRow>(perDay('unblocked_at', window));

/** First submissions: sending again after a rejection reuses the row and keeps its first date. */
export const loadVerifications = (window: AnalyticsWindow) =>
  UserVerificationModel.aggregate<CountRow>(perDay('created_at', window));

/** Verifications approved (`first`) and rejected (`second`). */
export const loadVerificationsReviewed = (window: AnalyticsWindow) =>
  UserVerificationModel.aggregate<DecisionRow>(
    perDay('reviewed_at', window, { first: inStatus('APPROVED'), second: inStatus('REJECTED') })
  );

/** Where every verification ever submitted stands now. */
export const loadVerificationStatus = () => UserVerificationModel.aggregate<Tally>([tallyOf('$status')]);

/** Appeals and verifications waiting for a decision right now. */
export const countWaiting = () =>
  Promise.all([
    HealthAppealModel.countDocuments({ status: 'PENDING' }),
    UserVerificationModel.countDocuments({ status: 'PENDING' }),
  ]);

/* ------------------------------- reviewers ------------------------------ */

interface ReviewerTally {
  _id: Types.ObjectId;
  count: number;
}

export interface Reviewer {
  id: string;
  deletions: number;
  appeals: number;
  verifications: number;
}

type ReviewKind = Exclude<keyof Reviewer, 'id'>;

const tallyBy = (by: string, at: string, from: Date, to: Date) => [
  { $match: { [at]: inRange(from, to), [by]: { $ne: null } } },
  tallyOf(`$${by}`),
];

/** The staff who decided something in the period. Nobody is named on what the scheduled sweep or the member did. */
export async function loadReviewers(from: Date, to: Date): Promise<Reviewer[]> {
  const [deletions, appeals, verifications] = await Promise.all([
    AccountDeletionRequestModel.aggregate<ReviewerTally>(tallyBy('reviewed_by', 'reviewed_at', from, to)),
    HealthAppealModel.aggregate<ReviewerTally>(tallyBy('decided_by', 'decided_at', from, to)),
    UserVerificationModel.aggregate<ReviewerTally>(tallyBy('reviewed_by', 'reviewed_at', from, to)),
  ]);
  const reviewers = new Map<string, Reviewer>();
  const add = (rows: readonly ReviewerTally[], kind: ReviewKind) => {
    for (const row of rows) {
      const id = row._id.toHexString();
      const reviewer = reviewers.get(id) ?? { id, deletions: 0, appeals: 0, verifications: 0 };
      reviewer[kind] = row.count;
      reviewers.set(id, reviewer);
    }
  };
  add(deletions, 'deletions');
  add(appeals, 'appeals');
  add(verifications, 'verifications');
  return [...reviewers.values()];
}
