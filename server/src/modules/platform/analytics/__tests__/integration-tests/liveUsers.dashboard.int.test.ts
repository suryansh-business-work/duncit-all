import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { AppSessionModel } from '../../appSession.model';
import { liveUsersDashboard, resetLiveCache } from '../../liveUsers/liveUsers.dashboard';
import { resetPlaceCache } from '../../liveUsers/liveUsers.place';
import { liveUsersResolvers } from '../../liveUsers/liveUsers.resolver';
import { liveDownloads } from '../../liveUsers/liveUsers.downloads';

/**
 * The Real-Time Users dashboard against a real database, on a fixed clock:
 * 2026-12-05 08:00 UTC is 13:30 in Asia/Kolkata (the default admin zone), so
 * "today" began at 2026-12-04 18:30 UTC and is compared with yesterday up to
 * 13:30. Store downloads are App Downloads' business and are stubbed here
 * (liveUsers.downloads.unit.test.ts covers the hand-over).
 */

jest.mock('../../liveUsers/liveUsers.downloads', () => ({
  liveDownloads: jest.fn(() => Promise.resolve({ range: { from: 'stub' }, today: { zone: 'stub' } })),
}));

const NOW = new Date('2026-12-05T08:00:00.000Z');
const minutes = (n: number) => new Date(NOW.getTime() - n * 60_000);
const hours = (n: number) => minutes(n * 60);
const days = (n: number) => hours(n * 24);

const place = {
  pune: new Types.ObjectId(),
  mumbai: new Types.ObjectId(),
  delhi: new Types.ObjectId(),
  dubai: new Types.ObjectId(),
};
const ids = { u1: new Types.ObjectId(), u3: new Types.ObjectId(), u4: new Types.ObjectId() };

async function seedLocations() {
  const loc = (id: Types.ObjectId, city: string, state: string, country: string, code: string) => ({
    _id: id,
    location_id: city.toLowerCase(),
    location_name: city,
    city,
    state,
    country,
    country_code: code,
    state_code: state.slice(0, 2).toUpperCase(),
    lat: 18.5,
    lng: 73.8,
    is_active: true,
  });
  await LocationModel.collection.insertMany([
    loc(place.pune, 'Pune', 'Maharashtra', 'India', 'in'),
    loc(place.mumbai, 'Mumbai', 'Maharashtra', 'India', 'IN'),
    loc(place.delhi, 'Delhi', 'Delhi', 'India', 'IN'),
    loc(place.dubai, 'Dubai', 'Dubai', 'United Arab Emirates', 'AE'),
  ]);
}

type Seed = { id?: Types.ObjectId; city?: string; loc?: Types.ObjectId; platform?: string; at: Date; deleted?: boolean };
const user = ({ id, city, loc, platform, at, deleted }: Seed, n: number) => ({
  _id: id ?? new Types.ObjectId(),
  auth: { email: `member-${n}@example.com` },
  profile: { first_name: `Member ${n}`, ...(city ? { city } : {}), selected_location_id: loc ?? null },
  metadata: { created_at: at, deleted_at: deleted ? hours(1) : null },
  ...(platform ? { signup: { platform, source: 'RECORDED' } } : {}),
});

async function seedUsers() {
  const seeds: Seed[] = [
    { id: ids.u1, city: 'Pune', loc: place.pune, platform: 'ANDROID', at: hours(1) },
    { city: 'Pune', loc: place.pune, platform: 'IOS', at: hours(2) },
    { id: ids.u3, city: 'Mumbai', loc: place.mumbai, platform: 'MWEB', at: days(3) },
    { id: ids.u4, city: 'Delhi', loc: place.delhi, platform: 'ANDROID', at: days(40) },
    // Yesterday 10:00 IST: inside "yesterday up to 13:30", so TODAY's period before.
    { city: 'Dubai', loc: place.dubai, platform: 'IOS', at: new Date('2026-12-04T04:30:00.000Z') },
    // No city, created before the platform was recorded.
    { at: days(10) },
    // Soft-deleted: never counted.
    { city: 'Pune', loc: place.pune, platform: 'ANDROID', at: minutes(30), deleted: true },
    // Made by staff.
    { city: 'Pune', loc: place.pune, platform: 'OTHER', at: days(100) },
  ];
  await UserModel.collection.insertMany(seeds.map(user));
}

