import { Schema, model } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';

/**
 * Whether each agent's CRM web or app is signed in to Vobiz for in-app calls.
 * A token-signed client is not a Vobiz endpoint, so Vobiz has no registration
 * list to read: the client reports its own state (on register, unregister,
 * failure and a heartbeat), and the Tech portal shows it. A report older than
 * {@link PRESENCE_STALE_MS} reads as offline, so a closed tab does not stay
 * "registered" forever.
 */

export const VOIP_PLATFORMS = ['WEB', 'ANDROID', 'IOS'] as const;
export type VoipPlatform = (typeof VOIP_PLATFORMS)[number];
/** Clients report at least every 5 minutes while signed in; two missed reports read as offline. */
export const PRESENCE_STALE_MS = 11 * 60_000;
const MAX_ERROR_LENGTH = 200;

const presenceSchema = new Schema(
  {
    user_id: { type: String, required: true },
    platform: { type: String, enum: VOIP_PLATFORMS, required: true },
    registered: { type: Boolean, default: false },
    error: { type: String, default: '' },
    last_seen_at: { type: Date, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
presenceSchema.index({ user_id: 1, platform: 1 }, { unique: true });

export const VoipPresenceModel = model('CrmVoipPresence', presenceSchema);

export const isVoipPlatform = (value: unknown): value is VoipPlatform =>
  typeof value === 'string' && (VOIP_PLATFORMS as readonly string[]).includes(value);

/** Keep one client's latest state. The error is trimmed: it is the SDK's reason, never a credential. */
export async function reportVoipPresence(userId: string, platform: VoipPlatform, registered: boolean, error?: string | null): Promise<boolean> {
  await VoipPresenceModel.updateOne(
    { user_id: userId, platform },
    { $set: { registered, error: (error ?? '').trim().slice(0, MAX_ERROR_LENGTH), last_seen_at: new Date() } },
    { upsert: true }
  );
  return true;
}

interface PresenceRow {
  user_id: string;
  platform: VoipPlatform;
  registered: boolean;
  error: string;
  last_seen_at: Date;
}

/** Every agent client that ever signed in, newest first, with its live state and the agent's name. */
export async function listVoipPresence(authId: string, now: Date = new Date()) {
  const rows = await VoipPresenceModel.find({}).sort({ last_seen_at: -1 }).limit(500).lean<PresenceRow[]>();
  const ids = [...new Set(rows.map((row) => row.user_id))];
  const users = await UserModel.find({ _id: { $in: ids } })
    .select('profile.first_name profile.last_name auth.email')
    .lean<{ _id: unknown; profile?: { first_name?: string; last_name?: string }; auth?: { email?: string } }[]>();
  const byId = new Map(
    users.map((user) => [
      String(user._id),
      { name: [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' '), email: user.auth?.email ?? '' },
    ])
  );
  return rows.map((row) => {
    const fresh = now.getTime() - new Date(row.last_seen_at).getTime() < PRESENCE_STALE_MS;
    return {
      user_id: row.user_id,
      name: byId.get(row.user_id)?.name ?? '',
      email: byId.get(row.user_id)?.email ?? '',
      identity: authId ? `${row.user_id}_${authId}` : '',
      platform: row.platform,
      registered: row.registered && fresh,
      error: row.error || null,
      last_seen_at: new Date(row.last_seen_at).toISOString(),
    };
  });
}
