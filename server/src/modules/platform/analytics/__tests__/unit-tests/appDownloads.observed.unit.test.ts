jest.mock('@utils/app-time', () => ({ getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { aggregate: jest.fn() } }));
jest.mock('../../appSession.model', () => ({ AppSessionModel: { aggregate: jest.fn() } }));
jest.mock('../../appDownloads/appInstall.model', () => ({ AppInstallModel: { aggregate: jest.fn() } }));

import { UserModel } from '@modules/access/user/user.model';
import { AppSessionModel } from '../../appSession.model';
import { AppInstallModel } from '../../appDownloads/appInstall.model';
import { emptyObserved, observedFigures, observedLifetime, OBSERVED_TOTAL } from '../../appDownloads/appDownloads.observed';

const m = (fn: unknown) => fn as jest.Mock;
const ZONE = 'Asia/Kolkata';
const RANGE = { from: '2026-12-01', to: '2026-12-03' };
/** The Kolkata days 1–3 December as instants. */
const START = new Date('2026-11-30T18:30:00.000Z');
const END = new Date('2026-12-03T18:30:00.000Z');

const usedApp = (platform: string) => ({ $cond: [{ $in: [platform, { $ifNull: ['$activity.platforms', []] }] }, 1, 0] });
const dayOf = (field: string) => ({ $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: ZONE } });

const installs = (...rows: Array<[string, string | null, number]>) => rows.map(([d, p, n]) => ({ _id: { d, p }, n }));
const users = (...rows: Array<[string, number, number, number, number, number]>) =>
  rows.map(([_id, n, android, ios, app, verified]) => ({ _id, n, android, ios, app, verified }));
const active = (d: string, p: string | null, u: number, v: number) => ({ _id: { d, p }, users: u, devices: v });

