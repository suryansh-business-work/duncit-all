import type { PipelineStage } from 'mongoose';
import {
  CommunicationLogModel,
  type CallSentiment,
  type CommsLogEntity,
  type CommsLogType,
} from '@modules/crm/communicationLog/communicationLog.model';
import { ReminderModel } from '@modules/crm/reminder/reminder.model';
import { dayKeyExpr, inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type PeriodDayKey } from './aggregates';
import { eachLeadCollection } from './crmLeads.data';
import { countIf, loadBroadcasts, loadMessageDays, loadOptOuts, loadStaffMessages } from './crmOutreach.whatsapp';

/**
 * What the CRM Outreach analytics page reads: the communication log calls and
 * emails share (a call made on a team member's own phone included), WhatsApp
 * messages and bulk sends, manual logs and reminders. Counts only: no number,
 * address, transcript or message text leaves the database.
 */

/** How a call can end. Any other status is a call nobody reported the end of. */
export const CALL_OUTCOMES = ['COMPLETED', 'NO_ANSWER', 'BUSY', 'FAILED'] as const;
/** A call placed through a calling provider, which records no mode. */
const PROVIDER_CALL = 'OTHER';

/* ------------------------- calls and emails -------------------------- */

const isCall = { $eq: ['$type', 'CALL'] };
const isEmail = { $eq: ['$type', 'EMAIL'] };
const isFailed = { $eq: ['$status', 'FAILED'] };
const isConnected = { $eq: ['$status', 'COMPLETED'] };
const hasTalk = { $gt: ['$duration_seconds', 0] };
const talkSeconds = { $sum: { $cond: [{ $and: [isCall, isConnected] }, '$duration_seconds', 0] } };

export interface LogDay {
  _id: PeriodDayKey;
  calls: number;
  finished: number;
  connected: number;
  talked: number;
  talk_seconds: number;
  emails: number;
  emails_failed: number;
}

const loadLogDays = (window: AnalyticsWindow) =>
  CommunicationLogModel.aggregate<LogDay>(
    perDay('created_at', window, {
      calls: countIf(isCall),
      finished: countIf(isCall, { $in: ['$status', [...CALL_OUTCOMES]] }),
      connected: countIf(isCall, isConnected),
      talked: countIf(isCall, isConnected, hasTalk),
      talk_seconds: talkSeconds,
      emails: countIf(isEmail, { $not: [isFailed] }),
      emails_failed: countIf(isEmail, isFailed),
    })
  );

/** The period's log, one row per distinct combination of what the charts split it by. */
export interface LogCombo {
  _id: {
    type: CommsLogType;
    status: string;
    mode: string;
    direction: string;
    /** The AI summary's read of the call; null until one is ready. */
    sentiment: CallSentiment | null;
    entity: CommsLogEntity;
  };
  count: number;
}

const loadLogCombos = (window: AnalyticsWindow) =>
  CommunicationLogModel.aggregate<LogCombo>([
    { $match: { created_at: inRange(window.from, window.to) } },
    tallyOf({
      type: '$type',
      status: '$status',
      mode: { $ifNull: ['$metadata.mode', PROVIDER_CALL] },
      direction: { $ifNull: ['$direction', 'OUTBOUND'] },
      sentiment: { $cond: [{ $eq: ['$summary.status', 'READY'] }, { $ifNull: ['$summary.sentiment', null] }, null] },
      entity: '$entity_type',
    }),
  ]);

export interface StaffLogs {
  _id: string;
  calls: number;
  talk_seconds: number;
  emails: number;
}

const loadStaffLogs = (window: AnalyticsWindow) =>
  CommunicationLogModel.aggregate<StaffLogs>([
    { $match: { created_at: inRange(window.from, window.to), created_by: { $ne: null } } },
    {
      $group: {
        _id: '$created_by',
        calls: countIf(isCall),
        talk_seconds: talkSeconds,
        emails: countIf(isEmail, { $not: [isFailed] }),
      },
    },
  ]);

/* ----------------------- manual logs, reminders ---------------------- */

export interface NoteRow {
  _id: PeriodDayKey & { by: string | null };
  count: number;
}

/** Manual logs written on leads, per day and author. A deleted one is not counted. */
async function loadNotes(window: AnalyticsWindow): Promise<NoteRow[]> {
  const inPeriods = inEitherPeriod('created_at', window);
  const pipeline: PipelineStage[] = [
    { $match: { activity_log: { $elemMatch: { type: 'NOTE', ...inPeriods } } } },
    { $project: { activity_log: { type: 1, created_at: 1, created_by: 1, deleted_at: 1 } } },
    { $unwind: '$activity_log' },
    { $replaceRoot: { newRoot: '$activity_log' } },
    { $match: { type: 'NOTE', deleted_at: null, ...inPeriods } },
    tallyOf({
      day: dayKeyExpr('created_at', window.zone),
      current: { $gte: ['$created_at', window.from] },
      by: { $ifNull: ['$created_by', null] },
    }),
  ];
  const collections = await eachLeadCollection<NoteRow>(pipeline);
  return collections.flatMap((item) => item.rows);
}

export interface ReminderDay {
  _id: PeriodDayKey;
  due: number;
  done: number;
}

/** Reminders by the day they fell due. The CRM keeps no date for ticking one off. */
const loadReminders = (window: AnalyticsWindow) =>
  ReminderModel.aggregate<ReminderDay>(
    perDay('due_at', window, { due: { $sum: 1 }, done: countIf({ $eq: ['$status', 'DONE'] }) })
  );

const countOverdue = (now: Date) => ReminderModel.countDocuments({ status: 'PENDING', due_at: { $lt: now } });

export async function loadOutreach(window: AnalyticsWindow) {
  const [logDays, combos, staffLogs, messageDays, staffMessages, optOuts, broadcasts, notes, reminders, overdue] =
    await Promise.all([
      loadLogDays(window),
      loadLogCombos(window),
      loadStaffLogs(window),
      loadMessageDays(window),
      loadStaffMessages(window),
      loadOptOuts(window),
      loadBroadcasts(window),
      loadNotes(window),
      loadReminders(window),
      countOverdue(new Date()),
    ]);
  return { logDays, combos, staffLogs, messageDays, staffMessages, optOuts, broadcasts, notes, reminders, overdue };
}
