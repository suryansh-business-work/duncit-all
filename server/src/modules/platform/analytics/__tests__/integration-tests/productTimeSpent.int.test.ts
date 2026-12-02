import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { AppSessionModel } from '../../appSession.model';
import { productScope } from '../../product/product.filter';
import { timeSpent, timeSpentUsersTable, userAppTime } from '../../product/product.timeSpent';
import { productAnalyticsResolvers } from '../../product/product.resolver';

/**
 * Time spent in the Duncit app against a real database: foreground time with
 * the span as the fallback for older sessions, the Duncit app's platforms only,
 * signed-in members only, and who may read one member's time.
 */

const MIN = 60_000;
// Noon UTC is the same calendar day in the admin zone (Asia/Kolkata by default) — no day-boundary flakes.
const at = (day: string) => new Date(`${day}T12:00:00.000Z`);
const NOW = new Date('2026-12-02T12:30:00.000Z');
const NOVEMBER = productScope({ from: '2026-11-01', to: '2026-11-30' }, NOW);

let seq = 0;
async function session(user: Types.ObjectId | null, day: string, platform: string, time: { foreground?: number; span?: number }) {
  seq += 1;
  const started = at(day);
  await AppSessionModel.create({
    session_id: `s-${seq}`,
    device_id: `d-${seq}`,
    user_id: user,
    platform,
    started_at: started,
    ended_at: new Date(started.getTime() + (time.span ?? time.foreground ?? 0)),
    duration_ms: time.span ?? time.foreground ?? 0,
    ...(time.foreground === undefined ? {} : { foreground_ms: time.foreground }),
  });
}

const member = (first_name: string, city: string, last_name = 'Member') =>
  UserModel.create({ auth: { email: `${first_name.toLowerCase()}@example.com` }, profile: { first_name, last_name, city } });

beforeAll(async () => {
  await Promise.all([UserModel.init(), AppSessionModel.init()]);
}, 60_000);

