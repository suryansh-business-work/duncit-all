import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { PodModel } from '@modules/pods/pod/pod.model';
import type { ClubWaTrigger } from './clubWa.constants';
import { ClubWaEventModel, ClubWaSettingsModel } from './clubWa.model';

/**
 * The one call every hook makes when something a club may announce happened.
 *
 * - Only a club that switched automation on and that trigger on keeps the event.
 * - `key` makes it once-only: pass what already identifies the happening
 *   (the payment id for a paid booking, the follow id for a member joining),
 *   so a retried webhook or a second finalise lands on the same row.
 * - It never throws: a booking or a payment must never fail because a group
 *   message could not be queued.
 */

export interface ClubWaHappening {
  trigger: ClubWaTrigger;
  /** What makes it unique, e.g. `payment:<id>`, `club-follow:<id>`. */
  key: string;
  club_id?: string | Types.ObjectId | null;
  pod_id?: string | Types.ObjectId | null;
  user_id?: string | Types.ObjectId | null;
}

const idOf = (value: string | Types.ObjectId | null | undefined): Types.ObjectId | null => {
  if (!value) return null;
  const text = String(value);
  return Types.ObjectId.isValid(text) ? new Types.ObjectId(text) : null;
};

async function clubOf(happening: ClubWaHappening, podId: Types.ObjectId | null): Promise<Types.ObjectId | null> {
  const given = idOf(happening.club_id);
  if (given || !podId) return given;
  // A cancelled pod is soft-deleted by the time its cancellation is told.
  const pod = await PodModel.findById(podId).setOptions({ includeDeleted: true }).select('club_id').lean<{ club_id?: Types.ObjectId | null }>();
  return idOf(pod?.club_id ?? null);
}

const DUPLICATE_KEY = 11000;

/** True when the event was kept (new or already there), false when the club does not want it. */
export async function recordClubWaEvent(happening: ClubWaHappening): Promise<boolean> {
  try {
    const pod_id = idOf(happening.pod_id);
    const club_id = await clubOf(happening, pod_id);
    if (!club_id) return false;
    const settings = await ClubWaSettingsModel.findOne({ club_id }).select('enabled triggers destinations').lean();
    const wanted = settings?.enabled && settings.triggers?.[happening.trigger] && settings.destinations.some((destination) => destination.enabled);
    if (!wanted) return false;
    const event_key = `${happening.trigger}:${happening.key}`;
    await ClubWaEventModel.updateOne(
      { event_key },
      { $setOnInsert: { event_key, club_id, pod_id, user_id: idOf(happening.user_id), trigger: happening.trigger, status: 'PENDING' } },
      { upsert: true }
    );
    return true;
  } catch (error) {
    // Two copies of the same event racing: the other one won, which is the point.
    if ((error as { code?: number }).code === DUPLICATE_KEY) return true;
    logs.server.error('club-whatsapp', 'record', { error, msg: 'A club WhatsApp event could not be queued', trigger: happening.trigger });
    return false;
  }
}
