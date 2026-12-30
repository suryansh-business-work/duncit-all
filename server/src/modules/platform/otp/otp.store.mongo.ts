import { isValidObjectId } from 'mongoose';
import { OTP_RESEND_RESET_MS, resendWaitSeconds } from './otp.constants';
import { OtpChallengeModel, type IOtpChallenge, type OtpPurpose } from './otp.model';
import { HOUR_MS, type OtpLookup, type OtpStore } from './otp.store.types';

/**
 * One-time codes in the database: the fallback `otp.store` uses when Redis cannot
 * answer, and the only store where Redis is not configured (local dev, tests).
 */
const SECRET_FIELDS = '+sms_request_id +grant_hash';

/** The ONE field a challenge is looked up by. */
const targetFilter = (target: Readonly<OtpLookup>) => {
  if (target.scope) return { scope: target.scope };
  return target.email ? { email: target.email } : { phone_number: target.phone_number };
};

const loaded = (doc: IOtpChallenge | null): IOtpChallenge | null => (doc ? { ...doc, store: 'MONGO' } : null);

const newest = (purpose: OtpPurpose, target: Readonly<OtpLookup>, live: Record<string, unknown>) =>
  OtpChallengeModel.findOne({ purpose, ...targetFilter(target), consumed_at: null, ...live })
    .select(SECRET_FIELDS)
    .sort({ last_sent_at: -1 })
    .lean<IOtpChallenge>();

async function patch(challenge: IOtpChallenge, fields: Partial<IOtpChallenge>): Promise<void> {
  Object.assign(challenge, fields);
  await OtpChallengeModel.updateOne({ _id: challenge._id }, { $set: fields });
}

export const mongoOtpStore: OtpStore = {
  async claimSend(purpose, target) {
    const last = await newest(purpose, target, {
      verified_at: null,
      last_sent_at: { $gt: new Date(Date.now() - OTP_RESEND_RESET_MS) },
    });
    if (!last) return { sends: 1 };
    const sends = last.send_count ?? 1;
    const wait_ms = last.last_sent_at.getTime() + resendWaitSeconds(sends) * 1000 - Date.now();
    return wait_ms > 0 ? { wait_ms } : { sends: sends + 1 };
  },

  // Nothing to undo: the count is written with the challenge.
  releaseSend: async () => undefined,

  async save(challenge) {
    const { _id, store: _store, created_at: _created, updated_at: _updated, ...fields } = challenge;
    await OtpChallengeModel.findOneAndUpdate({ _id }, { $set: fields }, { upsert: true });
  },

  findById: async (id) =>
    isValidObjectId(id)
      ? loaded(await OtpChallengeModel.findById(id).select(SECRET_FIELDS).lean<IOtpChallenge>())
      : null,

  findLive: async (purpose, target) =>
    loaded(await newest(purpose, target, { expires_at: { $gt: new Date() } })),

  async takeAttempt(challenge) {
    const doc = await OtpChallengeModel.findOneAndUpdate(
      { _id: challenge._id },
      { $inc: { attempts: 1 } },
      { new: true }
    ).lean<IOtpChallenge>();
    // Gone since it was read (expired and swept): no guess is left on it.
    return doc?.attempts ?? Number.POSITIVE_INFINITY;
  },

  async giveBackAttempt(challenge) {
    await OtpChallengeModel.updateOne({ _id: challenge._id }, { $inc: { attempts: -1 } });
  },

  accept: (challenge, proof) => patch(challenge, proof),

  setGrant: (challenge, grant_hash) => patch(challenge, { grant_hash }),

  async consume(challenge, at) {
    const spent = await OtpChallengeModel.findOneAndUpdate(
      { _id: challenge._id, consumed_at: null },
      { $set: { consumed_at: at } },
      { new: true }
    );
    return Boolean(spent);
  },

  numbersAsked: (purpose, owner) =>
    OtpChallengeModel.distinct('phone_number', {
      purpose,
      'context.email': owner,
      created_at: { $gt: new Date(Date.now() - HOUR_MS) },
    }),

  async recentCounts(now) {
    const rows = await OtpChallengeModel.find({
      last_sent_at: { $gte: new Date(now.getTime() - HOUR_MS) },
      'mediums.0': { $exists: true },
    })
      .select('mediums verified_at')
      .lean<Pick<IOtpChallenge, 'mediums' | 'verified_at'>[]>();
    const channels = new Map<string, number>();
    for (const medium of rows.flatMap((row) => row.mediums)) channels.set(medium, (channels.get(medium) ?? 0) + 1);
    return { sent: rows.length, verified: rows.filter((row) => row.verified_at).length, channels };
  },

  async forget(addresses, phone) {
    const or: Record<string, unknown>[] = [{ email: addresses }];
    if (phone) or.push({ phone_number: phone });
    return (await OtpChallengeModel.deleteMany({ $or: or })).deletedCount;
  },
};
