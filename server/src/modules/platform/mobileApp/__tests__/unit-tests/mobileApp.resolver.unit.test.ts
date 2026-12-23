import type { GraphQLContext } from '@context';
import { mobileAppResolvers } from '../../mobileApp.resolver';
import { mobileAppAuditTable } from '../../mobileApp.audit';
import { mobileAppConfig } from '../../mobileApp.config';
import { checkMobileVisibility, confirmMobileDistribution, updateMobileDistribution } from '../../mobileApp.distribution';
import { mobileApp, mobileApps, testMobileConnection } from '../../mobileApp.service';
import { mobileAppState } from '../../mobileApp.state';
import { applyMobileOwnership, mobileOwnershipReport } from '../../ownership';
import { recordStoreDeclaration } from '../../declarations';
import { setMobileAvailability } from '../../availability';
import { latestReleasePreflight, releasePreflight } from '../../preflight';
import { storeChecklist } from '../../storeChecklist';
import { storeStatusTable } from '../../storeStatus';
import { changePlayRollout, mobileReleaseHistory } from '../../releaseHistory';
import { studioApps } from '../../studioApps';
import { addTestFlightBuildToGroup, disableTestFlightPublicLink, testFlight } from '../../testflight';

jest.mock('../../mobileApp.audit', () => ({ mobileAppAuditTable: jest.fn() }));
jest.mock('../../mobileApp.config', () => ({ mobileAppConfig: jest.fn() }));
jest.mock('../../mobileApp.distribution', () => ({ checkMobileVisibility: jest.fn(), confirmMobileDistribution: jest.fn(), updateMobileDistribution: jest.fn() }));
jest.mock('../../mobileApp.service', () => ({ mobileApp: jest.fn(), mobileApps: jest.fn(), testMobileConnection: jest.fn() }));
jest.mock('../../mobileApp.state', () => ({ mobileAppState: jest.fn(async () => 'doc'), pubMobileAppState: (doc: unknown) => ({ pub: doc }) }));
jest.mock('../../ownership', () => ({ applyMobileOwnership: jest.fn(), mobileOwnershipReport: jest.fn() }));
jest.mock('../../preflight', () => ({ latestReleasePreflight: jest.fn(), releasePreflight: jest.fn() }));
jest.mock('../../storeChecklist', () => ({ storeChecklist: jest.fn(async () => ({ items: [] })) }));
jest.mock('../../storeStatus', () => ({ storeStatusTable: jest.fn(async () => []) }));
jest.mock('../../declarations', () => ({ recordStoreDeclaration: jest.fn() }));
jest.mock('../../availability', () => ({ setMobileAvailability: jest.fn() }));
jest.mock('../../releaseHistory', () => ({ changePlayRollout: jest.fn(), mobileReleaseHistory: jest.fn() }));
jest.mock('../../testflight', () => ({ addTestFlightBuildToGroup: jest.fn(), disableTestFlightPublicLink: jest.fn(), testFlight: jest.fn() }));
jest.mock('../../studioApps', () => ({ studioApps: jest.fn(async () => [{ app: 'HOST' }]) }));

const ctx = (roles: string[], email: string | null = 'ops@duncit.com') => ({ user: { id: 'u1', email, roles } }) as unknown as GraphQLContext;
const tech = ctx(['TECH_MANAGER']);
const Q = mobileAppResolvers.Query;
const M = mobileAppResolvers.Mutation;

/** Every operation, called with the same arguments. */
const ARGS = {
  app: 'CRM' as const, platform: 'IOS' as const, store: 'APP_STORE' as const, build_id: 'b1', group_id: 'g1', target: 'APP_REVIEW' as const,
  key: 'AD_ID' as const, done: true, ad_id: 'NONE' as const, availability: 'INDIA' as const,
  action: 'SET' as const, rollout_pct: 20, input: {} as never, note: 'checked', query: { page: 1 },
};

