import { appBuildResolvers } from '../../appBuild.resolver';
import { storeListingResolvers } from '../../storeListing.resolver';
import { storeReleaseResolvers } from '../../storeRelease.resolver';
import { appBuildService } from '../../appBuild.service';
import { generateIosSigning, iosSigningBundle, iosSigningFile } from '../../iosSigning.service';
import { companionIosSigningBundle, crmIosSigningBundle, generateCompanionIosSigning } from '../../iosSigning.crm';
import { appStoreCategories, getStoreListing, updateStoreListing, pubStoreListing } from '../../storeListing.service';
import { publishStoreListing } from '../../storeListing.publish';
import { storeAssetPlan, syncStoreAssets } from '../../storeAssets.sync';
import { getStoreReleaseSettings, pubSettings, storeReleases, submitLatestBuild, updateStoreReleaseSettings } from '../../storeRelease.service';
import { iosWidgetSigning } from '../../iosSigning.widget';
import { makeContext } from '@test/harness';

jest.mock('../../appBuild.service', () => ({ appBuildService: { report: jest.fn(), pushToPlayStore: jest.fn(), pushToAppStore: jest.fn(), settings: jest.fn(), remove: jest.fn() } }));
jest.mock('../../iosSigning.service', () => ({ generateIosSigning: jest.fn(), iosSigningBundle: jest.fn(), iosSigningFile: jest.fn(), iosSigningForBuild: jest.fn() }));
jest.mock('../../iosSigning.crm', () => ({
  isCompanionApp: jest.requireActual('../../iosSigning.crm').isCompanionApp,
  crmIosSigningBundle: jest.fn(),
  companionIosSigningBundle: jest.fn(),
  generateCompanionIosSigning: jest.fn(),
}));
jest.mock('../../iosSigning.widget', () => ({ iosWidgetSigning: jest.fn() }));
jest.mock('../../storeListing.service', () => ({ appStoreCategories: jest.fn(), getStoreListing: jest.fn(), updateStoreListing: jest.fn(), pubStoreListing: jest.fn((doc) => ({ pub: doc })) }));
jest.mock('../../storeListing.publish', () => ({ publishStoreListing: jest.fn() }));
jest.mock('../../storeAssets.sync', () => ({ storeAssetPlan: jest.fn(), syncStoreAssets: jest.fn() }));
jest.mock('../../storeRelease.service', () => ({
  getStoreReleaseSettings: jest.fn(),
  storeReleases: jest.fn(),
  submitLatestBuild: jest.fn(),
  updateStoreReleaseSettings: jest.fn(),
  pubSettings: jest.fn((doc) => ({ pub: doc })),
}));

type Resolver = Record<string, (...args: any[]) => any>;
const withEmail = makeContext({ id: 'u1', email: 'ops@duncit.com', roles: ['TECH_MANAGER'] });
const withoutEmail = makeContext({ id: 'u2', roles: ['SUPER_ADMIN'] });
const outsider = makeContext({ id: 'u3', roles: ['USER'] });

