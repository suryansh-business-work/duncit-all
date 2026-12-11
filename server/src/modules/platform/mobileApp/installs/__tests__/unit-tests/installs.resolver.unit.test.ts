/**
 * Installed versions and update notices: only the Tech and Super admins, and
 * each operation hands its arguments on unchanged.
 */
jest.mock('../../installedVersions', () => ({ installedVersions: jest.fn(async () => ({ rows: [], devices: 0 })) }));
jest.mock('../../notifyOutdated', () => ({
  canNotify: jest.fn((app: string) => app !== 'CRM'),
  notifyOutdatedAppUsers: jest.fn(async () => ({ id: 'n1' })),
  recentUpdateNotices: jest.fn(async () => [{ id: 'old' }]),
}));
jest.mock('../../storePresence', () => ({ storePresence: jest.fn(async () => ({ live: [] })) }));

import type { GraphQLContext } from '@context';
import { installedVersions } from '../../installedVersions';
import { mobileInstallResolvers } from '../../installs.resolver';
import { notifyOutdatedAppUsers, recentUpdateNotices } from '../../notifyOutdated';
import { storePresence } from '../../storePresence';

const ctx = (roles: string[]) => ({ user: { id: 'u1', email: 'ops@duncit.com', roles } }) as unknown as GraphQLContext;
const Q = mobileInstallResolvers.Query;
const M = mobileInstallResolvers.Mutation;
const input = { title: 't', body: 'b', idempotency_key: 'press-0001' };

describe('who may read installed versions and send update notices', () => {
  const calls: [string, (c: GraphQLContext) => unknown][] = [
    ['mobileStorePresence', (c) => Q.mobileStorePresence({}, { app: 'DUNCIT', platform: 'IOS' }, c)],
    ['installedAppVersions', (c) => Q.installedAppVersions({}, { app: 'DUNCIT', platform: 'IOS' }, c)],
    ['notifyOutdatedAppUsers', (c) => M.notifyOutdatedAppUsers({}, { app: 'DUNCIT', platform: 'IOS', input }, c)],
  ];

  it.each(calls)('%s refuses anyone else, signed in or not', async (_name, call) => {
    for (const outsider of [ctx(['CRM_MANAGER']), ctx(['USER']), { user: null } as unknown as GraphQLContext]) {
      await expect((async () => call(outsider))()).rejects.toThrow();
    }
  });

  it.each(calls)('%s answers a Tech manager and a Super admin', async (_name, call) => {
    await expect((async () => call(ctx(['TECH_MANAGER'])))()).resolves.toBeDefined();
    await expect((async () => call(ctx(['SUPER_ADMIN'])))()).resolves.toBeDefined();
  });
});

describe('what each operation passes on', () => {
  const tech = ctx(['TECH_MANAGER']);

  it('reads the store, reading it again only when asked', async () => {
    await Q.mobileStorePresence({}, { app: 'VENUE', platform: 'ANDROID' }, tech);
    await Q.mobileStorePresence({}, { app: 'VENUE', platform: 'ANDROID', refresh: true }, tech);
    expect(storePresence).toHaveBeenNthCalledWith(1, 'VENUE', 'ANDROID', false);
    expect(storePresence).toHaveBeenNthCalledWith(2, 'VENUE', 'ANDROID', true);
  });

  it('adds whether the app can be notified, and its recent notices, to the versions', async () => {
    const report = await Q.installedAppVersions({}, { app: 'CRM', platform: 'IOS', active_days: 7, refresh: null }, tech);
    expect(installedVersions).toHaveBeenCalledWith('CRM', 'IOS', 7, false);
    expect(recentUpdateNotices).toHaveBeenCalledWith('CRM', 'IOS');
    expect(report).toEqual({ rows: [], devices: 0, can_notify: false, recent_notices: [{ id: 'old' }] });
  });

  it('sends as the signed-in person', async () => {
    await M.notifyOutdatedAppUsers({}, { app: 'DUNCIT', platform: 'ANDROID', input }, tech);
    expect(notifyOutdatedAppUsers).toHaveBeenCalledWith('DUNCIT', 'ANDROID', input, expect.objectContaining({ id: 'u1', email: 'ops@duncit.com' }));
  });
});
