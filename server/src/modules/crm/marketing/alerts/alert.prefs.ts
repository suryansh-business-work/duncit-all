import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';
import { ALERT_KINDS, ALERT_MUTES, type AlertKind, type AlertMute } from './alert.types';

/**
 * One person's bell: how far they have read, whether it makes a sound and what
 * it tells them of. Kept on the server, so it is the same on every device.
 */
export interface AlertPrefs {
  /** Everything up to here has been read. */
  seen_at: Date;
  muted: boolean;
  /** When the sound comes back; null while it is on, or off until it is switched on. */
  muted_until: Date | null;
  off_kinds: AlertKind[];
}

const HOUR_MS = 3_600_000;
/** Somebody who never opened the bell is told of the last day, not of a week they were not here for. */
const FIRST_LOOK_MS = 24 * HOUR_MS;
const MUTE_MS: Readonly<Partial<Record<AlertMute, number>>> = { HOUR: HOUR_MS, EIGHT_HOURS: 8 * HOUR_MS };

const prefsSchema = new Schema(
  {
    user_id: { type: String, required: true, unique: true },
    seen_at: { type: Date, default: null },
    muted_always: { type: Boolean, default: false },
    muted_until: { type: Date, default: null },
    off_kinds: { type: [{ type: String, enum: ALERT_KINDS }], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const MarketingAlertPrefsModel = model('MarketingAlertPrefs', prefsSchema, 'marketing_alert_prefs');

export async function alertPrefs(userId: string, now = new Date()): Promise<AlertPrefs> {
  const doc = await MarketingAlertPrefsModel.findOne({ user_id: userId }).lean();
  const until = doc?.muted_until && doc.muted_until > now ? doc.muted_until : null;
  const always = Boolean(doc?.muted_always);
  return {
    seen_at: doc?.seen_at ?? new Date(now.getTime() - FIRST_LOOK_MS),
    muted: always || until !== null,
    muted_until: always ? null : until,
    off_kinds: [...(doc?.off_kinds ?? [])],
  };
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** Read up to a moment, never past now and never back to before what was read already. */
export async function markSeen(userId: string, upTo: string | null | undefined, now = new Date()): Promise<void> {
  const at = upTo ? new Date(upTo) : now;
  if (Number.isNaN(at.getTime())) badInput('up_to: not a time');
  await MarketingAlertPrefsModel.updateOne({ user_id: userId }, { $max: { seen_at: at > now ? now : at } }, { upsert: true });
}

const prefsInput = z.object({ mute: z.enum(ALERT_MUTES).nullish(), off_kinds: z.array(z.enum(ALERT_KINDS)).nullish() }).strict();

export async function saveAlertPrefs(userId: string, input: unknown, now = new Date()): Promise<AlertPrefs> {
  const parsed = prefsInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    badInput(`${issue.path.join('.') || 'input'}: ${issue.message}`);
  }
  const { mute, off_kinds: off } = parsed.data;
  const span = mute ? MUTE_MS[mute] : undefined;
  const set = {
    ...(mute ? { muted_always: mute === 'ALWAYS', muted_until: span ? new Date(now.getTime() + span) : null } : {}),
    ...(off ? { off_kinds: [...new Set(off)] } : {}),
  };
  await MarketingAlertPrefsModel.updateOne({ user_id: userId }, { $set: set }, { upsert: true });
  return alertPrefs(userId, now);
}
