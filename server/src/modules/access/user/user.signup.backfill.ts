/**
 * One-off fill of `signup.platform` for accounts created before it was
 * recorded (user.signup.ts). Run through `scripts/backfill-signup-platform.ts`
 * (dry run first), never on boot.
 *
 * The platform is the one of the account's EARLIEST known record — its first
 * app session (product analytics) or its first sign-in (login activity, last
 * 90 days) — and is stored as INFERRED, so a reader can always tell it from a
 * platform recorded at creation. An account with no such record is left
 * alone and keeps reading as UNKNOWN; nothing is guessed.
 *
 * Idempotent and safe beside live traffic: it only writes accounts that have
 * no `signup.platform` yet (the filter is part of each update), so a re-run,
 * or an account created while it runs, is never overwritten.
 */
import { Types } from 'mongoose';
import { inSequence } from '@utils/in-sequence';
import { AppSessionModel } from '@modules/platform/analytics/appSession.model';
import { LoginActivityModel } from '@modules/access/auth/login-activity/loginActivity.model';
import { UserModel } from './user.model';
import type { SignupPlatform } from './user.constants';

/** Product analytics names platforms in lower case; mWeb and the native web build are both the member web. */
export const SESSION_SIGNUP_PLATFORMS: Partial<Record<string, SignupPlatform>> = {
  android: 'ANDROID',
  ios: 'IOS',
  web: 'MWEB',
  mweb: 'MWEB',
};

/** The sign-up platform a recorded sign-in points to, or null when it is a console or unknown. */
export function loginSignupPlatform(surface?: string | null, os?: string | null): SignupPlatform | null {
  const declared = (surface ?? '').toUpperCase();
  if (declared === 'MWEB') return 'MWEB';
  if (declared !== 'NATIVE') return null;
  if (os === 'Android') return 'ANDROID';
  if (os === 'iOS') return 'IOS';
  return null;
}

interface Earliest {
  at: Date;
  platform: SignupPlatform;
}

/** Keep the earlier of two records for an account. */
export function keepEarliest(seen: Map<string, Earliest>, userId: Types.ObjectId | string | null, platform: SignupPlatform | null, at: unknown): void {
  if (!userId || !platform || !(at instanceof Date)) return;
  const key = String(userId);
  const current = seen.get(key);
  if (!current || at < current.at) seen.set(key, { at, platform });
}

async function earliestRecords(): Promise<Map<string, Earliest>> {
  const seen = new Map<string, Earliest>();
  const sessions = await AppSessionModel.aggregate<{ _id: { user: Types.ObjectId; platform: string }; first: Date }>([
    { $match: { user_id: { $ne: null } } },
    { $group: { _id: { user: '$user_id', platform: '$platform' }, first: { $min: '$started_at' } } },
  ]);
  for (const row of sessions) keepEarliest(seen, row._id.user, SESSION_SIGNUP_PLATFORMS[row._id.platform] ?? null, row.first);

  const logins = await LoginActivityModel.aggregate<{ _id: { user: Types.ObjectId; surface: string | null; os: string | null }; first: Date }>([
    { $group: { _id: { user: '$user_id', surface: '$surface', os: '$os' }, first: { $min: '$signed_in_at' } } },
  ]);
  for (const row of logins) keepEarliest(seen, row._id.user, loginSignupPlatform(row._id.surface, row._id.os), row.first);
  return seen;
}

const BATCH_SIZE = 500;
type BulkOps = Parameters<typeof UserModel.collection.bulkWrite>[0];

export interface SignupBackfillResult {
  /** Accounts the history can name an earliest platform for. */
  inferred: number;
  /** How many of those per platform. */
  by_platform: Record<SignupPlatform, number>;
  /** Accounts actually written (0 on a dry run; accounts that already had one are skipped). */
  written: number;
}

export async function backfillSignupPlatforms({ dryRun }: { dryRun: boolean }): Promise<SignupBackfillResult> {
  const seen = await earliestRecords();
  const byPlatform: Record<SignupPlatform, number> = { ANDROID: 0, IOS: 0, MWEB: 0, OTHER: 0 };
  for (const record of seen.values()) byPlatform[record.platform] += 1;
  let written = 0;
  if (!dryRun) {
    const ops: BulkOps = [...seen].map(([id, record]) => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(id), 'signup.platform': { $exists: false } },
        update: { $set: { signup: { platform: record.platform, source: 'INFERRED' } } },
      },
    }));
    const batches: BulkOps[] = [];
    for (let start = 0; start < ops.length; start += BATCH_SIZE) batches.push(ops.slice(start, start + BATCH_SIZE));
    // One batch at a time, as before, so a big backfill never floods the database.
    const results = await inSequence(batches, (batch) => UserModel.collection.bulkWrite(batch, { ordered: false }));
    written = results.reduce((sum, result) => sum + result.modifiedCount, 0);
  }
  return { inferred: seen.size, by_platform: byPlatform, written };
}
