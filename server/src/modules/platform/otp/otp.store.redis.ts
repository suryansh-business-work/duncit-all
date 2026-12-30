import type { ChainableCommander, Redis } from 'ioredis';
import { Types } from 'mongoose';
import { OTP_PROOF_TTL_MS, OTP_RESEND_COOLDOWN_SEC, OTP_RESEND_RESET_MS, resendWaitSeconds } from './otp.constants';
import type { IOtpChallenge, OtpPurpose } from './otp.model';
import { HOUR_MS, lookupKey, type OtpLookup, type OtpStore } from './otp.store.types';

/**
 * One-time codes in Redis.
 *
 * Every key carries its own expiry, set in the same step that writes it: this Redis
 * never evicts, so a key left without one would stay for good. Anything two requests
 * can race on (a send slot, a guess, the spend) is one atomic command.
 */
const recordKey = (id: string) => `otp:c:${id}`;
const attemptsKey = (id: string) => `otp:a:${id}`;
const usedKey = (id: string) => `otp:u:${id}`;
const liveKey = (purpose: OtpPurpose, target: Readonly<OtpLookup>) => `otp:l:${purpose}:${lookupKey(target)}`;
const waitKey = (purpose: OtpPurpose, target: Readonly<OtpLookup>) => `otp:w:${purpose}:${lookupKey(target)}`;
const sendsKey = (purpose: OtpPurpose, target: Readonly<OtpLookup>) => `otp:n:${purpose}:${lookupKey(target)}`;
const numbersKey = (purpose: OtpPurpose, owner: string) => `otp:p:${purpose}:${owner}`;

const MINUTE_MS = 60_000;
const minuteKey = (at: number) => `otp:s:${Math.floor(at / MINUTE_MS)}`;
const CHANNEL_FIELD = 'channel:';

const msUntil = (at: Date): number => Math.max(at.getTime() - Date.now(), 1);

/** Run a transaction and hand back its answers; any refused command refuses the whole step. */
async function run(step: ChainableCommander): Promise<unknown[]> {
  const answers = await step.exec();
  if (!answers) throw new Error('Redis dropped the transaction');
  return answers.map(([error, value]) => {
    if (error) throw error;
    return value;
  });
}

const DATES = ['expires_at', 'code_expires_at', 'verified_at', 'last_sent_at', 'created_at', 'updated_at'] as const;

function serialize(challenge: IOtpChallenge): string {
  const { store: _store, consumed_at: _consumed, attempts: _attempts, ...record } = challenge;
  return JSON.stringify(record);
}

function parse(raw: string, used: string | null): IOtpChallenge {
  const record = JSON.parse(raw) as Record<string, unknown>;
  for (const field of DATES) record[field] = record[field] ? new Date(String(record[field])) : null;
  return {
    ...(record as unknown as IOtpChallenge),
    _id: new Types.ObjectId(String(record._id)),
    consumed_at: used ? new Date(used) : null,
    store: 'REDIS',
  };
}

/** Rewrite a challenge that is still there; one that expired meanwhile stays gone. */
const rewrite = (step: ChainableCommander, challenge: IOtpChallenge) =>
  step.set(recordKey(String(challenge._id)), serialize(challenge), 'PX', msUntil(challenge.expires_at), 'XX');

