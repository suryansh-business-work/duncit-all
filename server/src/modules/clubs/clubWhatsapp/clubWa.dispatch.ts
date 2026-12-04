import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import { inSequence } from '@utils/in-sequence';
import { ClubModel } from '@modules/clubs/club/club.model';
import { CLAIM_LEASE_MS, MAX_ATTEMPTS, MINUTE_MS } from './clubWa.constants';
import { ClubWaDestinationStateModel, ClubWaEventModel, ClubWaGlobalModel, ClubWaSettingsModel, type ClubWaDestination, type IClubWaEvent, type IClubWaSettings } from './clubWa.model';
import { accountProblem, postToGroup, recordNotSent, type GroupPost } from './clubWa.send';
import { groupSubjects, hashOf, messageFor, type Subject } from './clubWa.subjects';

/**
 * Turning pending events into group messages, once across the cluster (the
 * tick runs on the scheduler leader) and one group at a time (the claim).
 *
 * A destination speaks only when:
 *  - its oldest waiting event is older than its batching window (so a burst of
 *    bookings becomes one message),
 *  - its last message is older than its minimum interval,
 *  - its account is linked and connected (otherwise everything waits: a
 *    disconnected number pauses the club, it does not lose events), and
 *  - the text differs from what it last said about that subject.
 * One message per destination per tick; the rest waits for the next window.
 */

export const SKIP = {
  AUTOMATION_OFF: 'AUTOMATION_OFF',
  TRIGGER_OFF: 'TRIGGER_OFF',
  NO_DESTINATION: 'NO_DESTINATION',
  GROUP_PROVIDER: 'PROVIDER_CANNOT_POST_TO_GROUPS',
  NOTHING_TO_SAY: 'NOTHING_TO_SAY',
  DUPLICATE: 'DUPLICATE',
  GAVE_UP: 'SEND_FAILED',
} as const;

const SYSTEM = { id: '', name: 'Club automation' };
const MAX_CLUBS_PER_TICK = 50;

async function closeEvents(events: readonly IClubWaEvent[], status: 'SKIPPED' | 'FAILED', reason: string, now: Date): Promise<void> {
  if (events.length === 0) return;
  await ClubWaEventModel.updateMany({ _id: { $in: events.map((event) => event._id) }, status: 'PENDING' }, { $set: { status, reason, processed_at: now } });
}

/** Marks events answered by one destination; `sent` when it really went out there. */
async function markDone(events: readonly IClubWaEvent[], destinationId: Types.ObjectId, outcome: { sent: boolean; communication_id: Types.ObjectId | null; reason: string }): Promise<void> {
  await ClubWaEventModel.updateMany(
    { _id: { $in: events.map((event) => event._id) } },
    {
      $addToSet: { done_destinations: destinationId, ...(outcome.communication_id ? { communication_ids: outcome.communication_id } : {}) },
      ...(outcome.sent ? { $set: { sent_any: true } } : { $set: { reason: outcome.reason } }),
    }
  );
}

/** Events every live destination has answered get their final status. */
async function settle(clubId: Types.ObjectId, destinationIds: readonly Types.ObjectId[], now: Date): Promise<void> {
  const where = { club_id: clubId, status: 'PENDING', done_destinations: { $all: destinationIds } };
  await ClubWaEventModel.updateMany({ ...where, sent_any: true }, { $set: { status: 'SENT', reason: '', processed_at: now } });
  await ClubWaEventModel.updateMany({ ...where, sent_any: false, reason: SKIP.DUPLICATE }, { $set: { status: 'SUPPRESSED', processed_at: now } });
  await ClubWaEventModel.updateMany({ ...where, sent_any: false }, { $set: { status: 'SKIPPED', processed_at: now } });
}

/** Takes the destination for this run, or null when another run holds it. */
async function claim(clubId: Types.ObjectId, destinationId: Types.ObjectId, now: Date): Promise<string | null> {
  const claimId = randomUUID();
  await ClubWaDestinationStateModel.updateOne({ club_id: clubId, destination_id: destinationId }, { $setOnInsert: { club_id: clubId, destination_id: destinationId } }, { upsert: true });
  const taken = await ClubWaDestinationStateModel.findOneAndUpdate(
    { club_id: clubId, destination_id: destinationId, $or: [{ claimed_at: null }, { claimed_at: { $lt: new Date(now.getTime() - CLAIM_LEASE_MS) } }] },
    { $set: { claim_id: claimId, claimed_at: now } },
    { new: true }
  );
  return taken ? claimId : null;
}

const release = (clubId: Types.ObjectId, destinationId: Types.ObjectId, claimId: string, set: Record<string, unknown> = {}) =>
  ClubWaDestinationStateModel.updateOne({ club_id: clubId, destination_id: destinationId, claim_id: claimId }, { $set: { ...set, claim_id: '', claimed_at: null } });

interface DestinationRun {
  settings: IClubWaSettings;
  destination: ClubWaDestination;
  clubName: string;
  events: IClubWaEvent[];
  now: Date;
}

/** Whether this destination may speak now; the events wait otherwise. */
async function due(run: DestinationRun): Promise<boolean> {
  const { destination, events, now, settings } = run;
  const oldest = Math.min(...events.map((event) => event.created_at.getTime()));
  if (now.getTime() - oldest < destination.batch_minutes * MINUTE_MS) return false;
  const state = await ClubWaDestinationStateModel.findOne({ club_id: settings.club_id, destination_id: destination._id }).select('last_sent_at').lean();
  return !state?.last_sent_at || now.getTime() - state.last_sent_at.getTime() >= destination.min_interval_minutes * MINUTE_MS;
}