/** One read of each: two platforms, one bucket. */
function seedRange() {
  m(AppInstallModel.aggregate).mockResolvedValue(installs(['ALL', 'android', 5], ['ALL', 'ios', 3]));
  m(UserModel.aggregate).mockResolvedValue(users(['ALL', 10, 4, 3, 6, 7]));
  m(AppSessionModel.aggregate).mockResolvedValue([
    {
      split: [active('ALL', 'android', 2, 3), active('ALL', 'ios', 1, 1)],
      both: [active('ALL', null, 3, 4)],
    },
  ]);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('emptyObserved', () => {
  it('is all zeros for a period', () => {
    expect(emptyObserved()).toEqual({
      first_opens: 0,
      first_opens_android: 0,
      first_opens_ios: 0,
      registrations: 0,
      registrations_android: 0,
      registrations_ios: 0,
      registrations_app: 0,
      phone_verified: 0,
      active_users: 0,
      active_users_android: 0,
      active_users_ios: 0,
      active_installations: 0,
      active_installations_android: 0,
      active_installations_ios: 0,
    });
  });

  it('leaves the active counts null for lifetime', () => {
    const lifetime = emptyObserved(true);
    expect(lifetime.first_opens).toBe(0);
    expect(lifetime.registrations).toBe(0);
    expect([
      lifetime.active_users,
      lifetime.active_users_android,
      lifetime.active_users_ios,
      lifetime.active_installations,
      lifetime.active_installations_android,
      lifetime.active_installations_ios,
    ]).toEqual([null, null, null, null, null, null]);
  });

  it('hands out a fresh object each time', () => {
    const a = emptyObserved();
    a.first_opens = 9;
    expect(emptyObserved().first_opens).toBe(0);
  });
});

describe('observedFigures over a range', () => {
  it('cuts each read on the Kolkata days of the range, as one bucket', async () => {
    seedRange();
    await observedFigures(RANGE, ['ANDROID', 'IOS'], ZONE);

    expect(m(AppInstallModel.aggregate)).toHaveBeenCalledWith([
      { $match: { first_seen_at: { $gte: START, $lt: END } } },
      { $group: { _id: { d: 'ALL', p: '$platform' }, n: { $sum: 1 } } },
    ]);
    expect(m(UserModel.aggregate)).toHaveBeenCalledWith([
      { $match: { 'metadata.created_at': { $gte: START, $lt: END } } },
      {
        $group: {
          _id: 'ALL',
          n: { $sum: 1 },
          android: { $sum: usedApp('ANDROID') },
          ios: { $sum: usedApp('IOS') },
          app: { $sum: { $max: [usedApp('ANDROID'), usedApp('IOS')] } },
          verified: { $sum: { $cond: [{ $eq: ['$auth.phone.is_verified', true] }, 1, 0] } },
        },
      },
    ]);
    const [pipeline] = m(AppSessionModel.aggregate).mock.calls[0];
    expect(pipeline[0]).toEqual({ $match: { started_at: { $gte: START, $lt: END }, platform: { $in: ['android', 'ios'] } } });
    expect(pipeline[1].$facet.split).toEqual([
      { $group: { _id: { d: 'ALL', p: '$platform', u: '$user_id', v: '$device_id' } } },
      { $group: { _id: { d: '$_id.d', p: '$_id.p' }, users: { $addToSet: '$_id.u' }, devices: { $addToSet: '$_id.v' } } },
      { $project: { users: { $size: { $setDifference: ['$users', [null]] } }, devices: { $size: '$devices' } } },
    ]);
    expect(pipeline[1].$facet.both).toEqual([
      { $group: { _id: { d: 'ALL', u: '$user_id', v: '$device_id' } } },
      { $group: { _id: { d: '$_id.d', p: null }, users: { $addToSet: '$_id.u' }, devices: { $addToSet: '$_id.v' } } },
      { $project: { users: { $size: { $setDifference: ['$users', [null]] } }, devices: { $size: '$devices' } } },
    ]);
  });

  it('totals both platforms, with each platform beside it and active counts across both counted once', async () => {
    seedRange();
    const out = await observedFigures(RANGE, ['ANDROID', 'IOS'], ZONE);

    expect([...out.keys()]).toEqual([OBSERVED_TOTAL]);
    expect(out.get(OBSERVED_TOTAL)).toEqual({
      first_opens: 8,
      first_opens_android: 5,
      first_opens_ios: 3,
      registrations: 10,
      registrations_android: 4,
      registrations_ios: 3,
      registrations_app: 6,
      phone_verified: 7,
      active_users: 3,
      active_users_android: 2,
      active_users_ios: 1,
      active_installations: 4,
      active_installations_android: 3,
      active_installations_ios: 1,
    });
  });

  it('for iOS alone counts only iOS in the totals, keeping the Android breakdown', async () => {
    seedRange();
    const fig = (await observedFigures(RANGE, ['IOS'], ZONE)).get(OBSERVED_TOTAL);

    expect(fig).toEqual(
      expect.objectContaining({
        first_opens: 3,
        first_opens_android: 5,
        first_opens_ios: 3,
        registrations: 3,
        registrations_android: 4,
        active_users: 1,
        active_installations: 1,
        active_users_android: 2,
      })
    );
  });

  it('for Android alone counts only Android in the totals', async () => {
    seedRange();
    const fig = (await observedFigures(RANGE, ['ANDROID'], ZONE)).get(OBSERVED_TOTAL);

    expect(fig).toEqual(
      expect.objectContaining({
        first_opens: 5,
        registrations: 4,
        registrations_ios: 3,
        active_users: 2,
        active_installations: 3,
        active_users_ios: 1,
      })
    );
  });

  it('reads an install whose platform is not iOS as Android', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue(installs(['ALL', null, 2]));
    m(UserModel.aggregate).mockResolvedValue([]);
    m(AppSessionModel.aggregate).mockResolvedValue([]);
    const fig = (await observedFigures(RANGE, ['IOS'], ZONE)).get(OBSERVED_TOTAL);
    expect(fig).toEqual(expect.objectContaining({ first_opens: 0, first_opens_android: 2, first_opens_ios: 0 }));
  });

  it('is empty when nothing was observed, whether the session read has no facet or empty facets', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue([]);
    m(UserModel.aggregate).mockResolvedValue([]);
    m(AppSessionModel.aggregate).mockResolvedValue([]);
    expect((await observedFigures(RANGE, ['ANDROID', 'IOS'], ZONE)).size).toBe(0);

    m(AppSessionModel.aggregate).mockResolvedValue([{}]);
    expect((await observedFigures(RANGE, ['ANDROID', 'IOS'], ZONE)).size).toBe(0);
  });
});

