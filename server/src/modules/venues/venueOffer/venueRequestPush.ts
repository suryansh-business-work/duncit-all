/**
 * The phone notification for a booking request waiting on the venue: sent when
 * the request (or a host's counter) reaches them, repeated every reminder
 * interval (Admin settings, default 60 minutes) while it is unanswered, and
 * taken down the moment it is answered or runs out. Email and WhatsApp go once,
 * with the request, and never from here.
 *
 * The push names the deadline in words, which every app build shows, and
 * carries it as `countdown_until` for the Android builds that draw a live
 * timer. Every reminder and the first push share one tag, so a newer one
 * replaces the older on the device.
 */
import { UserModel } from '@modules/access/user/user.model';
import { VenueSlotModel, type IVenueSlot } from '@modules/venues/venueSlot/venueSlot.model';
import {
  endExpiredLiveActivities,
  pushCountdownCancel,
  sendCountdownPush,
} from '@modules/engagement/notification/notification.countdown';
import { settingsService } from '@modules/platform/settings/settings.service';
import { startClusterJob } from '@utils/clusterJob';
import { logs } from '@observability/log';
import { deadlineText, fill, requestDeadline, translatorFor } from './venueRequest.text';
import { VenueRequestPushModel, type IVenueRequestPush } from './venueRequestPush.model';

const MINUTE_MS = 60_000;
const SWEEP_INTERVAL_MS = MINUTE_MS;

type RequestSlot = Pick<IVenueSlot, '_id' | 'status' | 'booked_by_pod_id' | 'owner_user_id' | 'start_at' | 'offer'>;

/** What the notification says about the request, and where tapping it goes. */
export interface VenueRequestAbout {
  podTitle: string;
  linkUrl?: string | null;
}

type TrackedRequest = Pick<IVenueRequestPush, 'slot_id' | 'owner_user_id' | 'pod_title' | 'link_url'>;

export const venueRequestTag = (slotId: unknown) => `venue-request:${String(slotId)}`;

/** Whether the next answer is the venue's: a pending hold that is not waiting on the host. */
export const awaitsVenue = (slot: Pick<RequestSlot, 'status' | 'booked_by_pod_id' | 'offer'>) =>
  slot.status === 'PENDING' && !!slot.booked_by_pod_id && (!slot.offer || slot.offer.status === 'SENT');

async function push(request: TrackedRequest, deadline: Date, titleKey: string, now: Date) {
  const ownerId = String(request.owner_user_id);
  const [owner, { urgent_minutes }] = await Promise.all([
    UserModel.findById(ownerId).select('auth.email').lean(),
    settingsService.getVenueRequestPushSettings(),
  ]);
  const t = await translatorFor(String(owner?.auth?.email ?? ''));
  await sendCountdownPush(
    {
      key: venueRequestTag(request.slot_id),
      title: fill(t(`email.venueRequest.${titleKey}`), { pod: request.pod_title }),
      body: deadlineText(t, 'pushBody', deadline, {}, now),
      linkUrl: request.link_url,
      deadline,
      urgentAt: new Date(deadline.getTime() - urgent_minutes * MINUTE_MS),
    },
    [ownerId]
  );
}

/**
 * Records that this round of the request is on the venue's phone. False when it
 * already was: the unique row per slot refuses a second one.
 */
async function track(slot: RequestSlot, about: VenueRequestAbout, round: number, now: Date): Promise<TrackedRequest | null> {
  const request = {
    owner_user_id: slot.owner_user_id,
    pod_title: about.podTitle,
    link_url: about.linkUrl ?? null,
  };
  try {
    await VenueRequestPushModel.updateOne(
      { slot_id: slot._id, $or: [{ round: { $ne: round } }, { pod_id: { $ne: slot.booked_by_pod_id } }] },
      { $set: { ...request, pod_id: slot.booked_by_pod_id, round, started_at: now, reminders: 0 } },
      { upsert: true }
    );
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null;
    throw error;
  }
  return { slot_id: slot._id as TrackedRequest['slot_id'], ...request } as TrackedRequest;
}

/** A request or a host's counter has reached the venue: notify once for this round. Never throws. */
export async function startVenueRequestPush(slot: RequestSlot, about: VenueRequestAbout): Promise<void> {
  try {
    if (!awaitsVenue(slot)) return;
    const now = new Date();
    const round = slot.offer?.round ?? 0;
    const request = await track(slot, about, round, now);
    if (request) await push(request, requestDeadline(slot), round > 1 ? 'pushCounterTitle' : 'pushTitle', now);
  } catch (error) {
    logs.server.error('venueRequestPush', 'start', { error, slot_id: String(slot._id) });
  }
}

