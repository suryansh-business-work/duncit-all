import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { otpRedis } from '@config/queue';
import { logs } from '@observability/log';
import type { IOtpChallenge } from './otp.model';
import { mongoOtpStore } from './otp.store.mongo';
import { redisOtpStore } from './otp.store.redis';
import type { OtpStore } from './otp.store.types';

/**
 * Where one-time codes are kept: Redis, with the database behind it.
 *
 * A code must keep going out whatever Redis is doing — down, full, or not answering
 * within its timeout — so every step that starts something falls back to the
 * database. Reads look in both, which is also what lets a code issued just before a
 * deploy (or during an outage) still be typed after it. A step on a challenge
 * already in hand goes to the store that holds it.
 */
async function viaRedis<T>(step: (store: OtpStore) => Promise<T>, otherwise: () => Promise<T>): Promise<T> {
  const redis = otpRedis();
  if (!redis) return otherwise();
  try {
    return await step(redisOtpStore(redis));
  } catch (error) {
    logs.server.warn('otp.store', 'redis', { error, msg: 'Redis refused a one-time-code step — using the database' });
    return otherwise();
  }
}

const nothing = async () => null;

/** The store holding this challenge. Its count of guesses lives there and nowhere else. */
async function onHolder<T>(challenge: IOtpChallenge, step: (store: OtpStore) => Promise<T>): Promise<T> {
  if (challenge.store !== 'REDIS') return step(mongoOtpStore);
  try {
    const redis = otpRedis();
    if (!redis) throw new Error('Redis is not connected');
    return await step(redisOtpStore(redis));
  } catch (error) {
    logs.server.error('otp.store', 'holder', { error, challenge_id: String(challenge._id) });
    throw new GraphQLError('We could not check the code right now. Please send a new one and try again.', {
      extensions: { code: 'SERVICE_UNAVAILABLE' },
    });
  }
}

export const otpStore: OtpStore = {
  claimSend: (purpose, target) =>
    viaRedis((store) => store.claimSend(purpose, target), () => mongoOtpStore.claimSend(purpose, target)),

  releaseSend: (purpose, target) =>
    viaRedis((store) => store.releaseSend(purpose, target), () => mongoOtpStore.releaseSend(purpose, target)),

  save: (challenge) =>
    viaRedis(
      async (store) => {
        await store.save(challenge);
        challenge.store = 'REDIS';
      },
      async () => {
        // The id it would replace is still in Redis, which is read first: the new
        // code needs an id of its own or the old one would answer for it.
        if (challenge.store === 'REDIS') challenge._id = new Types.ObjectId();
        await mongoOtpStore.save(challenge);
        challenge.store = 'MONGO';
      }
    ),

  findById: async (id) =>
    (await viaRedis<IOtpChallenge | null>((store) => store.findById(id), nothing)) ?? mongoOtpStore.findById(id),

  async findLive(purpose, target) {
    const [kept, fallback] = await Promise.all([
      viaRedis<IOtpChallenge | null>((store) => store.findLive(purpose, target), nothing),
      mongoOtpStore.findLive(purpose, target),
    ]);
    if (!kept || !fallback) return kept ?? fallback;
    return fallback.last_sent_at > kept.last_sent_at ? fallback : kept;
  },

  takeAttempt: (challenge) => onHolder(challenge, (store) => store.takeAttempt(challenge)),
  giveBackAttempt: (challenge) => onHolder(challenge, (store) => store.giveBackAttempt(challenge)),
  accept: (challenge, proof) => onHolder(challenge, (store) => store.accept(challenge, proof)),
  setGrant: (challenge, grant_hash) => onHolder(challenge, (store) => store.setGrant(challenge, grant_hash)),
  consume: (challenge, at) => onHolder(challenge, (store) => store.consume(challenge, at)),

  async numbersAsked(purpose, owner) {
    const [kept, fallback] = await Promise.all([
      viaRedis<string[]>((store) => store.numbersAsked(purpose, owner), async () => []),
      mongoOtpStore.numbersAsked(purpose, owner),
    ]);
    return [...new Set([...kept, ...fallback])];
  },

  async recentCounts(now) {
    const [kept, fallback] = await Promise.all([
      viaRedis((store) => store.recentCounts(now), async () => null),
      mongoOtpStore.recentCounts(now),
    ]);
    if (!kept) return fallback;
    const channels = new Map(kept.channels);
    for (const [channel, count] of fallback.channels) channels.set(channel, (channels.get(channel) ?? 0) + count);
    return { sent: kept.sent + fallback.sent, verified: kept.verified + fallback.verified, channels };
  },

  async forget(addresses, phone) {
    const kept = await viaRedis((store) => store.forget(addresses, phone), async () => 0);
    return kept + (await mongoOtpStore.forget(addresses, phone));
  },
};