describe('observedFigures per day', () => {
  it('groups each read by its Kolkata day', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue([]);
    m(UserModel.aggregate).mockResolvedValue([]);
    m(AppSessionModel.aggregate).mockResolvedValue([]);
    await observedFigures(RANGE, ['ANDROID', 'IOS'], ZONE, true);

    expect(m(AppInstallModel.aggregate).mock.calls[0][0][1]).toEqual({
      $group: { _id: { d: dayOf('first_seen_at'), p: '$platform' }, n: { $sum: 1 } },
    });
    expect(m(UserModel.aggregate).mock.calls[0][0][1].$group._id).toEqual(dayOf('metadata.created_at'));
    const [pipeline] = m(AppSessionModel.aggregate).mock.calls[0];
    expect(pipeline[1].$facet.split[0]).toEqual({
      $group: { _id: { d: dayOf('started_at'), p: '$platform', u: '$user_id', v: '$device_id' } },
    });
    expect(pipeline[1].$facet.both[0]).toEqual({ $group: { _id: { d: dayOf('started_at'), u: '$user_id', v: '$device_id' } } });
  });

  it('keeps one figure per day; a day seen in only one read has zeros elsewhere', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue(installs(['2026-12-01', 'ios', 2], ['2026-12-02', 'android', 1]));
    m(UserModel.aggregate).mockResolvedValue(users(['2026-12-01', 3, 1, 2, 2, 1]));
    m(AppSessionModel.aggregate).mockResolvedValue([
      { split: [active('2026-12-03', 'ios', 4, 5)], both: [active('2026-12-03', null, 4, 5)] },
    ]);

    const out = await observedFigures(RANGE, ['ANDROID', 'IOS'], ZONE, true);

    expect([...out.keys()].sort((a, b) => a.localeCompare(b))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(out.get('2026-12-01')).toEqual(
      expect.objectContaining({ first_opens: 2, first_opens_ios: 2, registrations: 3, phone_verified: 1, active_users: 0 })
    );
    expect(out.get('2026-12-02')).toEqual(expect.objectContaining({ first_opens: 1, first_opens_android: 1, registrations: 0 }));
    expect(out.get('2026-12-03')).toEqual(
      expect.objectContaining({ first_opens: 0, active_users: 4, active_installations: 5, active_users_ios: 4, active_users_android: 0 })
    );
  });

  it('for one platform takes every day’s active counts from that platform', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue(installs(['2026-12-01', 'android', 2]));
    m(UserModel.aggregate).mockResolvedValue([]);
    m(AppSessionModel.aggregate).mockResolvedValue([
      { split: [active('2026-12-02', 'android', 6, 7), active('2026-12-02', 'ios', 1, 1)], both: [active('2026-12-02', null, 7, 8)] },
    ]);

    const out = await observedFigures(RANGE, ['ANDROID'], ZONE, true);

    expect(out.get('2026-12-01')).toEqual(expect.objectContaining({ first_opens: 2, active_users: 0, active_installations: 0 }));
    expect(out.get('2026-12-02')).toEqual(expect.objectContaining({ active_users: 6, active_installations: 7 }));
  });
});

describe('observedLifetime', () => {
  it('reads every install and registration ever, unbounded, and no sessions', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue(installs(['ALL', 'android', 40], ['ALL', 'ios', 25]));
    m(UserModel.aggregate).mockResolvedValue(users(['ALL', 90, 30, 20, 45, 70]));

    const fig = await observedLifetime(['ANDROID', 'IOS'], ZONE);

    expect(m(AppInstallModel.aggregate)).toHaveBeenCalledWith([{ $group: { _id: { d: 'ALL', p: '$platform' }, n: { $sum: 1 } } }]);
    expect(m(UserModel.aggregate).mock.calls[0][0]).toHaveLength(1);
    expect(m(UserModel.aggregate).mock.calls[0][0][0].$group._id).toBe('ALL');
    expect(m(AppSessionModel.aggregate)).not.toHaveBeenCalled();
    expect(fig).toEqual({
      first_opens: 65,
      first_opens_android: 40,
      first_opens_ios: 25,
      registrations: 90,
      registrations_android: 30,
      registrations_ios: 20,
      registrations_app: 45,
      phone_verified: 70,
      active_users: null,
      active_users_android: null,
      active_users_ios: null,
      active_installations: null,
      active_installations_android: null,
      active_installations_ios: null,
    });
  });

  it('for one platform totals only that platform and keeps active counts null', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue(installs(['ALL', 'android', 40], ['ALL', 'ios', 25]));
    m(UserModel.aggregate).mockResolvedValue(users(['ALL', 90, 30, 20, 45, 70]));

    const fig = await observedLifetime(['IOS'], ZONE);

    expect(fig).toEqual(
      expect.objectContaining({ first_opens: 25, registrations: 20, active_users: null, active_installations: null })
    );
  });

  it('is zeros with null active counts before anything is observed', async () => {
    m(AppInstallModel.aggregate).mockResolvedValue([]);
    m(UserModel.aggregate).mockResolvedValue([]);
    expect(await observedLifetime(['ANDROID', 'IOS'], ZONE)).toEqual(emptyObserved(true));
  });
});
