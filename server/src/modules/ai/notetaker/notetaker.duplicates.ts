/**
 * One call, one bot. The same Meet link at the same time, from two consoles or
 * two people's calendars, is joined once: the other meetings follow that one and
 * show the same status, transcript and notes to their own owners.
 */
import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { LIVE_STATUSES, type NotetakerStatus } from './notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import { event } from './notetaker.events';
import { alertFailure } from './notetaker.alerts';
import { planSafely } from './notetaker.delivery.plan';

const SAME_CALL_MS = 15 * 60_000;
const JOINABLE: readonly NotetakerStatus[] = ['QUEUED', ...LIVE_STATUSES, 'PROCESSING', 'COMPLETED'];

export const meetCode = (url: string): string => /meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})/.exec(url)?.[1] ?? '';

const dueAt = (meeting: LeanNotetakerMeeting): number => new Date(meeting.scheduled_at ?? meeting.created_at).getTime();

function coversSameCall(other: LeanNotetakerMeeting, meeting: LeanNotetakerMeeting): boolean {
  // The bot is in that room right now.
  if (LIVE_STATUSES.includes(other.status)) return true;
  if (Math.abs(dueAt(other) - dueAt(meeting)) > SAME_CALL_MS) return false;
  // A finished recording only covers a meeting that was due while the bot was still there: one asked for afterwards gets a bot.
  return other.status === 'QUEUED' || (!!other.ended_at && dueAt(meeting) <= new Date(other.ended_at).getTime());
}

/** Made before `meeting`: of two waiting meetings, the first one gets the bot. */
const earlier = (other: LeanNotetakerMeeting, meeting: LeanNotetakerMeeting): boolean => {
  const gap = new Date(other.created_at).getTime() - new Date(meeting.created_at).getTime();
  return gap < 0 || (gap === 0 && String(other._id) < String(meeting._id));
};

/** The meeting whose bot already covers this one's call, or null. */
async function primaryFor(meeting: LeanNotetakerMeeting): Promise<LeanNotetakerMeeting | null> {
  const code = meetCode(meeting.meeting_url);
  const others = await NotetakerMeetingModel.find({
    _id: { $ne: meeting._id },
    shared_from: null,
    meeting_url: { $regex: `^https://meet\\.google\\.com/${code}(\\?|$)` },
    status: { $in: JOINABLE },
  })
    .sort({ created_at: 1, _id: 1 })
    .lean<LeanNotetakerMeeting[]>();
  const near = others.filter((other) => coversSameCall(other, meeting));
  return near.find((other) => other.status !== 'QUEUED') ?? near.find((other) => earlier(other, meeting)) ?? null;
}

/** The Activity line a follower gets when the meeting it follows moves on. */
const FOLLOWED_ACTIONS: Partial<Record<NotetakerStatus, string>> = { RECORDING: 'ADMITTED', PROCESSING: 'LEFT', FAILED: 'FAILED', COMPLETED: 'NOTES_READY' };

async function mirror(primary: LeanNotetakerMeeting, follower: LeanNotetakerMeeting): Promise<void> {
  const set: Record<string, unknown> = {
    status: primary.status,
    failure_code: primary.failure_code,
    failure_reason: primary.failure_reason,
    participants: primary.participants,
    duration_seconds: primary.duration_seconds,
    started_at: primary.started_at,
    admitted_at: primary.admitted_at,
    ended_at: primary.ended_at,
    notes_status: primary.notes_status,
    notes_error: primary.notes_error,
    // The audio stays with the meeting that recorded it: retention deletes it in one place.
    segments: primary.segments.map((segment) => ({ ...segment, file_id: '' })),
  };
  // Notes a follower's owner already reviewed are theirs: they are not written over.
  if (!follower.reviewed_at) set.notes = primary.notes;
  const moved = follower.status !== primary.status;
  const action = moved ? FOLLOWED_ACTIONS[primary.status] : undefined;
  await NotetakerMeetingModel.updateOne({ _id: follower._id, shared_from: primary._id }, { $set: set, ...(action ? { $push: { events: event(action, 'system', primary.failure_reason) } } : {}) });
  if (moved && primary.status === 'FAILED') await alertFailure(follower._id);
  if (primary.notes && follower.notes_status !== 'READY') await planSafely({ ...follower, notes: primary.notes }, 'AFTER_NOTES');
}

/** The meeting that was followed is gone or cancelled: a follower still waiting gets a bot of its own. */
async function release(follower: LeanNotetakerMeeting): Promise<void> {
  const waiting = follower.status === 'QUEUED' || LIVE_STATUSES.includes(follower.status);
  const set: Record<string, unknown> = { shared_from: null };
  if (waiting) set.status = 'QUEUED';
  // Half-transcribed pieces would never be finished now: take the notes from what is there.
  if (follower.status === 'PROCESSING') set.segments = follower.segments.filter((segment) => segment.status === 'DONE');
  await NotetakerMeetingModel.updateOne({ _id: follower._id }, { $set: set });
}

/** Carry a meeting's state to every meeting that follows it. Never throws: the clock goes on. */
export async function shareOutcome(primaryId: Types.ObjectId): Promise<void> {
  try {
    const followers = await NotetakerMeetingModel.find({ shared_from: primaryId, status: { $ne: 'CANCELLED' } }).lean<LeanNotetakerMeeting[]>();
    if (!followers.length) return;
    const primary = await NotetakerMeetingModel.findById(primaryId).lean<LeanNotetakerMeeting>();
    for (const follower of followers) {
      if (primary && primary.status !== 'CANCELLED') await mirror(primary, follower);
      else await release(follower);
    }
  } catch (error) {
    logs.server.error('notetaker', 'share', { error, meeting_id: String(primaryId) });
  }
}

/** Point each waiting meeting that shares a call at the one whose bot will be in it. */
export async function attachDuplicates(): Promise<number> {
  const queued = await NotetakerMeetingModel.find({ status: 'QUEUED', shared_from: null }).sort({ created_at: 1, _id: 1 }).lean<LeanNotetakerMeeting[]>();
  let attached = 0;
  // Oldest first: a meeting others follow was looked at before them, and keeps its own bot.
  for (const meeting of queued) {
    const primary = await primaryFor(meeting);
    if (!primary) continue;
    const res = await NotetakerMeetingModel.updateOne(
      { _id: meeting._id, status: 'QUEUED', shared_from: null },
      { $set: { shared_from: primary._id }, $push: { events: event('SHARED', 'system', 'The same call is already covered: one note taker joins, and its notes appear here.') } }
    );
    if (!res.modifiedCount) continue;
    attached += 1;
    await shareOutcome(primary._id);
  }
  return attached;
}
