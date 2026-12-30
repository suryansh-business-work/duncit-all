/**
 * One-time codes kept in Redis, with a real database behind it: that a code really
 * lives in Redis and nowhere else, how long it and its proof last, the growing wait
 * between codes, what two requests at once can and cannot do — and that codes keep
 * going out when Redis is down, full, or comes back half way.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@config/queue', () => ({ otpRedis: jest.fn() }));
jest.mock('@modules/platform/otp/otp.delivery', () => ({ deliverOtp: jest.fn() }));
jest.mock('@modules/platform/e2eRun/e2eRun.codes', () => ({ E2E_HELD_REASON: 'held', holdRunAccountCode: jest.fn() }));
jest.mock('@modules/access/commPreference/commPreference.service', () => ({
  commPreferenceService: { allowedPhoneMediums: async (_number: string, mediums: string[]) => mediums },
}));
jest.mock('@modules/platform/msg91/msg91.gateway', () => ({ msg91VerifyOtp: jest.fn(), runtimeMsg91Credentials: jest.fn() }));

import { otpRedis } from '@config/queue';
import { logs } from '@observability/log';
import { msg91VerifyOtp, runtimeMsg91Credentials } from '@modules/platform/msg91/msg91.gateway';
import { testRedis } from '@test/fake-redis';
import { deliverOtp } from '../../otp.delivery';
import { OtpChallengeModel, type OtpPurpose } from '../../otp.model';
import { OTP_MAX_ATTEMPTS, OTP_PROOF_TTL_MS, OTP_RESEND_LADDER_SEC, OTP_TTL_MS, resendWaitSeconds } from '../../otp.constants';
import { otpService } from '../../otp.service';
import { otpStore } from '../../otp.store';

const redis = testRedis();
const connection = otpRedis as jest.Mock;
const deliver = deliverOtp as jest.Mock;
const PHONE = { phone_extension: '+91', phone_number: '9876543210' };
const MAIL = { email: 'asha@example.com' };

const lastCode = () => deliver.mock.calls.at(-1)?.[0].code as string;
const ask = (purpose: OtpPurpose = 'LOGIN', over: Record<string, unknown> = {}) =>
  otpService.request({ purpose, mediums: ['EMAIL'], ...MAIL, ...over });
/** The wait between two codes, over. */
const waitOut = async () => {
  const keys = await redis.keys('otp:w:*');
  if (keys.length > 0) await redis.del(...keys);
};
/** Time as this process reads it, moved on. */
const at = (ms: number) => jest.spyOn(Date, 'now').mockReturnValue(Date.now() + ms);

beforeEach(async () => {
  jest.clearAllMocks();
  await redis.flushdb();
  connection.mockReturnValue(redis);
  deliver.mockImplementation(async ({ medium }: { medium: string }) => ({ medium, status: 'SENT', reason: '' }));
});
afterEach(() => {
  jest.restoreAllMocks();
});
afterAll(async () => {
  if (process.env.TEST_REDIS_URL) await (redis as unknown as { quit: () => Promise<void> }).quit();
});

