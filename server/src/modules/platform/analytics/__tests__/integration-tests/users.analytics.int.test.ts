/**
 * Analytics › Users (also Admin › Users Dashboard) against a real database:
 * every way members sign in, the platforms they use, and when each was last
 * seen, read from the Last Activity Admin › Users lists and from the app's
 * older daily pings, whichever is later.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ActiveUserPingModel } from '../../activeUser.model';
import { userAnalytics } from '../../entity/users.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const ymd = (date: Date) => date.toISOString().slice(0, 10);

interface Seed {
  name: string;
  provider: string | null;
  platforms?: string[];
  lastActivity?: Date;
  pingedDaysAgo?: number;
  deleted?: boolean;
}

async function member({ name, provider, platforms, lastActivity, pingedDaysAgo, deleted }: Seed) {
  const _id = new Types.ObjectId();
  const activity = { ...(lastActivity && { last_at: lastActivity }), ...(platforms && { platforms }) };
  await UserModel.collection.insertOne({
    _id,
    auth: { email: `${name}@example.com`, last_login_provider: provider },
    profile: { first_name: name },
    metadata: { status: 'ACTIVE', deleted_at: deleted ? NOW : null, created_at: ago(200) },
    ...((lastActivity || platforms) && { activity }),
  });
  if (pingedDaysAgo !== undefined) {
    await ActiveUserPingModel.create({ device_id: `d-${name}`, user_id: _id, date_ymd: ymd(ago(pingedDaysAgo)), hits: 1 });
  }
}

const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);

describe('userAnalytics', () => {
  beforeEach(async () => {
    await member({ name: 'Asha', provider: 'GOOGLE', platforms: ['ANDROID', 'WEB'], lastActivity: NOW });
    // Seen by a ping after the activity on file.
    await member({ name: 'Bina', provider: 'APPLE', platforms: ['IOS'], lastActivity: ago(40), pingedDaysAgo: 3 });
    await member({ name: 'Chetan', provider: 'TRUECALLER', pingedDaysAgo: 20 });
    await member({ name: 'Dev', provider: 'OTP', platforms: [] });
    await member({ name: 'Esha', provider: 'EMAIL', lastActivity: ago(100) });
    // Active again after the last ping.
    await member({ name: 'Harsh', provider: null, platforms: ['WEB'], lastActivity: ago(1), pingedDaysAgo: 10 });
    // A deleted account is nobody's reading.
    await member({ name: 'Gone', provider: 'GOOGLE', platforms: ['IOS'], lastActivity: NOW, deleted: true });
  });

  it('counts every sign-in method the account model has', async () => {
    const page = await userAnalytics(window);

    expect(slices(page, 'sign_in_method')).toEqual({ GOOGLE: 1, APPLE: 1, TRUECALLER: 1, EMAIL: 1, OTP: 1, none: 1 });
    const stored: string[] = UserModel.schema.path('auth.last_login_provider').options.enum.filter(Boolean);
    expect(Object.keys(slices(page, 'sign_in_method'))).toEqual(expect.arrayContaining(stored));
  });

  it('counts a member on every platform used, and the ones with none recorded', async () => {
    const page = await userAnalytics(window);

    expect(slices(page, 'user_platforms')).toEqual({ ANDROID: 1, IOS: 1, WEB: 2, none: 3 });
    expect(page.breakdowns.find((b) => b.key === 'user_platforms')?.scope).toBe('ALL_TIME');
  });

  it('bands members by the later of their last activity and their last ping', async () => {
    const page = await userAnalytics(window);

    expect(slices(page, 'last_seen')).toEqual({
      seen_today: 1,
      seen_1_7: 2,
      seen_8_30: 1,
      seen_31_90: 0,
      seen_over_90: 2,
    });
  });

  it('says how long ago each active member was last seen', async () => {
    const page = await userAnalytics(window);

    const days = Object.fromEntries((page.leaderboard?.rows ?? []).map((row) => [row.name, row.values[1]]));
    expect(days).toEqual({ Bina: 3, Chetan: 20, Harsh: 1 });
  });

  it('reads zero everywhere on an empty platform', async () => {
    await Promise.all([UserModel.collection.deleteMany({}), ActiveUserPingModel.deleteMany({})]);
    const page = await userAnalytics(window);

    expect(slices(page, 'user_platforms')).toEqual({ ANDROID: 0, IOS: 0, WEB: 0, none: 0 });
    expect(Object.values(slices(page, 'last_seen')).every((value) => value === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