describe('who may manage the mobile applications', () => {
  // studioApps is the one public read: the studio apps' store pages, for anyone.
  const operations = [...Object.entries(Q), ...Object.entries(M)].filter(([name]) => name !== 'studioApps') as [
    string,
    (p: unknown, a: typeof ARGS, c: GraphQLContext) => unknown,
  ][];

  it.each(operations)('%s refuses anyone but the Tech and Super admins', async (_name, resolve) => {
    for (const outsider of [ctx(['CRM_MANAGER']), ctx(['USER']), { user: null } as unknown as GraphQLContext]) {
      await expect((async () => resolve({}, ARGS, outsider))()).rejects.toThrow();
    }
  });

  it.each(operations)('%s answers a Tech manager and a Super admin', async (_name, resolve) => {
    await expect((async () => resolve({}, ARGS, tech))()).resolves.not.toThrow();
    await expect((async () => resolve({}, ARGS, ctx(['SUPER_ADMIN'], null)))()).resolves.not.toThrow();
  });
});

describe('what each operation passes on', () => {
  it('reads by application, platform and store', async () => {
    Q.mobileApps({}, {}, tech);
    Q.mobileApp({}, ARGS, tech);
    Q.mobileAppConfig({}, ARGS, tech);
    Q.releasePreflight({}, ARGS, tech);
    Q.latestReleasePreflight({}, ARGS, tech);
    Q.mobileReleaseHistory({}, ARGS, tech);
    Q.testFlight({}, ARGS, tech);
    Q.mobileAppAuditTable({}, ARGS, tech);
    Q.mobileOwnershipReport({}, {}, tech);
    await expect(Q.storeChecklist({}, ARGS, tech)).resolves.toEqual({ items: [] });
    expect(storeChecklist).toHaveBeenCalledWith('CRM', 'IOS');
    await expect(Q.storeStatusTable({}, {}, tech)).resolves.toEqual([]);
    expect(storeStatusTable).toHaveBeenLastCalledWith(false);
    await Q.storeStatusTable({}, { refresh: true }, tech);
    expect(storeStatusTable).toHaveBeenLastCalledWith(true);
    await expect(Q.mobileDistribution({}, ARGS, tech)).resolves.toEqual({ pub: 'doc' });
    expect(mobileApps).toHaveBeenCalled();
    expect(mobileApp).toHaveBeenCalledWith('CRM');
    expect(mobileAppConfig).toHaveBeenCalledWith('CRM');
    expect(releasePreflight).toHaveBeenCalledWith('b1', 'APP_REVIEW');
    expect(latestReleasePreflight).toHaveBeenCalledWith('CRM', 'APP_STORE');
    expect(mobileReleaseHistory).toHaveBeenCalledWith('CRM', 'IOS');
    expect(testFlight).toHaveBeenCalledWith('CRM');
    expect(mobileAppAuditTable).toHaveBeenCalledWith('CRM', { page: 1 });
    expect(mobileOwnershipReport).toHaveBeenCalled();
    expect(mobileAppState).toHaveBeenCalledWith('CRM', 'IOS');
  });

  it('writes as the person who asked, by email or else by id', async () => {
    (updateMobileDistribution as jest.Mock).mockResolvedValue('saved');
    (confirmMobileDistribution as jest.Mock).mockResolvedValue('confirmed');
    (checkMobileVisibility as jest.Mock).mockResolvedValue('checked');
    await expect(M.updateMobileDistribution({}, ARGS, tech)).resolves.toEqual({ pub: 'saved' });
    await expect(M.confirmMobileDistribution({}, ARGS, tech)).resolves.toEqual({ pub: 'confirmed' });
    await expect(M.checkMobileVisibility({}, ARGS, tech)).resolves.toEqual({ pub: 'checked' });
    await M.confirmMobileDistribution({}, { ...ARGS, note: null }, ctx(['TECH_MANAGER'], null));
    M.testMobileConnection({}, ARGS, tech);
    M.changePlayRollout({}, ARGS, tech);
    M.addTestFlightBuildToGroup({}, ARGS, tech);
    M.disableTestFlightPublicLink({}, ARGS, tech);
    M.applyMobileOwnership({}, {}, tech);
    expect(updateMobileDistribution).toHaveBeenCalledWith('CRM', 'IOS', {}, 'ops@duncit.com');
    expect((confirmMobileDistribution as jest.Mock).mock.calls).toEqual([
      ['CRM', 'IOS', 'checked', 'ops@duncit.com'],
      ['CRM', 'IOS', '', 'u1'],
    ]);
    expect(checkMobileVisibility).toHaveBeenCalledWith('CRM', 'IOS', 'ops@duncit.com');
    expect(testMobileConnection).toHaveBeenCalledWith('CRM', 'IOS', 'ops@duncit.com');
    expect(changePlayRollout).toHaveBeenCalledWith('CRM', { action: 'SET', rollout_pct: 20 }, 'ops@duncit.com');
    expect(addTestFlightBuildToGroup).toHaveBeenCalledWith('CRM', 'b1', 'g1', 'ops@duncit.com');
    expect(disableTestFlightPublicLink).toHaveBeenCalledWith('CRM', 'g1', 'ops@duncit.com');
    expect(applyMobileOwnership).toHaveBeenCalledWith('ops@duncit.com');
  });
});

