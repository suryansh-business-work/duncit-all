import type { Types } from 'mongoose';
import { currentEmailSource } from '@modules/content/emailLog/emailLog.service';
import { logs } from '@observability/log';
import { MARKETING_WORDING_KEYS, marketingWording } from './marketingWording';
import { PushPreferenceEventModel, PushPreferenceModel } from './pushPreference.model';

/**
 * The accounts that switched promotional push off. Throws when it cannot be
 * read: a campaign that cannot tell who refused must wait, not push to them.
 */
export async function promotionalPushOff(ids: readonly (string | Types.ObjectId)[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await PushPreferenceModel.find({ user_id: { $in: ids }, promotional: false }).select('user_id').lean();
  return new Set(rows.map((row) => String(row.user_id)));
}

/** Whether this account gets promotional push. Unasked reads as on, as it always has. */
export async function wantsPromotionalPush(userId: string): Promise<boolean> {
  return !(await promotionalPushOff([userId])).has(userId);
}

/** Save the choice and the proof of it. The proof goes first: a yes nobody can prove must not be acted on. */
export async function setPromotionalPush(userId: string, promotional: boolean): Promise<void> {
  const surface = currentEmailSource();
  await PushPreferenceEventModel.create({
    user_id: userId,
    enabled: promotional,
    source: surface.source,
    source_detail: surface.detail,
    ...(await marketingWording(promotional ? MARKETING_WORDING_KEYS.PUSH : null)),
  });
  await PushPreferenceModel.updateOne({ user_id: userId }, { $set: { promotional } }, { upsert: true });
  logs.server.info('marketingConsent', 'push', { user_id: userId, promotional, source: surface.source });
}
