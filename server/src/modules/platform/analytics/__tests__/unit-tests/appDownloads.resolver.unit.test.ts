/**
 * Analytics > App Downloads resolvers: only the Analytics console's staff may
 * read or sync, checked before any argument is looked at; then each argument
 * is handed on as the readers expect it (one platform or both, the caller's
 * environment, who started a sync or a backfill).
 */
jest.mock('@middleware/rbac', () => {
  // The real role check, watched: the test sees that it ran, and ran first.
  const actual = jest.requireActual('@middleware/rbac');
  return { ...actual, requireRole: jest.fn(actual.requireRole) };
});
jest.mock('@modules/ai/askBot/askBot.links', () => ({ callerEnvironment: jest.fn(() => 'STAGING') }));
jest.mock('../../appDownloads/appDownloads.days', () => ({ requestedRange: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.daily', () => ({ paging: jest.fn(), downloadDays: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.summary', () => ({ downloadSummary: jest.fn(), todayDownloads: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.trends', () => ({ downloadTrends: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.breakdown', () => ({ platformBreakdown: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.conversion', () => ({ downloadConversion: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.health', () => ({ downloadSyncLogs: jest.fn(), integrationStatus: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.actions', () => ({ backfillDownloads: jest.fn(), syncDownloads: jest.fn() }));

import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { callerEnvironment } from '@modules/ai/askBot/askBot.links';
import { ANALYTICS_ROLES } from '../../entity/entityAnalytics.resolver';
import { DOWNLOAD_PLATFORMS } from '../../appDownloads/appDownloads.coverage';
import { requestedRange } from '../../appDownloads/appDownloads.days';
import { downloadDays, paging } from '../../appDownloads/appDownloads.daily';
import { downloadSummary, todayDownloads } from '../../appDownloads/appDownloads.summary';
import { downloadTrends } from '../../appDownloads/appDownloads.trends';
import { platformBreakdown } from '../../appDownloads/appDownloads.breakdown';
import { downloadConversion } from '../../appDownloads/appDownloads.conversion';
import { downloadSyncLogs, integrationStatus } from '../../appDownloads/appDownloads.health';
import { backfillDownloads, syncDownloads } from '../../appDownloads/appDownloads.actions';
import { appDownloadsResolvers } from '../../appDownloads/appDownloads.resolver';

const m = (fn: unknown) => fn as jest.Mock;
const { Query, Mutation } = appDownloadsResolvers;
const RANGE = { from: '2026-11-01', to: '2026-11-30' };
const PAGE = { page: 2, page_size: 10 };
const STATUS = { checked_at: '2026-12-05T10:00:00.000Z', stores: [], observed: null };

const ctx = (roles: string[] | null): GraphQLContext =>
  ({ user: roles ? { id: 'staff-1', roles } : null, req: { headers: { origin: 'https://analytics.duncit.com' } } }) as unknown as GraphQLContext;

/** Every reader and writer the resolvers hand work to. */
const WORK: unknown[] = [
  requestedRange,
  paging,
  downloadDays,
  todayDownloads,
  downloadSummary,
  downloadTrends,
  platformBreakdown,
  downloadConversion,
  integrationStatus,
  downloadSyncLogs,
  syncDownloads,
  backfillDownloads,
  callerEnvironment,
];

const CALLS: Array<[string, (c: GraphQLContext) => unknown]> = [
  ['getAppDownloads', (c) => Query.getAppDownloads(null, { ...RANGE, page: 1 }, c)],
  ['getTodayDownloads', (c) => Query.getTodayDownloads(null, {}, c)],
  ['getDownloadSummary', (c) => Query.getDownloadSummary(null, { platform: 'IOS' }, c)],
  ['getDownloadTrends', (c) => Query.getDownloadTrends(null, RANGE, c)],
  ['getPlatformDownloadBreakdown', (c) => Query.getPlatformDownloadBreakdown(null, RANGE, c)],
  ['getDownloadConversion', (c) => Query.getDownloadConversion(null, RANGE, c)],
  ['getAppStoreIntegrationStatus', (c) => Query.getAppStoreIntegrationStatus(null, {}, c)],
  ['getDownloadSyncLogs', (c) => Query.getDownloadSyncLogs(null, {}, c)],
  ['syncAppDownloads', (c) => Mutation.syncAppDownloads(null, { store: 'APP_STORE' }, c)],
  ['backfillDownloadHistory', (c) => Mutation.backfillDownloadHistory(null, {}, c)],
];

beforeEach(() => {
  jest.clearAllMocks();
  m(requestedRange).mockReturnValue(RANGE);
  m(paging).mockReturnValue(PAGE);
  m(integrationStatus).mockResolvedValue(STATUS);
  m(syncDownloads).mockResolvedValue(undefined);
  m(backfillDownloads).mockResolvedValue({ stores_started: [], skipped: [], observed_installs_seeded: null });
});

describe('App Downloads authorization', () => {
  it.each(CALLS)('%s refuses a member without an Analytics role before touching anything', async (_name, call) => {
    const c = ctx(['HOST', 'CITY_ADMIN']);
    await expect(Promise.resolve().then(() => call(c))).rejects.toMatchObject({
      message: 'Access Denied',
      extensions: { code: 'FORBIDDEN' },
    });
    expect(requireRole).toHaveBeenCalledWith(c, ANALYTICS_ROLES);
    for (const fn of WORK) expect(fn).not.toHaveBeenCalled();
  });

  it.each(CALLS)('%s refuses a signed-out caller', async (_name, call) => {
    await expect(Promise.resolve().then(() => call(ctx(null)))).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    for (const fn of WORK) expect(fn).not.toHaveBeenCalled();
  });

  it.each(CALLS)('%s checks the role before reading any argument', async (_name, call) => {
    await call(ctx(['ANALYTICS_MANAGER']));
    const checked = m(requireRole).mock.invocationCallOrder[0] ?? Infinity;
    const firstWork = Math.min(...WORK.map((fn) => m(fn).mock.invocationCallOrder[0] ?? Infinity));
    expect(checked).toBeLessThan(firstWork);
  });

  it('lets a super admin in', async () => {
    m(todayDownloads).mockResolvedValue({ day: '2026-12-05' });
    await expect(Query.getTodayDownloads(null, {}, ctx(['SUPER_ADMIN']))).resolves.toEqual({ day: '2026-12-05' });
  });
});

describe('App Downloads readers', () => {
  it('reads a page of days for one platform', async () => {
    m(downloadDays).mockResolvedValue({ rows: [] });

    const result = await Query.getAppDownloads(null, { ...RANGE, platform: 'IOS', page: 2, page_size: 10 }, ctx(['ANALYTICS_MANAGER']));

    expect(result).toEqual({ rows: [] });
    expect(paging).toHaveBeenCalledWith(2, 10);
    expect(requestedRange).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
    expect(downloadDays).toHaveBeenCalledWith(RANGE, ['IOS'], PAGE);
  });

  it('reads both platforms when none is asked, and stops on a refused page', async () => {
    await Query.getAppDownloads(null, {}, ctx(['ANALYTICS_MANAGER']));
    expect(paging).toHaveBeenCalledWith(undefined, undefined);
    expect(requestedRange).toHaveBeenCalledWith(undefined, undefined);
    expect(downloadDays).toHaveBeenCalledWith(RANGE, DOWNLOAD_PLATFORMS, PAGE);

    jest.clearAllMocks();
    m(paging).mockImplementation(() => {
      throw new GraphQLError('page must be a whole number from 1.', { extensions: { code: 'BAD_USER_INPUT' } });
    });
    expect(() => Query.getAppDownloads(null, { page: 0 }, ctx(['ANALYTICS_MANAGER']))).toThrow('page must be a whole number from 1.');
    expect(requestedRange).not.toHaveBeenCalled();
    expect(downloadDays).not.toHaveBeenCalled();
  });

  it("reads today's downloads and the summary for one platform or both", async () => {
    await Query.getTodayDownloads(null, { platform: 'ANDROID' }, ctx(['ANALYTICS_MANAGER']));
    expect(todayDownloads).toHaveBeenLastCalledWith(['ANDROID']);
    await Query.getTodayDownloads(null, {}, ctx(['ANALYTICS_MANAGER']));
    expect(todayDownloads).toHaveBeenLastCalledWith(DOWNLOAD_PLATFORMS);

    await Query.getDownloadSummary(null, { platform: 'IOS' }, ctx(['ANALYTICS_MANAGER']));
    expect(downloadSummary).toHaveBeenLastCalledWith(['IOS']);
    await Query.getDownloadSummary(null, { platform: null }, ctx(['ANALYTICS_MANAGER']));
    expect(downloadSummary).toHaveBeenLastCalledWith(DOWNLOAD_PLATFORMS);
  });

  it('reads trends by day without a comparison unless both are asked for', async () => {
    await Query.getDownloadTrends(null, { ...RANGE, platform: 'IOS', granularity: 'WEEK', compare: true }, ctx(['ANALYTICS_MANAGER']));
    expect(downloadTrends).toHaveBeenLastCalledWith(RANGE, 'WEEK', ['IOS'], true);

    await Query.getDownloadTrends(null, {}, ctx(['ANALYTICS_MANAGER']));
    expect(requestedRange).toHaveBeenLastCalledWith(undefined, undefined);
    expect(downloadTrends).toHaveBeenLastCalledWith(RANGE, 'DAY', DOWNLOAD_PLATFORMS, false);

    await Query.getDownloadTrends(null, { granularity: null, compare: null }, ctx(['ANALYTICS_MANAGER']));
    expect(downloadTrends).toHaveBeenLastCalledWith(RANGE, 'DAY', DOWNLOAD_PLATFORMS, false);
  });

  it('reads the platform breakdown and the conversion over the asked range', async () => {
    await Query.getPlatformDownloadBreakdown(null, { ...RANGE, platform: 'ANDROID' }, ctx(['ANALYTICS_MANAGER']));
    expect(platformBreakdown).toHaveBeenCalledWith(RANGE, ['ANDROID']);
    await Query.getDownloadConversion(null, RANGE, ctx(['ANALYTICS_MANAGER']));
    expect(downloadConversion).toHaveBeenCalledWith(RANGE, DOWNLOAD_PLATFORMS);
    expect(requestedRange).toHaveBeenCalledTimes(2);
  });

  it("reads the integration status for the caller's environment", async () => {
    const c = ctx(['ANALYTICS_MANAGER']);
    await expect(Query.getAppStoreIntegrationStatus(null, {}, c)).resolves.toBe(STATUS);
    expect(callerEnvironment).toHaveBeenCalledWith(c.req);
    expect(integrationStatus).toHaveBeenCalledWith('STAGING');
  });

  it('reads sync logs by store and outcome, a page at a time', async () => {
    await Query.getDownloadSyncLogs(null, { store: 'APP_STORE', outcome: 'FAILED', page: 2, page_size: 10 }, ctx(['ANALYTICS_MANAGER']));
    expect(paging).toHaveBeenLastCalledWith(2, 10);
    expect(downloadSyncLogs).toHaveBeenLastCalledWith({ store: 'APP_STORE', outcome: 'FAILED' }, PAGE);

    await Query.getDownloadSyncLogs(null, {}, ctx(['ANALYTICS_MANAGER']));
    expect(downloadSyncLogs).toHaveBeenLastCalledWith({ store: undefined, outcome: undefined }, PAGE);
  });
});

describe('App Downloads actions', () => {
  it('syncs as the signed-in staff member, then answers with the fresh status', async () => {
    const c = ctx(['ANALYTICS_MANAGER']);
    m(syncDownloads).mockResolvedValue(undefined);

    await expect(Mutation.syncAppDownloads(null, { store: 'APP_STORE' }, c)).resolves.toBe(STATUS);

    expect(syncDownloads).toHaveBeenCalledWith('APP_STORE', 'staff-1');
    expect(callerEnvironment).toHaveBeenCalledWith(c.req);
    expect(integrationStatus).toHaveBeenCalledWith('STAGING');
    expect(m(syncDownloads).mock.invocationCallOrder[0]).toBeLessThan(m(integrationStatus).mock.invocationCallOrder[0] ?? 0);
  });

  it('does not read the status when the sync is refused', async () => {
    m(syncDownloads).mockRejectedValue(new GraphQLError('APP_STORE is already syncing', { extensions: { code: 'BAD_USER_INPUT' } }));

    await expect(Mutation.syncAppDownloads(null, {}, ctx(['SUPER_ADMIN']))).rejects.toMatchObject({ message: 'APP_STORE is already syncing' });
    expect(syncDownloads).toHaveBeenCalledWith(undefined, 'staff-1');
    expect(integrationStatus).not.toHaveBeenCalled();
  });

  it('backfills as the signed-in staff member and adds the fresh status', async () => {
    const started = { stores_started: ['GOOGLE_PLAY'], skipped: [], observed_installs_seeded: null };
    m(backfillDownloads).mockResolvedValue(started);

    const result = await Mutation.backfillDownloadHistory(null, { store: 'GOOGLE_PLAY', include_observed: false }, ctx(['ANALYTICS_MANAGER']));

    expect(backfillDownloads).toHaveBeenCalledWith('GOOGLE_PLAY', false, 'staff-1');
    expect(result).toEqual({ ...started, status: STATUS });
  });

  it('rebuilds first opens unless the caller says no', async () => {
    m(backfillDownloads).mockResolvedValue({ stores_started: [], skipped: [], observed_installs_seeded: 3 });

    await Mutation.backfillDownloadHistory(null, {}, ctx(['ANALYTICS_MANAGER']));
    expect(backfillDownloads).toHaveBeenLastCalledWith(undefined, true, 'staff-1');
    await Mutation.backfillDownloadHistory(null, { include_observed: null }, ctx(['ANALYTICS_MANAGER']));
    expect(backfillDownloads).toHaveBeenLastCalledWith(undefined, true, 'staff-1');
    await Mutation.backfillDownloadHistory(null, { include_observed: true }, ctx(['ANALYTICS_MANAGER']));
    expect(backfillDownloads).toHaveBeenLastCalledWith(undefined, true, 'staff-1');
  });

  it('does not read the status when the backfill is refused', async () => {
    m(backfillDownloads).mockRejectedValue(new GraphQLError('GOOGLE_PLAY is not configured', { extensions: { code: 'BAD_USER_INPUT' } }));

    await expect(Mutation.backfillDownloadHistory(null, {}, ctx(['ANALYTICS_MANAGER']))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(integrationStatus).not.toHaveBeenCalled();
  });
});
