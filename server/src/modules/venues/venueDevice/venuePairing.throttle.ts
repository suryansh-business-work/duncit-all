import crypto from 'node:crypto';
import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { logs } from '@observability/log';
import { DEVICE_LOG, PAIRING_CALLER_MAX_FAILURES, PAIRING_CALLER_WINDOW_SECONDS, VENUE_PAIRING_LOCKED } from './venueDevice.constants';
import { VenuePairingThrottleModel } from './venuePairing.model';
import { isDuplicateKey } from './venueSmart.shared';

/**
 * Brute-force guard for the public pairing calls. Every wrong code counts
 * against the caller's IP and, when the app sends one, its device id; a caller
 * with too many in the window is refused before any code is even looked up.
 * Keys are hashed: no IP address is stored.
 */

const hashKey = (raw: string) => crypto.createHash('sha256').update(raw).digest('hex');

export function callerKeys(ctx: GraphQLContext): string[] {
  const ip = typeof ctx.req.ip === 'string' && ctx.req.ip ? ctx.req.ip : 'unknown';
  const keys = [hashKey(`ip:${ip}`)];
  if (ctx.device_id) keys.push(hashKey(`device:${ctx.device_id}`));
  return keys;
}

export async function assertCallerAllowed(keys: readonly string[]): Promise<void> {
  const locked = await VenuePairingThrottleModel.exists({
    key: { $in: keys },
    window_ends_at: { $gt: new Date() },
    failures: { $gte: PAIRING_CALLER_MAX_FAILURES },
  });
  if (!locked) return;
  logs.server.warn(DEVICE_LOG, 'pairing-locked', { keys: keys.length });
  throw new GraphQLError('Too many wrong codes. Wait a few minutes and try again.', { extensions: { code: VENUE_PAIRING_LOCKED } });
}

/** One more wrong code for each key: a window still open counts on, an ended one starts again at 1. */
async function countFailure(key: string, now: Date): Promise<void> {
  const fresh = new Date(now.getTime() + PAIRING_CALLER_WINDOW_SECONDS * 1000);
  const open = { $gt: ['$window_ends_at', now] };
  await VenuePairingThrottleModel.updateOne(
    { key },
    [
      {
        $set: {
          failures: { $cond: [open, { $add: ['$failures', 1] }, 1] },
          window_ends_at: { $cond: [open, '$window_ends_at', fresh] },
        },
      },
    ],
    { upsert: true }
  );
}

export async function recordCallerFailure(keys: readonly string[]): Promise<void> {
  const now = new Date();
  for (const key of keys) {
    // Two wrong codes at once can race to create the key's row; the loser counts on the winner's.
    await countFailure(key, now).catch((error: unknown) => {
      if (isDuplicateKey(error)) return countFailure(key, now);
      throw error;
    });
  }
}