describe('where an application is sold', () => {
  it('saves the choice as that person and answers with the application as it now stands', async () => {
    (mobileApp as jest.Mock).mockResolvedValue({ app: 'CRM', ios: { availability: 'INDIA' } });
    await expect(M.setMobileAvailability({}, ARGS, tech)).resolves.toEqual({ app: 'CRM', ios: { availability: 'INDIA' } });
    expect(setMobileAvailability).toHaveBeenCalledWith('CRM', 'IOS', 'INDIA', 'ops@duncit.com');
    expect(mobileApp).toHaveBeenLastCalledWith('CRM');
  });
});

describe('Google Play declarations', () => {
  it('records what a person says as that person, always for Android, then answers with the fresh checklist', async () => {
    await expect(M.recordStoreDeclaration({}, ARGS, tech)).resolves.toEqual({ items: [] });
    expect(recordStoreDeclaration).toHaveBeenCalledWith('CRM', { key: 'AD_ID', done: true, ad_id: 'NONE' }, 'ops@duncit.com');
    expect(storeChecklist).toHaveBeenLastCalledWith('CRM', 'ANDROID');
  });

  it('answers a check that has no fix with an empty one, and dates the declarations as text', () => {
    expect(mobileAppResolvers.ReleaseCheck.fix({})).toBe('');
    expect(mobileAppResolvers.ReleaseCheck.fix({ fix: 'Do this' })).toBe('Do this');
    const at = new Date('2026-12-20T10:00:00Z');
    expect(mobileAppResolvers.StoreDeclarations.content_rating_at({ content_rating_at: at })).toBe('2026-12-20T10:00:00.000Z');
    expect(mobileAppResolvers.StoreDeclarations.data_safety_at({ data_safety_at: null })).toBeNull();
    expect(mobileAppResolvers.StoreDeclarations.data_safety_at({ data_safety_at: at })).toBe('2026-12-20T10:00:00.000Z');
    expect(mobileAppResolvers.StoreDeclarations.content_rating_at({ content_rating_at: null })).toBeNull();
  });
});

describe('the studio apps’ store pages', () => {
  it('answers without asking who is signed in: it reads no context, so a visitor gets the same list as staff', async () => {
    expect(Q.studioApps.length).toBe(0);
    await expect(Q.studioApps()).resolves.toEqual([{ app: 'HOST' }]);
    expect(studioApps).toHaveBeenCalledTimes(1);
  });
});