/** The venue is to answer again without being sent anything now (it withdrew its own counter). Never throws. */
export async function resumeVenueRequestReminders(slot: RequestSlot, about: VenueRequestAbout): Promise<void> {
  try {
    if (awaitsVenue(slot)) await track(slot, about, slot.offer?.round ?? 0, new Date());
  } catch (error) {
    logs.server.error('venueRequestPush', 'resume', { error, slot_id: String(slot._id) });
  }
}

/** Deletes the row as it was read and takes the countdown down; a row somebody else changed is left. */
async function close(filter: Record<string, unknown>): Promise<boolean> {
  const row = await VenueRequestPushModel.findOneAndDelete(filter).lean();
  if (!row) return false;
  await pushCountdownCancel(venueRequestTag(row.slot_id), [String(row.owner_user_id)]);
  return true;
}

/** The request is no longer the venue's to answer: stop the reminders and the timer now. Never throws. */
export async function closeVenueRequestPush(slotId: unknown): Promise<void> {
  try {
    await close({ slot_id: slotId });
  } catch (error) {
    logs.server.error('venueRequestPush', 'close', { error, slot_id: String(slotId) });
  }
}

type Row = Pick<IVenueRequestPush, '_id' | 'slot_id' | 'owner_user_id' | 'pod_id' | 'pod_title' | 'link_url' | 'round' | 'started_at' | 'reminders'>;

/**
 * One request on this tick: closed when it is no longer open, reminded when the
 * next interval has passed. The reminder is claimed before it is sent, so two
 * servers or a restart never send one interval twice; intervals missed while
 * nothing ran collapse into one reminder.
 */
async function sweepOne(row: Row, slot: RequestSlot | undefined, everyMs: number, now: Date): Promise<'closed' | 'reminded' | null> {
  const open =
    slot && awaitsVenue(slot) && String(slot.booked_by_pod_id) === String(row.pod_id) && requestDeadline(slot) > now;
  if (!open) return (await close({ _id: row._id, round: row.round })) ? 'closed' : null;
  const due = everyMs > 0 ? Math.floor((now.getTime() - new Date(row.started_at).getTime()) / everyMs) : 0;
  if (due <= row.reminders) return null;
  const claimed = await VenueRequestPushModel.updateOne(
    { _id: row._id, round: row.round, reminders: { $lt: due } },
    { $set: { reminders: due } }
  );
  if (claimed.modifiedCount !== 1) return null;
  await push(row, requestDeadline(slot), 'pushReminderTitle', now);
  return 'reminded';
}

/** One tick over every open request. Exported so it can be run on demand. */
export async function runVenueRequestPushSweep(now = new Date()): Promise<{ reminded: number; closed: number }> {
  const done = { reminded: 0, closed: 0 };
  // The same minute tick takes down every iPhone countdown card that has run out, offers included.
  await endExpiredLiveActivities(now);
  const rows = await VenueRequestPushModel.find().lean<Row[]>();
  if (rows.length === 0) return done;
  const [{ reminder_minutes }, slots] = await Promise.all([
    settingsService.getVenueRequestPushSettings(),
    VenueSlotModel.find({ _id: { $in: rows.map((row) => row.slot_id) } })
      .select('status booked_by_pod_id owner_user_id start_at offer.status offer.round offer.expires_at')
      .lean<RequestSlot[]>(),
  ]);
  const slotById = new Map(slots.map((slot) => [String(slot._id), slot]));
  for (const row of rows) {
    try {
      // eslint-disable-next-line no-await-in-loop -- one request at a time; the push service is shared
      const outcome = await sweepOne(row, slotById.get(String(row.slot_id)), reminder_minutes * MINUTE_MS, now);
      if (outcome) done[outcome] += 1;
    } catch (error) {
      logs.server.error('venueRequestPush', 'sweep', { error, slot_id: String(row.slot_id) });
    }
  }
  return done;
}

/** Start the minute loop (one server only, like every scheduler). Returns a stop function. */
export function startVenueRequestPushScheduler(): () => void {
  return startClusterJob({
    component: 'venue-request-push',
    operation: 'sweep',
    firstDelayMs: SWEEP_INTERVAL_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: () => runVenueRequestPushSweep(),
  });
}