async function seedSessions() {
  const session = (n: number, device: string, userId: Types.ObjectId | null, platform: string, endedMinutesAgo: number) => ({
    session_id: `s-${n}`,
    device_id: device,
    user_id: userId,
    platform,
    started_at: minutes(endedMinutesAgo + 20),
    ended_at: minutes(endedMinutesAgo),
  });
  await AppSessionModel.collection.insertMany([
    session(1, 'd1', ids.u1, 'android', 1),
    // The same member on a second platform: one person, two devices.
    session(2, 'd2', ids.u1, 'ios', 2),
    // A signed-out visitor on the member web.
    session(3, 'd3', null, 'mweb', 0.5),
    // Ten minutes quiet: not "now".
    session(4, 'd4', ids.u4, 'android', 10),
    // The CRM app is staff, not members.
    session(5, 'd5', ids.u3, 'crm_android', 0),
    session(6, 'd6', ids.u3, 'mweb', 1),
  ]);
}

beforeAll(async () => {
  await Promise.all([UserModel.init(), LocationModel.init(), AppSessionModel.init()]);
}, 60_000);

beforeEach(async () => {
  resetLiveCache();
  resetPlaceCache();
  jest.mocked(liveDownloads).mockClear();
  await seedLocations();
  await seedUsers();
  await seedSessions();
});

const read = (request: Parameters<typeof liveUsersDashboard>[0] = {}, scope: Parameters<typeof liveUsersDashboard>[1] = null) =>
  liveUsersDashboard(request, scope, NOW);

describe('registrations', () => {
  it('counts each live account once, today against yesterday up to the same time', async () => {
    const board = await read({ range: 'TODAY' });
    expect(board.registrations).toEqual({ total: 7, in_range: 2, today: 2, previous: 1, growth_pct: 100, unknown_platform: 1 });
    expect(board.granularity).toBe('HOUR');
    expect(board.window_from).toBe('2026-12-04T18:30:00.000Z');
  });

  it('splits by sign-up platform so the rows add up to the total', async () => {
    const board = await read({ range: 'TODAY' });
    const rows = Object.fromEntries(board.platforms.map((row) => [row.platform, row.total]));
    expect(rows).toEqual({ ANDROID: 2, IOS: 2, MWEB: 1, OTHER: 1, UNKNOWN: 1 });
    expect(board.platforms.reduce((sum, row) => sum + row.total, 0)).toBe(board.registrations.total);
  });

  it('compares the last 7 days with the 7 before', async () => {
    const board = await read({ range: 'LAST_7_DAYS' });
    expect(board.registrations.in_range).toBe(4);
    expect(board.registrations.previous).toBe(1);
    expect(board.registrations.growth_pct).toBe(300);
  });

  it('has nothing to compare all time with', async () => {
    const board = await read({ range: 'ALL_TIME' });
    expect(board.registrations).toMatchObject({ total: 7, in_range: 7, previous: null, growth_pct: null });
    expect(board.window_from).toBeNull();
    expect(board.granularity).toBe('MONTH');
  });

  it('narrows every figure to one platform, keeping the whole split for the donut', async () => {
    const board = await read({ range: 'TODAY', platform: 'ANDROID' });
    expect(board.registrations).toMatchObject({ total: 2, in_range: 1, today: 1, unknown_platform: 0 });
    expect(board.platforms.find((row) => row.platform === 'IOS')?.total).toBe(2);
    expect(board.growth.at(-1)?.cumulative).toBe(2);
  });
});

describe('location filters', () => {
  it('narrows by country, dropping members with no city and other countries', async () => {
    expect((await read({ country: 'india' })).registrations.total).toBe(5);
  });

  it('narrows by state inside the country', async () => {
    expect((await read({ country: 'India', state: 'Maharashtra' })).registrations.total).toBe(4);
  });

  it('narrows to one city', async () => {
    const board = await read({ location_id: place.pune.toHexString() });
    expect(board.registrations.total).toBe(3);
    expect(board.locations.map((row) => row.city)).toEqual(['Pune']);
  });

  it('counts nothing when the state is not in the chosen country', async () => {
    expect((await read({ country: 'United Arab Emirates', state: 'Maharashtra' })).registrations.total).toBe(0);
  });

  it('lists every city as a filter option, sorted by country, state and city', async () => {
    const options = (await read()).options.map((option) => option.city);
    expect(options).toEqual(['Delhi', 'Mumbai', 'Pune', 'Dubai']);
  });
});