describe('userAppTime', () => {
  it('adds foreground time, falls back to the span on older sessions, and leaves out the CRM app and other people', async () => {
    const asha = await member('Asha', 'Pune');
    const other = await member('Other', 'Pune');
    await session(asha._id, '2026-12-02', 'android', { foreground: 10 * MIN, span: 25 * MIN });
    await session(asha._id, '2026-12-02', 'ios', { span: 5 * MIN }); // rolled up before foreground was counted
    await session(asha._id, '2026-11-20', 'mweb', { foreground: 30 * MIN });
    await session(asha._id, '2026-12-02', 'crm_android', { foreground: 60 * MIN });
    await session(other._id, '2026-12-02', 'android', { foreground: 45 * MIN });

    const time = await userAppTime(String(asha._id), NOW);
    expect(time).toMatchObject({
      user_id: String(asha._id),
      today_ms: 15 * MIN,
      last_7_days_ms: 15 * MIN,
      last_30_days_ms: 45 * MIN,
      this_month_ms: 15 * MIN,
      lifetime_ms: 45 * MIN,
      lifetime_sessions: 3,
      active_days_30: 2,
      first_day: '2026-11-20',
    });
    expect(time.platforms).toEqual([
      { key: 'mweb', time_ms: 30 * MIN },
      { key: 'android', time_ms: 10 * MIN },
      { key: 'ios', time_ms: 5 * MIN },
    ]);
    expect(time.daily.at(-1)).toEqual({ date: '2026-12-02', time_ms: 15 * MIN, sessions: 2 });
  });

  it('refuses an id that is not a member id', async () => {
    await expect(userAppTime('not-an-id', NOW)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('userAppTime resolver access', () => {
  const read = (userId: string, roles: string[], extra: { assigned_city?: string } = {}) =>
    productAnalyticsResolvers.Query.userAppTime(
      null,
      { user_id: userId },
      makeContext({ id: new Types.ObjectId().toHexString(), roles: ['USER', ...roles], ...extra })
    );

  it('lets a Super Admin, an Analytics Manager and the member’s own City Admin read it', async () => {
    const pune = await member('Pooja', 'Pune');
    await expect(read(String(pune._id), ['SUPER_ADMIN'])).resolves.toMatchObject({ user_id: String(pune._id), lifetime_sessions: 0 });
    await expect(read(String(pune._id), ['ANALYTICS_MANAGER'])).resolves.toMatchObject({ user_id: String(pune._id) });
    await expect(read(String(pune._id), ['CITY_ADMIN'], { assigned_city: 'Pune' })).resolves.toMatchObject({ user_id: String(pune._id) });
  });

  it('refuses a City Admin of another city, a member, and a bad id', async () => {
    const delhi = await member('Dev', 'Delhi');
    await expect(read(String(delhi._id), ['CITY_ADMIN'], { assigned_city: 'Pune' })).rejects.toThrow('Out of city scope');
    await expect(read(String(delhi._id), [])).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(read(String(delhi._id), ['SUPPORT_USER'])).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(read('nope', ['SUPER_ADMIN'])).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('answers an empty card for a member id nobody holds', async () => {
    const ghost = new Types.ObjectId().toHexString();
    await expect(read(ghost, ['CITY_ADMIN'], { assigned_city: 'Pune' })).resolves.toMatchObject({ user_id: ghost, lifetime_ms: 0 });
  });
});

describe('timeSpent and its members table', () => {
  let asha: Types.ObjectId;
  let bee: Types.ObjectId;

  beforeEach(async () => {
    asha = (await member('Asha', 'Pune'))._id;
    bee = (await member('Bee', 'Delhi', 'Kaur'))._id;
    await session(asha, '2026-11-10', 'android', { foreground: 10 * MIN });
    await session(asha, '2026-11-10', 'android', { foreground: 20 * MIN });
    await session(asha, '2026-11-11', 'ios', { foreground: 90 * MIN });
    await session(bee, '2026-11-10', 'mweb', { foreground: 3 * MIN });
    // Left out: a visitor, the CRM app, and a session outside the period.
    await session(null, '2026-11-10', 'android', { foreground: 50 * MIN });
    await session(bee, '2026-11-12', 'crm_ios', { foreground: 50 * MIN });
    await session(bee, '2026-10-15', 'mweb', { foreground: 50 * MIN });
  });

  it('averages every member’s time over members, member-days and member-months', async () => {
    const overview = await timeSpent(NOVEMBER);
    expect(overview).toMatchObject({
      granularity: 'DAY',
      total_time_ms: 123 * MIN,
      sessions: 4,
      active_users: 2,
      active_user_days: 3,
      avg_per_user_ms: Math.round((123 * MIN) / 2),
      avg_daily_per_user_ms: 41 * MIN,
      avg_monthly_per_user_ms: Math.round((123 * MIN) / 2),
      avg_session_ms: Math.round((123 * MIN) / 4),
      avg_days_active: 1.5,
    });
    const bands = new Map(overview.daily_bands.map((band) => [band.key, band.count]));
    expect(bands.get('from_1m_to_5m')).toBe(1);
    expect(bands.get('from_30m_to_60m')).toBe(1);
    expect(bands.get('over_60m')).toBe(1);
    expect(bands.get('under_1m')).toBe(0);
    expect(overview.platforms).toEqual([
      { key: 'ios', time_ms: 90 * MIN },
      { key: 'android', time_ms: 30 * MIN },
      { key: 'mweb', time_ms: 3 * MIN },
    ]);
    expect(overview.total_series[overview.buckets.indexOf('2026-11-10')]).toBe(33 * MIN);
    expect(overview.avg_daily_series[overview.buckets.indexOf('2026-11-10')]).toBe(Math.round((33 * MIN) / 2));
  });

  it('narrows to one app version', async () => {
    const other = await timeSpent(productScope({ from: '2026-11-01', to: '2026-11-30', app_version: '9.9.9' }, NOW));
    expect(other).toMatchObject({ total_time_ms: 0, sessions: 0 });
  });

  it('names a member whose account is gone as nobody, and still counts their time', async () => {
    await session(new Types.ObjectId(), '2026-11-15', 'android', { foreground: 200 * MIN });
    const page = await timeSpentUsersTable(NOVEMBER, null);
    expect(page.rows[0]).toMatchObject({ user_name: null, total_time_ms: 200 * MIN });
  });

  it('narrows to one platform, and reads nothing for a CRM platform', async () => {
    const ios = await timeSpent(productScope({ from: '2026-11-01', to: '2026-11-30', platform: 'ios' }, NOW));
    expect(ios).toMatchObject({ total_time_ms: 90 * MIN, active_users: 1 });
    const crm = await timeSpent(productScope({ from: '2026-11-01', to: '2026-11-30', platform: 'crm_ios' }, NOW));
    expect(crm).toMatchObject({ total_time_ms: 0, active_users: 0, avg_daily_per_user_ms: null });
  });

  it('ranks members by time with their days, sessions and averages', async () => {
    const page = await timeSpentUsersTable(NOVEMBER, { page: 1, page_size: 10 });
    expect(page.total).toBe(2);
    expect(page.rows[0]).toMatchObject({
      user_id: String(asha),
      user_name: 'Asha Member',
      total_time_ms: 120 * MIN,
      active_days: 2,
      sessions: 3,
      avg_daily_ms: 60 * MIN,
      avg_session_ms: 40 * MIN,
      last_seen_at: new Date(at('2026-11-11').getTime() + 90 * MIN).toISOString(),
    });
    expect(page.rows[1]).toMatchObject({ user_id: String(bee), total_time_ms: 3 * MIN, active_days: 1 });
  });

  it('sorts and filters on the computed columns, and finds a member by name or email', async () => {
    const fewest = await timeSpentUsersTable(NOVEMBER, { sort_by: 'total_time_ms', sort_dir: 'asc' });
    expect(fewest.rows.map((row) => row.user_id)).toEqual([String(bee), String(asha)]);
    const busy = await timeSpentUsersTable(NOVEMBER, { filters: [{ field: 'active_days', op: 'gte', value: '2' }] });
    expect(busy.rows.map((row) => row.user_id)).toEqual([String(asha)]);
    const byName = await timeSpentUsersTable(NOVEMBER, { search: 'kaur' });
    expect(byName.rows.map((row) => row.user_id)).toEqual([String(bee)]);
    const byEmail = await timeSpentUsersTable(NOVEMBER, { search: 'asha@example' });
    expect(byEmail.rows.map((row) => row.user_id)).toEqual([String(asha)]);
    const nobody = await timeSpentUsersTable(NOVEMBER, { search: 'zz-nobody' });
    expect(nobody).toMatchObject({ rows: [], total: 0 });
  });

  it('is read through the Analytics staff gate', async () => {
    const staff = makeContext({ id: new Types.ObjectId().toHexString(), roles: ['ANALYTICS_MANAGER'] });
    const cityAdmin = makeContext({ id: new Types.ObjectId().toHexString(), roles: ['CITY_ADMIN'], assigned_city: 'Pune' });
    const { productTimeSpent, productTimeSpentUsersTable } = productAnalyticsResolvers.Query;
    const filter = { from: '2026-11-01', to: '2026-11-30' };
    await expect(productTimeSpent(null, { filter }, staff)).resolves.toMatchObject({ active_users: 2 });
    await expect(productTimeSpentUsersTable(null, { filter, query: null }, staff)).resolves.toMatchObject({ total: 2 });
    expect(() => productTimeSpent(null, { filter }, cityAdmin)).toThrow('Access Denied');
    expect(() => productTimeSpentUsersTable(null, { filter }, cityAdmin)).toThrow('Access Denied');
  });
});