export function redisOtpStore(redis: Redis): OtpStore {
  const countInMinute = (step: ChainableCommander, fields: readonly string[]) => {
    const key = minuteKey(Date.now());
    for (const field of fields) step.hincrby(key, field, 1);
    step.pexpire(key, HOUR_MS + MINUTE_MS);
  };

  const findById = async (id: string): Promise<IOtpChallenge | null> => {
    const [raw, used] = await redis.mget(recordKey(id), usedKey(id));
    return raw ? parse(raw, used) : null;
  };

  return {
    async claimSend(purpose, target) {
      const wait = waitKey(purpose, target);
      // NX is the test: of two taps together, one takes the slot and one is told to wait.
      if (!(await redis.set(wait, '1', 'EX', OTP_RESEND_COOLDOWN_SEC, 'NX'))) {
        return { wait_ms: Math.max(await redis.pttl(wait), 1) };
      }
      const key = sendsKey(purpose, target);
      const [sends] = await run(redis.multi().incr(key).pexpire(key, OTP_RESEND_RESET_MS));
      await redis.expire(wait, resendWaitSeconds(Number(sends)));
      return { sends: Number(sends) };
    },

    async releaseSend(purpose, target) {
      const key = sendsKey(purpose, target);
      await run(
        redis
          .multi()
          .decr(key)
          .pexpire(key, OTP_RESEND_RESET_MS)
          .set(waitKey(purpose, target), '1', 'EX', OTP_RESEND_COOLDOWN_SEC)
      );
    },

    async save(challenge) {
      const id = String(challenge._id);
      const ttl = msUntil(challenge.expires_at);
      const step = redis
        .multi()
        .set(recordKey(id), serialize(challenge), 'PX', ttl)
        .set(liveKey(challenge.purpose, challenge), id, 'PX', ttl)
        .del(attemptsKey(id), usedKey(id));
      if (challenge.mediums.length > 0) {
        countInMinute(step, ['sent', ...challenge.mediums.map((medium) => `${CHANNEL_FIELD}${medium}`)]);
      }
      const owner = challenge.context.email;
      if (typeof owner === 'string' && challenge.phone_number) {
        const key = numbersKey(challenge.purpose, owner);
        step.zadd(key, Date.now(), challenge.phone_number).pexpire(key, HOUR_MS);
      }
      await run(step);
    },

    findById,

    async findLive(purpose, target) {
      const id = await redis.get(liveKey(purpose, target));
      const challenge = id ? await findById(id) : null;
      return challenge?.consumed_at ? null : challenge;
    },

    async takeAttempt(challenge) {
      const key = attemptsKey(String(challenge._id));
      const [attempts] = await run(redis.multi().incr(key).pexpire(key, OTP_PROOF_TTL_MS));
      return Number(attempts);
    },

    async giveBackAttempt(challenge) {
      const key = attemptsKey(String(challenge._id));
      await run(redis.multi().decr(key).pexpire(key, OTP_PROOF_TTL_MS));
    },

    async accept(challenge, proof) {
      Object.assign(challenge, proof);
      const step = rewrite(redis.multi(), challenge)
        .pexpire(liveKey(challenge.purpose, challenge), msUntil(challenge.expires_at))
        .del(waitKey(challenge.purpose, challenge), sendsKey(challenge.purpose, challenge));
      countInMinute(step, ['verified']);
      await run(step);
    },

    async setGrant(challenge, grant_hash) {
      challenge.grant_hash = grant_hash;
      await run(rewrite(redis.multi(), challenge));
    },

    async consume(challenge, at) {
      const key = usedKey(String(challenge._id));
      return (await redis.set(key, at.toISOString(), 'PX', msUntil(challenge.expires_at), 'NX')) === 'OK';
    },

    numbersAsked: (purpose, owner) =>
      redis.zrangebyscore(numbersKey(purpose, owner), Date.now() - HOUR_MS, '+inf'),

    async recentCounts(now) {
      const step = redis.multi();
      for (let at = now.getTime() - HOUR_MS; at <= now.getTime(); at += MINUTE_MS) step.hgetall(minuteKey(at));
      const minutes = (await run(step)) as Record<string, string>[];
      const totals = { sent: 0, verified: 0, channels: new Map<string, number>() };
      for (const [field, value] of minutes.flatMap((minute) => Object.entries(minute))) {
        if (field === 'sent' || field === 'verified') totals[field] += Number(value);
        else {
          const channel = field.slice(CHANNEL_FIELD.length);
          totals.channels.set(channel, (totals.channels.get(channel) ?? 0) + Number(value));
        }
      }
      return totals;
    },

    async forget(addresses, phone) {
      let dropped = 0;
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', 'otp:[lwn]:*', 'COUNT', 500);
        cursor = next;
        for (const key of keys) {
          // otp:<kind>:<purpose>:<mailbox, number or scope>; a console scope starts with the mailbox.
          const [, kind, , ...rest] = key.split(':');
          const [who] = rest.join(':').split('|');
          if (who !== phone && !addresses.test(who)) continue;
          const id = kind === 'l' ? await redis.get(key) : null;
          if (id) dropped += await redis.del(recordKey(id));
          await redis.del(key, ...(id ? [attemptsKey(id), usedKey(id)] : []));
        }
      } while (cursor !== '0');
      return dropped;
    },
  };
}