describe('where a code lives', () => {
  it('is kept in Redis for five minutes, hashed, and never written to the database', async () => {
    const out = await ask();
    const raw = await redis.get(`otp:c:${out.challenge_id}`);
    expect(raw).toContain('code_hash');
    expect(raw).not.toContain(lastCode());
    const ttl = await redis.pttl(`otp:c:${out.challenge_id}`);
    expect(ttl).toBeGreaterThan(OTP_TTL_MS - 5_000);
    expect(ttl).toBeLessThanOrEqual(OTP_TTL_MS);
    expect(await OtpChallengeModel.countDocuments()).toBe(0);
  });

  it('leaves nothing behind without an expiry, whatever was done with the code', async () => {
    const out = await ask('VENUE_KIT_PHONE', { mediums: ['SMS'], ...PHONE, email: undefined, context: { email: 'v@x.com' } });
    await expect(otpService.verify(out.challenge_id, 'nope')).rejects.toThrow('Incorrect code');
    const proof = await otpService.verify(out.challenge_id, lastCode());
    await otpService.grant(proof);
    await otpService.consume(out.challenge_id, { purpose: 'VENUE_KIT_PHONE' });
    await ask('LOGIN');
    const keys = await redis.keys('otp:*');
    expect(keys.length).toBeGreaterThan(5);
    for (const key of keys) expect(await redis.pttl(key)).toBeGreaterThan(0);
  });

  it('carries a code through verify, grant, redeem and one spend', async () => {
    const out = await ask('PASSWORD_RESET', { context: { user_id: 'u1' } });
    const proof = await otpService.verifyLatest('PASSWORD_RESET', MAIL, ` ${lastCode()} `);
    const token = await otpService.grant(proof);
    const redeemed = await otpService.redeemGrant(token, 'PASSWORD_RESET');
    expect(redeemed.context).toEqual({ user_id: 'u1' });
    expect(redeemed.verified_at).toBeInstanceOf(Date);
    await expect(otpService.redeemGrant(`${out.challenge_id}.forged`, 'PASSWORD_RESET')).rejects.toThrow('start again');
    const spends = await Promise.allSettled([1, 2, 3].map(() => otpService.consume(out.challenge_id, { purpose: 'PASSWORD_RESET' })));
    expect(spends.filter((s) => s.status === 'fulfilled')).toHaveLength(1);
    await expect(otpService.redeemGrant(token, 'PASSWORD_RESET')).rejects.toThrow('start again');
    await expect(otpService.verify(out.challenge_id, lastCode())).rejects.toThrow('already been used');
    await expect(otpService.verifyLatest('PASSWORD_RESET', MAIL, lastCode())).rejects.toThrow('has expired');
  });

  it('records an already proven number the same way', async () => {
    const { token } = await otpService.attest('WHATSAPP_SIGNUP', PHONE, { attested_by: 'TRUECALLER' });
    expect(await otpService.redeemGrant(token, 'WHATSAPP_SIGNUP')).toMatchObject({ ...PHONE, store: 'REDIS' });
  });
});

describe('the clocks', () => {
  it('stops taking the code after five minutes, but leaves ten from the proof to use it', async () => {
    const out = await ask('PASSWORD_RESET');
    const proof = await otpService.verify(out.challenge_id, lastCode());
    expect(proof.expires_at.getTime() - Number(proof.verified_at)).toBe(OTP_PROOF_TTL_MS);
    expect(await redis.pttl(`otp:c:${out.challenge_id}`)).toBeGreaterThan(OTP_TTL_MS);
    const token = await otpService.grant(proof);
    at(OTP_TTL_MS + 1_000);
    await expect(otpService.verify(out.challenge_id, lastCode())).rejects.toThrow('That code has expired');
    await expect(otpService.redeemGrant(token, 'PASSWORD_RESET')).resolves.toBeDefined();
  });

  it('makes each code in a row wait longer, up to five minutes, and says so', async () => {
    expect(OTP_RESEND_LADDER_SEC).toEqual([30, 60, 120, 240, 300]);
    for (const seconds of [30, 60, 120, 240, 300, 300]) {
      expect((await ask()).resend_after_seconds).toBe(seconds);
      const refused = await ask().catch((error) => error);
      expect(refused.message).toMatch(/^Wait \d+s before asking for another code$/);
      expect(refused.extensions.code).toBe('TOO_MANY_REQUESTS');
      expect(refused.extensions.retry_after_seconds).toBeGreaterThan(seconds - 3);
      expect(refused.extensions.retry_after_seconds).toBeLessThanOrEqual(seconds);
      await waitOut();
    }
    expect(resendWaitSeconds(0)).toBe(30);
  });

  it('starts the waits again once a code is accepted, and keeps them apart by purpose and person', async () => {
    await ask();
    await waitOut();
    const second = await ask();
    expect(second.resend_after_seconds).toBe(60);
    expect((await ask('PASSWORD_RESET')).resend_after_seconds).toBe(30);
    expect((await ask('LOGIN', { email: 'other@example.com' })).resend_after_seconds).toBe(30);
    await otpService.verifyLatest('LOGIN', MAIL, deliver.mock.calls[1][0].code);
    expect((await ask()).resend_after_seconds).toBe(30);
  });

  it('does not lengthen the wait for a code that never went out', async () => {
    deliver.mockImplementation(async ({ medium }: { medium: string }) => ({ medium, status: 'FAILED', reason: 'outage' }));
    expect((await ask()).resend_after_seconds).toBe(30);
    await waitOut();
    expect((await ask()).resend_after_seconds).toBe(30);
    await waitOut();
    deliver.mockImplementation(async ({ medium }: { medium: string }) => ({ medium, status: 'SENT', reason: '' }));
    expect((await ask()).resend_after_seconds).toBe(30);
  });

  it('reads a wait that ended as it was being read as one second', async () => {
    await ask();
    jest.spyOn(redis, 'pttl').mockResolvedValueOnce(-2);
    await expect(ask()).rejects.toThrow('Wait 1s');
  });
});