const postOf = (run: DestinationRun, subject: Subject, text: string, trigger: string): Omit<GroupPost, 'image_url'> => ({
  destination: run.destination,
  text,
  club_id: run.settings.club_id,
  pod_id: subject.pod_id,
  trigger,
  source: 'AUTOMATION',
  initiated_by_id: SYSTEM.id,
  initiated_by_name: SYSTEM.name,
  event_count: subject.events.length,
});

/** Speaks about the oldest subject that has something new to say. Returns the error of a failed send, or ''. */
async function speak(run: DestinationRun, claimId: string): Promise<string> {
  const { settings, destination, now } = run;
  const state = await ClubWaDestinationStateModel.findOne({ club_id: settings.club_id, destination_id: destination._id }).lean();
  const hashes = new Map(Object.entries(state?.last_hashes ?? {}));
  for (const subject of groupSubjects(run.events).subjects) {
    const message = await messageFor(subject, settings, run.clubName);
    if (!message) {
      await markDone(subject.events, destination._id, { sent: false, communication_id: null, reason: SKIP.NOTHING_TO_SAY });
      continue;
    }
    const hash = hashOf(`${message.text}\n${message.image_url}`);
    if (hashes.get(subject.key) === hash) {
      const id = await recordNotSent(postOf(run, subject, message.text, message.trigger), 'SUPPRESSED', SKIP.DUPLICATE);
      await markDone(subject.events, destination._id, { sent: false, communication_id: id, reason: SKIP.DUPLICATE });
      continue;
    }
    const result = await postToGroup({ ...postOf(run, subject, message.text, message.trigger), image_url: message.image_url }, now);
    if (!result.ok) {
      await ClubWaEventModel.updateMany({ _id: { $in: subject.events.map((event) => event._id) } }, { $inc: { attempts: 1 } });
      return result.error;
    }
    await markDone(subject.events, destination._id, { sent: true, communication_id: result.communication_id, reason: '' });
    await release(settings.club_id, destination._id, claimId, { last_sent_at: now, [`last_hashes.${subject.key}`]: hash, last_error: '' });
    return '';
  }
  return '';
}

async function runDestination(run: DestinationRun): Promise<void> {
  const { settings, destination, now } = run;
  if (!(await due(run))) return;
  const problem = await accountProblem(destination.account_key);
  if (problem) {
    await ClubWaDestinationStateModel.updateOne({ club_id: settings.club_id, destination_id: destination._id }, { $set: { last_error: problem } }, { upsert: true });
    return;
  }
  const claimId = await claim(settings.club_id, destination._id, now);
  if (!claimId) return;
  try {
    const error = await speak(run, claimId);
    await release(settings.club_id, destination._id, claimId, error ? { last_error: error } : {});
  } catch (error) {
    await release(settings.club_id, destination._id, claimId, { last_error: error instanceof Error ? error.message.slice(0, 500) : 'Dispatch failed' });
    throw error;
  }
}

/** Events no destination can ever answer are closed now, with the reason a person reads in the log. */
async function closeUnanswerable(settings: IClubWaSettings | null, events: IClubWaEvent[], now: Date): Promise<IClubWaEvent[]> {
  if (!settings?.enabled) return closeEvents(events, 'SKIPPED', SKIP.AUTOMATION_OFF, now).then(() => []);
  if (settings.group_provider !== 'OPENWA') return closeEvents(events, 'SKIPPED', SKIP.GROUP_PROVIDER, now).then(() => []);
  if (!settings.destinations.some((destination) => destination.enabled)) return closeEvents(events, 'SKIPPED', SKIP.NO_DESTINATION, now).then(() => []);
  const off = events.filter((event) => !settings.triggers[event.trigger]);
  const tired = events.filter((event) => event.attempts >= MAX_ATTEMPTS);
  await closeEvents(off, 'SKIPPED', SKIP.TRIGGER_OFF, now);
  await closeEvents(tired, 'FAILED', SKIP.GAVE_UP, now);
  const closed = new Set([...off, ...tired].map((event) => String(event._id)));
  const { orphans } = groupSubjects(events);
  await closeEvents(orphans, 'SKIPPED', SKIP.NOTHING_TO_SAY, now);
  for (const orphan of orphans) closed.add(String(orphan._id));
  return events.filter((event) => !closed.has(String(event._id)));
}

export async function dispatchClub(clubId: Types.ObjectId, now = new Date()): Promise<void> {
  const [settings, club, pending] = await Promise.all([
    ClubWaSettingsModel.findOne({ club_id: clubId }),
    ClubModel.findById(clubId).select('club_name').lean<{ club_name: string }>(),
    ClubWaEventModel.find({ club_id: clubId, status: 'PENDING' }).sort({ created_at: 1 }).limit(500),
  ]);
  const open = await closeUnanswerable(settings, pending, now);
  // A paused club keeps its events for when it is switched back on.
  if (!settings || settings.paused || open.length === 0) return;
  const live = settings.destinations.filter((destination) => destination.enabled);
  await inSequence(live, async (destination) => {
    const events = open.filter((event) => !event.done_destinations.some((id) => id.equals(destination._id)));
    if (events.length > 0) await runDestination({ settings, destination, clubName: club?.club_name ?? '', events, now });
  });
  await settle(clubId, live.map((destination) => destination._id), now);
}

export async function runClubWaTick(now = new Date()): Promise<number> {
  const global = await ClubWaGlobalModel.findOne({ key: 'GLOBAL' }).select('paused').lean();
  if (global?.paused) return 0;
  const clubIds: Types.ObjectId[] = await ClubWaEventModel.distinct('club_id', { status: 'PENDING' });
  const batch = clubIds.slice(0, MAX_CLUBS_PER_TICK);
  await inSequence(batch, (clubId) => dispatchClub(clubId, now));
  return batch.length;
}