describe('the actor recorded by the build resolvers is the email, else the id', () => {
  const M = appBuildResolvers.Mutation as Resolver;
  const Q = appBuildResolvers.Query as Resolver;

  it('reportAppBuild', async () => {
    await M.reportAppBuild({}, { input: { v: 1 } }, withEmail);
    expect(appBuildService.report).toHaveBeenLastCalledWith({ v: 1 }, 'ops@duncit.com');
    await M.reportAppBuild({}, { input: { v: 2 } }, withoutEmail);
    expect(appBuildService.report).toHaveBeenLastCalledWith({ v: 2 }, withoutEmail.user?.id);
    expect(() => M.reportAppBuild({}, { input: {} }, outsider)).toThrow('Access Denied');
  });

  it('iosWidgetSigning', () => {
    M.iosWidgetSigning({}, { app: 'VENUE' }, withEmail);
    expect(iosWidgetSigning).toHaveBeenLastCalledWith('VENUE', 'ops@duncit.com');
    M.iosWidgetSigning({}, { app: 'DUNCIT' }, withoutEmail);
    expect(iosWidgetSigning).toHaveBeenLastCalledWith('DUNCIT', withoutEmail.user?.id);
    expect(() => M.iosWidgetSigning({}, { app: 'DUNCIT' }, outsider)).toThrow('Access Denied');
  });

  it('generateIosSigning', () => {
    M.generateIosSigning({}, {}, withEmail);
    expect(generateIosSigning).toHaveBeenLastCalledWith('ops@duncit.com');
    M.generateIosSigning({}, {}, withoutEmail);
    expect(generateIosSigning).toHaveBeenLastCalledWith(withoutEmail.user?.id);
  });

  it('downloadIosSigningFile', () => {
    M.downloadIosSigningFile({}, { id: 's1', kind: 'P12' }, withEmail);
    expect(iosSigningFile).toHaveBeenLastCalledWith('s1', 'P12', 'ops@duncit.com');
    M.downloadIosSigningFile({}, { id: 's1', kind: 'P12' }, withoutEmail);
    expect(iosSigningFile).toHaveBeenLastCalledWith('s1', 'P12', withoutEmail.user?.id);
  });

  it('iosSigningBundle', () => {
    Q.iosSigningBundle({}, {}, withEmail);
    expect(iosSigningBundle).toHaveBeenLastCalledWith('ops@duncit.com');
    Q.iosSigningBundle({}, {}, withoutEmail);
    expect(iosSigningBundle).toHaveBeenLastCalledWith(withoutEmail.user?.id);
    expect(() => Q.iosSigningBundle({}, {}, outsider)).toThrow('Access Denied');
  });

  it('crmIosSigningBundle', () => {
    M.crmIosSigningBundle({}, {}, withEmail);
    expect(crmIosSigningBundle).toHaveBeenLastCalledWith('ops@duncit.com');
    M.crmIosSigningBundle({}, {}, withoutEmail);
    expect(crmIosSigningBundle).toHaveBeenLastCalledWith(withoutEmail.user?.id);
    expect(() => M.crmIosSigningBundle({}, {}, outsider)).toThrow('Access Denied');
  });

  it('appIosSigningBundle', () => {
    M.appIosSigningBundle({}, { app: 'VENUE' }, withEmail);
    expect(companionIosSigningBundle).toHaveBeenLastCalledWith('VENUE', 'ops@duncit.com');
    M.appIosSigningBundle({}, { app: 'CRM' }, withoutEmail);
    expect(companionIosSigningBundle).toHaveBeenLastCalledWith('CRM', withoutEmail.user?.id);
    expect(() => M.appIosSigningBundle({}, { app: 'VENUE' }, outsider)).toThrow('Access Denied');
  });

  it('appIosSigningBundle refuses the member app, whose workflow reads iosSigningBundle', () => {
    let thrown: unknown;
    try {
      M.appIosSigningBundle({}, { app: 'DUNCIT' }, withEmail);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toMatchObject({
      message: 'The member app signs with its own identity: read iosSigningBundle.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(companionIosSigningBundle).not.toHaveBeenCalled();
  });
});

describe('pushes and signing by application', () => {
  const M = appBuildResolvers.Mutation as Resolver;
  const Q = appBuildResolvers.Query as Resolver;
  const confirm = { app: 'CRM' as const, identifier: 'com.duncit.crm', version: '1.0.0', idempotency_key: 'k' };

  it('pass the rollout and the confirmation on', async () => {
    await M.pushAppBuildToPlayStore({}, { id: 'b1', track: 'PRODUCTION', rollout_pct: 20, confirm }, withEmail);
    expect(appBuildService.pushToPlayStore).toHaveBeenLastCalledWith('b1', 'PRODUCTION', withEmail.user, { rolloutPct: 20, confirm });
    await M.pushAppBuildToAppStore({}, { id: 'b1', track: 'APP_STORE', confirm }, withEmail);
    expect(appBuildService.pushToAppStore).toHaveBeenLastCalledWith('b1', 'APP_STORE', withEmail.user, confirm);
  });

  it('make the signing files of the application named, the member app’s otherwise', async () => {
    await M.generateIosSigning({}, { app: 'CRM' }, withEmail);
    expect(generateCompanionIosSigning).toHaveBeenCalledWith('CRM', 'ops@duncit.com');
    await M.generateIosSigning({}, { app: 'VENUE' }, withEmail);
    expect(generateCompanionIosSigning).toHaveBeenLastCalledWith('VENUE', 'ops@duncit.com');
    expect(generateIosSigning).not.toHaveBeenCalled();
    await M.generateIosSigning({}, {}, withEmail);
    expect(generateIosSigning).toHaveBeenCalledWith('ops@duncit.com');
    await expect((async () => M.generateIosSigning({}, { app: 'CRM' }, outsider))()).rejects.toThrow('Access Denied');
  });

  it('read one application’s settings, and delete as the person who asked', async () => {
    await Q.appBuildSettings({}, { app: 'CRM' }, withEmail);
    expect(appBuildService.settings).toHaveBeenLastCalledWith('CRM');
    await M.deleteAppBuild({}, { id: 'b1' }, withoutEmail);
    expect(appBuildService.remove).toHaveBeenLastCalledWith('b1', withoutEmail.user?.id);
  });
});

describe('storeListing.updateStoreListing', () => {
  const M = storeListingResolvers.Mutation as Resolver;

  it('saves as the email, else the id, and returns the public shape', async () => {
    (updateStoreListing as jest.Mock).mockResolvedValue({ saved: true });
    await expect(M.updateStoreListing({}, { input: { name: 'N' } }, withEmail)).resolves.toEqual({ pub: { saved: true } });
    expect(updateStoreListing).toHaveBeenLastCalledWith({ name: 'N' }, 'ops@duncit.com', 'DUNCIT', undefined);
    await M.updateStoreListing({}, { input: {}, app: 'CRM', platform: 'IOS' }, withoutEmail);
    expect(updateStoreListing).toHaveBeenLastCalledWith({}, withoutEmail.user?.id, 'CRM', 'IOS');
    await expect(M.updateStoreListing({}, { input: {} }, outsider)).rejects.toThrow('Access Denied');
    expect(pubStoreListing).toHaveBeenCalledTimes(2);
  });
});

describe('storeListing.publishStoreListing', () => {
  const M = storeListingResolvers.Mutation as Resolver;

  it('sends as the email, else the id, and refuses anyone outside Tech', async () => {
    const sent = { platform: 'ANDROID', app_details_sent: true, version_details_sent: true };
    (publishStoreListing as jest.Mock).mockResolvedValue(sent);
    await expect(M.publishStoreListing({}, { app: 'HOST', platform: 'ANDROID' }, withEmail)).resolves.toEqual(sent);
    expect(publishStoreListing).toHaveBeenLastCalledWith('HOST', 'ANDROID', 'ops@duncit.com');
    await M.publishStoreListing({}, { app: 'CRM', platform: 'IOS' }, withoutEmail);
    expect(publishStoreListing).toHaveBeenLastCalledWith('CRM', 'IOS', withoutEmail.user?.id);
    expect(() => M.publishStoreListing({}, { app: 'HOST', platform: 'ANDROID' }, outsider)).toThrow('Access Denied');
    expect(publishStoreListing).toHaveBeenCalledTimes(2);
  });
});

describe('storeListing.syncStoreAssets and storeAssetPlan', () => {
  const M = storeListingResolvers.Mutation as Resolver;
  const Q = storeListingResolvers.Query as Resolver;

  it('syncs as the email, else the id, and refuses anyone outside Tech', async () => {
    const done = { items: [], send_error: null };
    (syncStoreAssets as jest.Mock).mockResolvedValue(done);
    await expect(M.syncStoreAssets({}, { app: 'CRM', platform: 'IOS', send: true }, withEmail)).resolves.toEqual(done);
    expect(syncStoreAssets).toHaveBeenLastCalledWith('CRM', 'IOS', true, 'ops@duncit.com');
    await M.syncStoreAssets({}, { app: 'HOST', platform: 'ANDROID', send: false }, withoutEmail);
    expect(syncStoreAssets).toHaveBeenLastCalledWith('HOST', 'ANDROID', false, withoutEmail.user?.id);
    expect(() => M.syncStoreAssets({}, { app: 'CRM', platform: 'IOS', send: true }, outsider)).toThrow('Access Denied');
    expect(syncStoreAssets).toHaveBeenCalledTimes(2);
  });

  it('reads the plan for one app and platform and refuses anyone outside Tech', async () => {
    (storeAssetPlan as jest.Mock).mockResolvedValue([{ field: 'android_icon' }]);
    await expect(Q.storeAssetPlan({}, { app: 'HOST', platform: 'ANDROID' }, withEmail)).resolves.toEqual([{ field: 'android_icon' }]);
    expect(storeAssetPlan).toHaveBeenLastCalledWith('HOST', 'ANDROID');
    expect(() => Q.storeAssetPlan({}, { app: 'HOST', platform: 'ANDROID' }, outsider)).toThrow('Access Denied');
    expect(storeAssetPlan).toHaveBeenCalledTimes(1);
  });
});

describe('the store listing is read for one application, the member app’s for a client that names none', () => {
  const Q = storeListingResolvers.Query as Resolver;

  it('storeListing', async () => {
    (getStoreListing as jest.Mock).mockResolvedValue({ name: 'L' });
    await expect(Q.storeListing({}, {}, withEmail)).resolves.toEqual({ pub: { name: 'L' } });
    expect(getStoreListing).toHaveBeenLastCalledWith('DUNCIT', undefined);
    await Q.storeListing({}, { app: 'CRM', platform: 'ANDROID' }, withEmail);
    expect(getStoreListing).toHaveBeenLastCalledWith('CRM', 'ANDROID');
    await expect(Q.storeListing({}, { app: 'CRM', platform: 'ANDROID' }, outsider)).rejects.toThrow('Access Denied');
    expect(getStoreListing).toHaveBeenCalledTimes(2);
  });

  it('appStoreCategories', () => {
    Q.appStoreCategories({}, {}, withEmail);
    expect(appStoreCategories).toHaveBeenLastCalledWith('DUNCIT');
    Q.appStoreCategories({}, { app: 'CRM' }, withEmail);
    expect(appStoreCategories).toHaveBeenLastCalledWith('CRM');
    expect(() => Q.appStoreCategories({}, { app: 'CRM' }, outsider)).toThrow('Access Denied');
    expect(appStoreCategories).toHaveBeenCalledTimes(2);
  });
});

describe('store releases are read and submitted for one application, the member app’s for a client that names none', () => {
  const Q = storeReleaseResolvers.Query as Resolver;
  const M = storeReleaseResolvers.Mutation as Resolver;

  it('storeReleases', () => {
    Q.storeReleases({}, { store: 'APP_STORE' }, withEmail);
    expect(storeReleases).toHaveBeenLastCalledWith('APP_STORE', 'DUNCIT');
    Q.storeReleases({}, { store: 'GOOGLE_PLAY', app: 'CRM' }, withEmail);
    expect(storeReleases).toHaveBeenLastCalledWith('GOOGLE_PLAY', 'CRM');
    expect(() => Q.storeReleases({}, { store: 'APP_STORE' }, outsider)).toThrow('Access Denied');
  });

  it('storeReleaseSettings', async () => {
    (getStoreReleaseSettings as jest.Mock).mockResolvedValue({ reminder_hours: 24 });
    await expect(Q.storeReleaseSettings({}, {}, withEmail)).resolves.toEqual({ pub: { reminder_hours: 24 } });
    expect(getStoreReleaseSettings).toHaveBeenLastCalledWith('DUNCIT');
    await Q.storeReleaseSettings({}, { app: 'CRM' }, withEmail);
    expect(getStoreReleaseSettings).toHaveBeenLastCalledWith('CRM');
    await expect(Q.storeReleaseSettings({}, {}, outsider)).rejects.toThrow('Access Denied');
  });

  it('submitLatestBuildToStore passes the confirmation on, and never runs for an outsider', () => {
    const confirm = { app: 'CRM' as const, identifier: 'com.duncit.crm', version: '1.0.0', idempotency_key: 'k' };
    M.submitLatestBuildToStore({}, { store: 'APP_STORE' }, withEmail);
    expect(submitLatestBuild).toHaveBeenLastCalledWith('APP_STORE', withEmail.user, 'DUNCIT', undefined);
    M.submitLatestBuildToStore({}, { store: 'GOOGLE_PLAY', app: 'CRM', confirm }, withEmail);
    expect(submitLatestBuild).toHaveBeenLastCalledWith('GOOGLE_PLAY', withEmail.user, 'CRM', confirm);
    expect(() => M.submitLatestBuildToStore({}, { store: 'APP_STORE' }, outsider)).toThrow('Access Denied');
    expect(submitLatestBuild).toHaveBeenCalledTimes(2);
  });
});

describe('storeRelease.updateStoreReleaseSettings', () => {
  const M = storeReleaseResolvers.Mutation as Resolver;

  it('saves as the email, else the id, and returns the public shape', async () => {
    (updateStoreReleaseSettings as jest.Mock).mockResolvedValue({ saved: true });
    await expect(M.updateStoreReleaseSettings({}, { input: { reminder_hours: 24 } }, withEmail)).resolves.toEqual({ pub: { saved: true } });
    expect(updateStoreReleaseSettings).toHaveBeenLastCalledWith({ reminder_hours: 24 }, 'ops@duncit.com', 'DUNCIT');
    await M.updateStoreReleaseSettings({}, { input: {}, app: 'CRM' }, withoutEmail);
    expect(updateStoreReleaseSettings).toHaveBeenLastCalledWith({}, withoutEmail.user?.id, 'CRM');
    await expect(M.updateStoreReleaseSettings({}, { input: {} }, outsider)).rejects.toThrow('Access Denied');
    expect(pubSettings).toHaveBeenCalledTimes(2);
  });
});