describe('location rows', () => {
  it('lists cities by members with the platform split, and the members with no city apart', async () => {
    const board = await read({ range: 'TODAY' });
    const pune = board.locations[0];
    expect(pune).toMatchObject({ city: 'Pune', country_code: 'IN', total: 3, android: 1, ios: 1, other: 1, in_range: 2, previous: 0, growth_pct: null, active_now: 1 });
    const noCity = board.locations.find((row) => row.location_id === null);
    expect(noCity).toMatchObject({ city: '', total: 1, unknown: 1 });
    expect(board.locations).toHaveLength(5);
  });
});

describe('active now', () => {
  it('counts people once across devices and platforms, visitors included, the CRM app and quiet sessions left out', async () => {
    const board = await read();
    expect(board.active_now).toEqual({ people: 3, devices: 4, window_minutes: 5, visitors_included: true });
    const live = Object.fromEntries(board.platforms.map((row) => [row.platform, row.active_now]));
    expect(live).toEqual({ ANDROID: 1, IOS: 1, MWEB: 2, OTHER: null, UNKNOWN: null });
  });

  it('leaves visitors out once the reading is narrowed to a place', async () => {
    const board = await read({ country: 'India' });
    expect(board.active_now).toMatchObject({ people: 2, visitors_included: false });
  });

  it('follows the platform filter', async () => {
    expect((await read({ platform: 'IOS' })).active_now.people).toBe(1);
  });
});

describe('growth line', () => {
  it('runs hour by hour from midnight in the admin zone and ends at the total', async () => {
    const board = await read({ range: 'TODAY' });
    expect(board.growth).toHaveLength(14);
    expect(board.growth[0]).toEqual({ at: '2026-12-04T18:30:00.000Z', new_users: 0, cumulative: 5 });
    expect(board.growth.find((point) => point.at === '2026-12-05T06:30:00.000Z')?.new_users).toBe(1);
    expect(board.growth.at(-1)?.cumulative).toBe(7);
  });

  it('runs month by month for all time, from the first member', async () => {
    const board = await read({ range: 'ALL_TIME' });
    // 1 August at midnight in Asia/Kolkata — the month of the first member (27 Aug).
    expect(board.growth[0].at).toBe('2026-07-31T18:30:00.000Z');
    expect(board.growth).toHaveLength(5);
    expect(board.growth.at(-1)?.cumulative).toBe(7);
    expect(board.growth.reduce((sum, point) => sum + point.new_users, 0)).toBe(7);
  });
});

describe('who reads what', () => {
  const ctx = (roles: string[], extra: { assigned_city?: string } = {}) =>
    makeContext({ id: new Types.ObjectId().toHexString(), roles: ['USER', ...roles], ...extra });
  const resolve = (context: ReturnType<typeof makeContext>, filter?: unknown) =>
    liveUsersResolvers.Query.liveUsersDashboard(null, { filter }, context);

  it('shows a City Admin only their city, without platform-wide store downloads', async () => {
    const board = await liveUsersDashboard({}, { city: 'Pune' }, NOW);
    expect(board.scoped).toBe(true);
    expect(board.registrations.total).toBe(3);
    expect(board.downloads).toBeNull();
    expect(liveDownloads).not.toHaveBeenCalled();
  });

  it('reads store downloads for a reader who sees the whole platform', async () => {
    const board = await read({ range: 'LAST_7_DAYS', platform: 'IOS' });
    expect(board.downloads).toEqual({ range: { from: 'stub' }, today: { zone: 'stub' } });
    expect(liveDownloads).toHaveBeenCalledWith(expect.objectContaining({ range: 'LAST_7_DAYS' }), 'IOS');
  });

  it('serves a Super Admin through the resolver', async () => {
    const board = await resolve(ctx(['SUPER_ADMIN']), { range: 'ALL_TIME' });
    expect(board.scoped).toBe(false);
  });

  it('refuses a member without a dashboard role', async () => {
    expect(() => resolve(ctx([]))).toThrow(expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) }));
  });

  it('refuses a filter that is not a Location id, naming the field', async () => {
    expect(() => resolve(ctx(['SUPER_ADMIN']), { location_id: 'pune' })).toThrow(
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT', fields: [{ field: 'location_id', message: 'location_id must be a Location id' }] }) })
    );
  });

  it('refuses a field the filter does not have', async () => {
    expect(() => resolve(ctx(['SUPER_ADMIN']), { city: 'Pune' })).toThrow(expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) }));
  });
});