describe('requests that arrive together', () => {
  it('sends one code for a double tap', async () => {
    const taps = await Promise.allSettled([ask(), ask(), ask()]);
    expect(taps.filter((t) => t.status === 'fulfilled')).toHaveLength(1);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('gives guesses sent at once no more than the usual five between them', async () => {
    const out = await ask();
    const wrong = await Promise.allSettled(Array.from({ length: 12 }, () => otpService.verify(out.challenge_id, 'x')));
    const messages = wrong.map((w) => (w as PromiseRejectedResult).reason.message as string);
    expect(messages.filter((m) => m.startsWith('Incorrect code'))).toHaveLength(OTP_MAX_ATTEMPTS);
    expect(messages.filter((m) => m.startsWith('Too many'))).toHaveLength(12 - OTP_MAX_ATTEMPTS);
    await expect(otpService.verify(out.challenge_id, lastCode())).rejects.toThrow('Too many wrong codes');
  });
});

describe('a resend', () => {
  it('replaces the code on the same challenge with fresh guesses, and the old code is dead', async () => {
    const first = await ask();
    const old = lastCode();
    await expect(otpService.verify(first.challenge_id, 'x')).rejects.toThrow('4 attempts left');
    await waitOut();
    const second = await ask();
    expect(second.challenge_id).toBe(first.challenge_id);
    if (old !== lastCode()) await expect(otpService.verify(first.challenge_id, old)).rejects.toThrow('4 attempts left');
    await expect(otpService.verify(first.challenge_id, lastCode())).resolves.toBeDefined();
  });
});

describe('an SMS code, which MSG91 made', () => {
  it('is checked with MSG91, and an MSG91 outage costs no guess', async () => {
    deliver.mockImplementation(async ({ medium }: { medium: string }) => ({ medium, status: 'SENT', reason: '', request_id: 'req-1' }));
    (runtimeMsg91Credentials as jest.Mock).mockResolvedValue({ authkey: 'k' });
    const out = await ask('PHONE_VERIFY', { mediums: ['SMS'], ...PHONE, email: undefined });
    for (let i = 0; i < OTP_MAX_ATTEMPTS + 1; i += 1) {
      (msg91VerifyOtp as jest.Mock).mockRejectedValueOnce(new Error('MSG91 down'));
      await expect(otpService.verify(out.challenge_id, '482913')).rejects.toThrow('MSG91 down');
    }
    (msg91VerifyOtp as jest.Mock).mockResolvedValue({ ok: true, message: '' });
    await expect(otpService.verifyLatest('PHONE_VERIFY', PHONE, '482913')).resolves.toBeDefined();
    expect(msg91VerifyOtp).toHaveBeenLastCalledWith({ authkey: 'k' }, 'req-1', '482913');
  });
});

describe('when Redis cannot be used', () => {
  it('keeps the whole flow going in the database while it is disconnected', async () => {
    connection.mockReturnValue(null);
    const out = await ask();
    expect(await OtpChallengeModel.countDocuments()).toBe(1);
    await otpService.verify(out.challenge_id, lastCode());
    await expect(otpService.consume(out.challenge_id, { purpose: 'LOGIN' })).resolves.toBeDefined();
  });

  it('does the same, and logs it, when Redis is connected but refuses (full, or timing out)', async () => {
    const full = { multi: () => { throw new Error('OOM command not allowed'); } };
    connection.mockReturnValue(new Proxy(full, { get: (t, name) => (name === 'multi' ? t.multi : async () => { throw new Error('OOM'); }) }));
    const out = await ask();
    await expect(otpService.verifyLatest('LOGIN', MAIL, lastCode())).resolves.toMatchObject({ store: 'MONGO' });
    expect(out.challenge_id).toBeDefined();
    expect(logs.server.warn).toHaveBeenCalledWith('otp.store', 'redis', expect.anything());
  });

  it('gives a code issued during the outage its own challenge, so the old one in Redis cannot answer for it', async () => {
    const before = await ask();
    await waitOut();
    jest.spyOn(redis, 'multi').mockImplementation(() => { throw new Error('OOM'); });
    const during = await ask();
    jest.restoreAllMocks();
    expect(during.challenge_id).not.toBe(before.challenge_id);
    await expect(otpService.verifyLatest('LOGIN', MAIL, lastCode())).resolves.toMatchObject({ store: 'MONGO' });
  });

  it('takes the newest of the two once Redis is back', async () => {
    connection.mockReturnValue(null);
    await ask();
    connection.mockReturnValue(redis);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await ask();
    await expect(otpService.verifyLatest('LOGIN', MAIL, lastCode())).resolves.toMatchObject({ store: 'REDIS' });
  });

  it('refuses to check a code whose guesses it can no longer count', async () => {
    const out = await ask();
    const held = await otpStore.findById(out.challenge_id);
    connection.mockReturnValue(null);
    await expect(otpService.check(held!, lastCode())).rejects.toMatchObject({ extensions: { code: 'SERVICE_UNAVAILABLE' } });
  });

  it('reports a command Redis refused inside a transaction', async () => {
    const out = await ask();
    const held = await otpStore.findById(out.challenge_id);
    // INCR on a key holding text: Redis answers that one command with an error.
    const broken = { exec: async () => [[new Error('WRONGTYPE'), null]] };
    const chain: unknown = new Proxy(broken, { get: (t, name) => (name === 'exec' ? t.exec : () => chain) });
    jest.spyOn(redis, 'multi').mockReturnValue(chain as never);
    await expect(otpStore.takeAttempt(held!)).rejects.toThrow('could not check the code');
  });

  it('still takes a code issued by the release before this one', async () => {
    const crypto = await import('node:crypto');
    const doc = await OtpChallengeModel.create({
      purpose: 'LOGIN', mediums: ['EMAIL'], ...MAIL, code_hash: crypto.createHash('sha256').update('424242').digest('hex'),
      expires_at: new Date(Date.now() + 8 * 60_000), last_sent_at: new Date(),
    });
    await OtpChallengeModel.collection.updateOne({ _id: doc._id }, { $unset: { scope: '', send_count: '', code_expires_at: '' } });
    const proof = await otpService.verifyLatest('LOGIN', MAIL, '424242');
    await expect(otpService.consume(String(proof._id), { purpose: 'LOGIN' })).resolves.toBeDefined();
  });
});

describe('answers that are not there', () => {
  it('falls back to the database when Redis drops a transaction', async () => {
    const multi = jest.spyOn(redis, 'multi').mockReturnValue(
      new Proxy({}, { get: (_t, name, chain) => (name === 'exec' ? async () => null : () => chain) }) as never
    );
    const out = await ask();
    multi.mockRestore();
    expect(await OtpChallengeModel.countDocuments({ _id: out.challenge_id })).toBe(1);
    await expect(otpService.verify(out.challenge_id, lastCode())).resolves.toMatchObject({ purpose: 'LOGIN' });
  });

  it('leaves no guess on a database code that was swept away while it was being checked', async () => {
    connection.mockReturnValue(null);
    const { challenge_id } = await ask();
    const held = await otpStore.findById(challenge_id);
    await OtpChallengeModel.deleteOne({ _id: challenge_id });
    await expect(otpService.check(held!, lastCode())).rejects.toThrow('Too many wrong codes');
  });

  it('starts the growing wait at one for a code stored before sends were counted', async () => {
    connection.mockReturnValue(null);
    const { challenge_id } = await ask();
    await OtpChallengeModel.updateOne(
      { _id: challenge_id },
      { $unset: { send_count: '' }, $set: { last_sent_at: new Date(Date.now() - 31_000) } }
    );
    expect((await ask()).resend_after_seconds).toBe(60);
  });
});

describe('what other screens read', () => {
  it('counts the last hour across both stores', async () => {
    await ask('LOGIN');
    await otpService.verifyLatest('LOGIN', MAIL, lastCode());
    await ask('ATTENDANCE', { mediums: ['SMS', 'WHATSAPP'], ...PHONE, email: undefined });
    await otpService.attest('LOGIN', PHONE, {});
    connection.mockReturnValue(null);
    await ask('PASSWORD_RESET');
    const mongoOnly = await otpStore.recentCounts(new Date());
    expect(mongoOnly).toMatchObject({ sent: 1, verified: 0 });
    connection.mockReturnValue(redis);
    const all = await otpStore.recentCounts(new Date());
    expect(all).toMatchObject({ sent: 3, verified: 1 });
    expect(Object.fromEntries(all.channels)).toEqual({ EMAIL: 2, SMS: 1, WHATSAPP: 1 });
  });

  it('lists the numbers a mailbox asked to text, once each, across both stores', async () => {
    const text = (phone_number: string) =>
      ask('VENUE_KIT_PHONE', { mediums: ['SMS'], phone_extension: '+91', phone_number, email: undefined, context: { email: 'v@x.com' } });
    await text('9000000001');
    connection.mockReturnValue(null);
    await text('9000000002');
    connection.mockReturnValue(redis);
    expect((await otpStore.numbersAsked('VENUE_KIT_PHONE', 'v@x.com')).sort()).toEqual(['9000000001', '9000000002']);
    expect(await otpStore.numbersAsked('VENUE_KIT_PHONE', 'w@x.com')).toEqual([]);
  });

  it('counts a channel that only the database copy used', async () => {
    connection.mockReturnValue(null);
    await ask('ATTENDANCE', { mediums: ['SMS'], ...PHONE, email: undefined });
    connection.mockReturnValue(redis);
    await ask();
    const all = await otpStore.recentCounts(new Date());
    expect(Object.fromEntries(all.channels)).toEqual({ EMAIL: 1, SMS: 1 });
  });

  it('forgets a run’s codes and waits by address and by number, and nobody else’s', async () => {
    await ask('LOGIN', { email: 'run+1@example.com' });
    await ask('PORTAL_LOGIN', { email: 'run+1@example.com', scope: 'run+1@example.com|hr' });
    await ask('LOGIN', { mediums: ['SMS'], ...PHONE, email: undefined });
    await ask('LOGIN', { email: 'member@example.com' });
    connection.mockReturnValue(null);
    await ask('LOGIN', { email: 'run+2@example.com' });
    connection.mockReturnValue(redis);
    expect(await otpStore.forget(/^run\+\d+@example\.com$/, PHONE.phone_number)).toBe(4);
    expect((await redis.keys('otp:[lwn]:*')).every((key: string) => key.includes('member@example.com'))).toBe(true);
    expect((await ask('LOGIN', { email: 'run+1@example.com' })).resend_after_seconds).toBe(30);
    connection.mockReturnValue(null);
    expect(await otpStore.forget(/^nobody$/, '')).toBe(0);
  });
});
