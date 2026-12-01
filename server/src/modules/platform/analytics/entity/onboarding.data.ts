import type { Types } from 'mongoose';
import { MeetingModel } from '@modules/survey/meeting.model';
import { LeadSurveyEntryModel } from '@modules/survey/leadSurveyEntry.model';
import { HOST_REQUEST_ACTIVE_STATUSES, HostRequestModel } from '@modules/crm/hostRequest/hostRequest.model';
import { ApprovalRequestModel } from '@modules/approval/approval.model';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * What the Onboarding analytics page reads: onboarding meetings, the surveys
 * filled for a lead, approved hosts asking for another category, and the
 * Approvals inbox. A meeting moved to another slot is a new request and leaves
 * a cancelled one behind, exactly as the Onboarding tables list it.
 */

const DECIDED = ['APPROVED', 'DENIED'];

const countIf = (...all: object[]) => ({ $sum: { $cond: [{ $and: all }, 1, 0] } });
const is = (field: string, value: string) => ({ $eq: [`$${field}`, value] });
const addedIn = (window: AnalyticsWindow) => ({ $match: { created_at: inRange(window.from, window.to) } });

/* ----------------------------- meetings ------------------------------ */

export interface RequestDay {
  _id: PeriodDayKey;
  requests: number;
  moved: number;
}

const loadRequests = (window: AnalyticsWindow) =>
  MeetingModel.aggregate<RequestDay>(
    perDay('created_at', window, { requests: { $sum: 1 }, moved: countIf({ $gt: ['$reschedule_count', 0] }) })
  );

export interface HeldDay {
  _id: PeriodDayKey;
  held: number;
  /** From asking for the meeting to its slot, added up. */
  wait_ms: number;
}

/** Meetings marked done, on the day of their slot. */
const loadHeld = (window: AnalyticsWindow) =>
  MeetingModel.aggregate<HeldDay>([
    { $match: { status: 'DONE' } },
    ...perDay('scheduled_at', window, {
      held: { $sum: 1 },
      wait_ms: { $sum: { $max: [0, { $subtract: ['$scheduled_at', '$created_at'] }] } },
    }),
  ]);

export interface DecisionDay {
  _id: PeriodDayKey;
  approved: number;
  denied: number;
}

/** Interviews approved or denied, on the day the feedback was sent. */
const loadDecisions = (window: AnalyticsWindow) =>
  MeetingModel.aggregate<DecisionDay>([
    { $match: { approval_status: { $in: DECIDED } } },
    ...perDay('feedback_sent_at', window, {
      approved: countIf(is('approval_status', 'APPROVED')),
      denied: countIf(is('approval_status', 'DENIED')),
    }),
  ]);

export interface MeetingCombo {
  _id: { kind: string; status: string; by_staff: boolean };
  count: number;
}

const loadMeetingCombos = (window: AnalyticsWindow) =>
  MeetingModel.aggregate<MeetingCombo>([
    addedIn(window),
    tallyOf({ kind: '$kind', status: '$status', by_staff: { $eq: ['$cancelled_by_staff', true] } }),
  ]);

/** How the meetings held in the period were decided. */
const loadHeldDecisions = (window: AnalyticsWindow) =>
  MeetingModel.aggregate<Tally>([
    { $match: { status: 'DONE', scheduled_at: inRange(window.from, window.to) } },
    tallyOf({ $ifNull: ['$approval_status', 'NONE'] }),
  ]);

export interface CategoryMeetings {
  _id: Types.ObjectId;
  requests: number;
  held: number;
  approved: number;
}

const loadMeetingCategories = (window: AnalyticsWindow) =>
  MeetingModel.aggregate<CategoryMeetings>([
    { $match: { created_at: inRange(window.from, window.to), category_id: { $ne: null } } },
    {
      $group: {
        _id: '$category_id',
        requests: { $sum: 1 },
        held: countIf(is('status', 'DONE')),
        approved: countIf(is('approval_status', 'APPROVED')),
      },
    },
  ]);

/** Meetings waiting for a slot, booked for later, and held but not decided yet. */
const loadMeetingQueue = (now: Date) =>
  Promise.all([
    MeetingModel.countDocuments({ status: 'REQUESTED' }),
    MeetingModel.countDocuments({ status: 'SCHEDULED', scheduled_at: { $gte: now } }),
    MeetingModel.countDocuments({ status: 'DONE', approval_status: { $nin: DECIDED } }),
  ]);

export async function loadMeetings(window: AnalyticsWindow) {
  const [requests, held, decisions, combos, heldDecisions, categories, [waiting, upcoming, undecided]] =
    await Promise.all([
      loadRequests(window),
      loadHeld(window),
      loadDecisions(window),
      loadMeetingCombos(window),
      loadHeldDecisions(window),
      loadMeetingCategories(window),
      loadMeetingQueue(new Date()),
    ]);
  return { requests, held, decisions, combos, heldDecisions, categories, waiting, upcoming, undecided };
}

/* ------------------------- surveys, requests -------------------------- */

/** Lead surveys filled, on the day they were sent in. A link nobody answered is not one. */
export async function loadSurveys(window: AnalyticsWindow) {
  const [days, sources] = await Promise.all([
    LeadSurveyEntryModel.aggregate<CountRow>([{ $match: { filled: true } }, ...perDay('submitted_at', window)]),
    LeadSurveyEntryModel.aggregate<Tally>([
      { $match: { filled: true, submitted_at: inRange(window.from, window.to) } },
      tallyOf('$source'),
    ]),
  ]);
  return { days, sources };
}

export interface CategoryCount {
  _id: Types.ObjectId;
  count: number;
}

/** Approved hosts asking to host in one more category. */
export async function loadHostRequests(window: AnalyticsWindow) {
  const [days, statuses, categories, open] = await Promise.all([
    HostRequestModel.aggregate<CountRow>(perDay('created_at', window)),
    HostRequestModel.aggregate<Tally>([addedIn(window), tallyOf('$status')]),
    HostRequestModel.aggregate<CategoryCount>([
      { $match: { created_at: inRange(window.from, window.to), category_id: { $ne: null } } },
      tallyOf('$category_id'),
    ]),
    HostRequestModel.countDocuments({ status: { $in: HOST_REQUEST_ACTIVE_STATUSES } }),
  ]);
  return { days, statuses, categories, open };
}

/** The Approvals inbox: what came in, and what still waits, by type. */
export async function loadApprovals(window: AnalyticsWindow) {
  const [days, pending] = await Promise.all([
    ApprovalRequestModel.aggregate<CountRow>(perDay('created_at', window)),
    ApprovalRequestModel.aggregate<Tally>([{ $match: { status: 'PENDING' } }, tallyOf('$type')]),
  ]);
  return { days, pending };
}
