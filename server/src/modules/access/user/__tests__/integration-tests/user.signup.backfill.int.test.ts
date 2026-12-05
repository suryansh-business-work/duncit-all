import { Types } from 'mongoose';
import { UserModel } from '../../user.model';
import { AppSessionModel } from '@modules/platform/analytics/appSession.model';
import { LoginActivityModel } from '@modules/access/auth/login-activity/loginActivity.model';
import { backfillSignupPlatforms, keepEarliest, loginSignupPlatform } from '../../user.signup.backfill';

/**
 * Filling in the sign-up platform of older accounts from their earliest app
 * session or sign-in, against a real database. Nothing is guessed: an account
 * with no such record stays UNKNOWN, and one that already has a platform is
 * never overwritten.
 */

const at = (iso: string) => new Date(iso);
const ids = { a: new Types.ObjectId(), b: new Types.ObjectId(), c: new Types.ObjectId(), d: new Types.ObjectId(), e: new Types.ObjectId() };

beforeAll(async () => {
  await Promise.all([UserModel.init(), AppSessionModel.init(), LoginActivityModel.init()]);
}, 60_000);

beforeEach(async () => {
  const member = (id: Types.ObjectId, n: number, signup?: { platform: string; source: string }) => ({
    _id: id,
    auth: { email: `m${n}@example.com` },
    profile: { first_name: `M${n}` },
    metadata: { created_at: at('2026-01-01T00:00:00Z') },
    ...(signup ? { signup } : {}),
  });
  await UserModel.collection.insertMany([
    member(ids.a, 1),
    member(ids.b, 2),
    member(ids.c, 3),
    member(ids.d, 4, { platform: 'IOS', source: 'RECORDED' }),
    member(ids.e, 5),
  ]);
  const session = (n: number, user: Types.ObjectId, platform: string, started: string) => ({
    session_id: `s${n}`,
    device_id: `d${n}`,
    user_id: user,
    platform,
    started_at: at(started),
    ended_at: at(started),
  });
  await AppSessionModel.collection.insertMany([
    // a: first on iOS, later on the web.
    session(1, ids.a, 'ios', '2026-02-01T10:00:00Z'),
    session(2, ids.a, 'mweb', '2026-03-01T10:00:00Z'),
    // b: an app session later than a member-web sign-in.
    session(3, ids.b, 'android', '2026-05-01T10:00:00Z'),
    // d already has a recorded platform.
    session(4, ids.d, 'android', '2026-01-02T10:00:00Z'),
    // A CRM session is not a member platform.
    session(5, ids.e, 'crm_android', '2026-01-02T10:00:00Z'),
  ]);
  await LoginActivityModel.collection.insertMany([
    { user_id: ids.b, signed_in_at: at('2026-04-01T10:00:00Z'), surface: 'MWEB', os: 'Windows' },
    { user_id: ids.c, signed_in_at: at('2026-04-01T10:00:00Z'), surface: 'NATIVE', os: 'Android' },
    // A console sign-in says nothing about where a member signed up.
    { user_id: ids.e, signed_in_at: at('2026-01-03T10:00:00Z'), surface: 'ADMIN_PORTAL', os: 'Windows' },
  ]);
});

const platformOf = async (id: Types.ObjectId) => (await UserModel.collection.findOne({ _id: id }))?.signup ?? null;

describe('backfillSignupPlatforms', () => {
  it('reports what it would infer on a dry run and writes nothing', async () => {
    const result = await backfillSignupPlatforms({ dryRun: true });
    expect(result).toEqual({ inferred: 4, by_platform: { ANDROID: 2, IOS: 1, MWEB: 1, OTHER: 0 }, written: 0 });
    expect(await platformOf(ids.a)).toBeNull();
  });

  it('writes the earliest record’s platform as INFERRED, leaving recorded and unknown accounts alone', async () => {
    const result = await backfillSignupPlatforms({ dryRun: false });
    expect(result.written).toBe(3);
    expect(await platformOf(ids.a)).toEqual({ platform: 'IOS', source: 'INFERRED' });
    expect(await platformOf(ids.b)).toEqual({ platform: 'MWEB', source: 'INFERRED' });
    expect(await platformOf(ids.c)).toEqual({ platform: 'ANDROID', source: 'INFERRED' });
    expect(await platformOf(ids.d)).toEqual({ platform: 'IOS', source: 'RECORDED' });
    expect(await platformOf(ids.e)).toBeNull();
  });

  it('writes nothing on a second run', async () => {
    await backfillSignupPlatforms({ dryRun: false });
    expect((await backfillSignupPlatforms({ dryRun: false })).written).toBe(0);
  });
});

describe('helpers', () => {
  it('names the member platform of a sign-in, never a console', () => {
    expect(loginSignupPlatform('MWEB', null)).toBe('MWEB');
    expect(loginSignupPlatform('native', 'iOS')).toBe('IOS');
    expect(loginSignupPlatform('NATIVE', 'Android')).toBe('ANDROID');
    expect(loginSignupPlatform('NATIVE', 'Linux')).toBeNull();
    expect(loginSignupPlatform('PORTAL', 'Windows')).toBeNull();
    expect(loginSignupPlatform(null, null)).toBeNull();
  });

  it('keeps the earlier record and ignores incomplete ones', () => {
    const seen = new Map();
    keepEarliest(seen, 'u', 'ANDROID', at('2026-03-01T00:00:00Z'));
    keepEarliest(seen, 'u', 'IOS', at('2026-02-01T00:00:00Z'));
    keepEarliest(seen, 'u', 'MWEB', at('2026-04-01T00:00:00Z'));
    keepEarliest(seen, 'u', null, at('2026-01-01T00:00:00Z'));
    keepEarliest(seen, null, 'IOS', at('2026-01-01T00:00:00Z'));
    keepEarliest(seen, 'u', 'IOS', 'not a date');
    expect(seen.get('u')).toEqual({ at: at('2026-02-01T00:00:00Z'), platform: 'IOS' });
    expect(seen.size).toBe(1);
  });
});
