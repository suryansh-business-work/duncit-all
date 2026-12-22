/**
 * The release dialog's checks, and the split they rest on: each app's listing,
 * builds and releases read only its own records. Real database; the stores, the
 * environment values and the artifact on disk are mocked.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('../../mobileApp.visibility', () => ({ readPublicVisibility: jest.fn() }));
jest.mock('@modules/platform/appBuild/releaseGuards', () => ({
  ...jest.requireActual('@modules/platform/appBuild/releaseGuards'),
  storedArtifactPath: jest.fn(),
}));
jest.mock('../../installs/storePresence', () => ({ storePresence: jest.fn() }));
// The store checklist has its own tests; here the dialog's own checks are under test.
jest.mock('../../storeChecklist', () => ({ checklistPolicyItems: jest.fn(async () => []) }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { AppBuildModel } from '@modules/platform/appBuild/appBuild.model';
import { IosSigningModel } from '@modules/platform/appBuild/iosSigning.model';
import { storedArtifactPath } from '@modules/platform/appBuild/releaseGuards';
import { StoreListingModel } from '@modules/platform/appBuild/storeListing.model';
import { getStoreListing, updateStoreListing } from '@modules/platform/appBuild/storeListing.service';
import { MobileAppStateModel } from '../../mobileApp.model';
import { readPublicVisibility } from '../../mobileApp.visibility';
import { storePresence } from '../../installs/storePresence';
import { latestReleasePreflight, releasePreflight, TESTING_OPTIONAL_IOS, TESTING_OPTIONAL_PLAY } from '../../preflight';
import { acquireReleaseLock } from '../../releaseLock';

const VALUES: Record<string, string> = {
  GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile',
  GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm',
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{"client_email":"sa@x"}',
  APP_STORE_CONNECT_BUNDLE_ID: 'com.duncit.mobile',
  APP_STORE_CONNECT_CRM_BUNDLE_ID: 'com.duncit.crm',
  APP_STORE_CONNECT_ISSUER_ID: 'i',
  APP_STORE_CONNECT_KEY_ID: 'k',
  APP_STORE_CONNECT_PRIVATE_KEY: 'p',
};
const env = (over: Record<string, string> = {}) =>
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => ({ ...VALUES, ...over })[key] ?? '');

let counter = 0;
const build = (over: Record<string, unknown> = {}) => {
  counter += 1;
  return AppBuildModel.create({
    build_no: `DUN-BLD-${counter}`,
    platform: 'ANDROID',
    app: 'DUNCIT',
    status: 'SUCCESS',
    app_env: 'PRODUCTION',
    version: '1.2.0',
    build_number: '45',
    bundle_id: 'com.duncit.mobile',
    signing_fingerprint: 'AA:BB',
    artifacts: [{ kind: 'AAB', name: 'a.aab', url: 'https://x/a.aab', file_id: `f${counter}` }],
    ...over,
  });
};
const statuses = (checks: { key: string; status: string }[]) => Object.fromEntries(checks.map((c) => [c.key, c.status]));
const detailOf = (checks: { key: string; detail: string }[], key: string) => checks.find((c) => c.key === key)?.detail;

const PLAY_LISTING = {
  name: 'Duncit', short_description: 's', description: 'd', contact_email: 'a@b.com', whats_new: 'Fixes',
  android_phone_screenshots: ['https://1', 'https://2'], android_feature_graphic: 'https://f', android_icon: 'https://i',
};
const APPLE_LISTING = {
  name: 'Duncit CRM', description: 'd', privacy_policy_url: 'https://p', support_url: 'https://s', copyright: '2026 Duncit', primary_category: 'BUSINESS',
  contact_email: 'a@b.com', contact_phone: '+911234567890', review_first_name: 'A', review_last_name: 'B', iphone_screenshots: ['https://crm/1'], demo_account_required: false,
};
const confirmedCrm = (platform: 'ANDROID' | 'IOS') =>
  MobileAppStateModel.create({
    app: 'CRM', platform, organizations: [{ organization_id: 'LC0123abcd', name: 'Duncit' }, { organization_id: 'C0123wxyz' }],
    enrollment_status: 'CONFIRMED', distribution_status: 'CONFIRMED', confirmed_at: new Date(), confirmed_by: 'ops',
  });

beforeEach(() => {
  env();
  (storedArtifactPath as jest.Mock).mockResolvedValue('/store/a.aab');
  (readPublicVisibility as jest.Mock).mockResolvedValue({ visible: 'NO', detail: '' });
  (storePresence as jest.Mock).mockResolvedValue({ live: [], testing: [] });
});

describe('releasePreflight', () => {
  it('passes a complete member release and shows exactly what would be sent', async () => {
    await updateStoreListing(PLAY_LISTING, 'ops', 'DUNCIT', 'ANDROID');
    const doc = await build({ play_releases: [{ track: 'INTERNAL', status: 'RELEASED', started_at: new Date() }] });
    const preflight = await releasePreflight(doc.id, 'PLAY_PRODUCTION');
    expect(preflight).toMatchObject({
      app: 'DUNCIT', app_name: 'Duncit', identifier: 'com.duncit.mobile', store: 'GOOGLE_PLAY', version: '1.2.0', build_number: '45', app_env: 'PRODUCTION',
      distribution: 'PUBLIC', organizations: [], signing_identity: 'AA:BB', release_notes: 'Fixes', production: true, staged_rollout: true, can_release: true,
    });
    expect(new Set(preflight.checks.map((c) => c.status))).toEqual(new Set(['PASS']));
  });

  it('warns, without blocking, about what a person should see but a store does not need', async () => {
    await updateStoreListing({ ...PLAY_LISTING, whats_new: '' }, 'ops', 'DUNCIT', 'ANDROID');
    const doc = await build({ signing_fingerprint: '', build_number: '' });
    const preflight = await releasePreflight(doc.id, 'PLAY_PRODUCTION');
    expect(statuses(preflight.checks)).toMatchObject({ signing: 'WARN', version: 'WARN', notes: 'WARN', testing: 'WARN', conflict: 'PASS' });
    expect(preflight.can_release).toBe(true);
  });

  it('makes testers optional once Play already has a production release of the app', async () => {
    await updateStoreListing(PLAY_LISTING, 'ops', 'DUNCIT', 'ANDROID');
    (storePresence as jest.Mock).mockResolvedValue({ live: [{ version: '1.1.0' }], testing: [] });
    const preflight = await releasePreflight((await build()).id, 'PLAY_PRODUCTION');
    expect(preflight.checks.find((c) => c.key === 'testing')).toEqual({ key: 'testing', status: 'PASS', detail: TESTING_OPTIONAL_PLAY });
    expect(storePresence).toHaveBeenCalledWith('DUNCIT', 'ANDROID');
  });

  it('never asks Play when the build already went to testers', async () => {
    const doc = await build({ play_releases: [{ track: 'INTERNAL', status: 'RELEASED', started_at: new Date() }] });
    expect(detailOf((await releasePreflight(doc.id, 'PLAY_PRODUCTION')).checks, 'testing')).toBe('');
    expect(storePresence).not.toHaveBeenCalled();
  });

  it('asks less of a testing push: no listing, no release notes, no earlier testing', async () => {
    const preflight = await releasePreflight((await build()).id, 'PLAY_CLOSED');
    expect(preflight.checks.map((c) => c.key)).toEqual(['build', 'environment', 'identity', 'distribution', 'artifact', 'version', 'credentials', 'signing', 'conflict']);
    expect(preflight).toMatchObject({ production: false, staged_rollout: false, can_release: true });
  });

  it('blocks everything a store or a rule would refuse, naming each', async () => {
    env({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '' });
    (storedArtifactPath as jest.Mock).mockRejectedValueOnce(new Error('This build’s AAB is no longer in the build store.'));
    const doc = await build({ status: 'FAILED', app_env: 'STAGING', version: 'next', bundle_id: 'com.duncit.crm' });
    const preflight = await releasePreflight(doc.id, 'PLAY_PRODUCTION');
    expect(statuses(preflight.checks)).toMatchObject({
      build: 'BLOCK', environment: 'BLOCK', identity: 'BLOCK', artifact: 'BLOCK', version: 'BLOCK', credentials: 'BLOCK', listing: 'BLOCK',
    });
    expect(detailOf(preflight.checks, 'listing')).toContain('feature graphic');
    expect(preflight.can_release).toBe(false);
  });

  it('blocks a build of the other platform, and reads an unusual artifact failure', async () => {
    (storedArtifactPath as jest.Mock).mockRejectedValueOnce('gone');
    const preflight = await releasePreflight((await build()).id, 'APP_REVIEW');
    expect(detailOf(preflight.checks, 'build')).toBe('This is not a build for App Store Connect.');
    expect(detailOf(preflight.checks, 'artifact')).toBe('gone');
  });

  it('refuses a build that no longer exists', async () => {
    await expect(releasePreflight('6b0d8066659e587f5f939c0d', 'PLAY_INTERNAL')).rejects.toThrow('no longer exists');
  });

  it('blocks while a release of the same application is running, or this build is already being pushed', async () => {
    const doc = await build();
    await acquireReleaseLock('DUNCIT', 'ANDROID', 'x', 60_000);
    expect(detailOf((await releasePreflight(doc.id, 'PLAY_PRODUCTION')).checks, 'conflict')).toContain('still processing');
    expect(statuses((await releasePreflight(doc.id, 'PLAY_INTERNAL')).checks).conflict).toBe('PASS');
    const busy = await build({ play_releases: [{ track: 'INTERNAL', status: 'PUSHING', started_at: new Date() }] });
    expect(detailOf((await releasePreflight(busy.id, 'PLAY_INTERNAL')).checks, 'conflict')).toBe('This build is already being pushed.');
  });
});

describe('Duncit CRM', () => {
  const crmIos = (over: Record<string, unknown> = {}) =>
    build({ app: 'CRM', platform: 'IOS', bundle_id: 'com.duncit.crm', signing_fingerprint: '', artifacts: [{ kind: 'IPA', name: 'a.ipa', url: 'https://x', file_id: 'i' }], ...over });
  const signing = (over: Record<string, unknown> = {}) =>
    IosSigningModel.create({
      app: 'CRM', bundle_id: 'com.duncit.crm', team_id: 'T', certificate_id: 'c', certificate_serial: 'SER', certificate_base64: 'x', private_key_pem: 'k',
      profile_id: 'p', profile_uuid: 'u', profile_name: 'CRM profile', profile_base64: 'b', expires_at: new Date(Date.now() + 86_400_000), ...over,
    });

  it('releases as a custom app: its organizations, its own listing, no iPad screenshots asked for', async () => {
    await confirmedCrm('IOS');
    await updateStoreListing(APPLE_LISTING, 'ops', 'CRM', 'IOS');
    await signing();
    const doc = await crmIos({ app_store_releases: [{ track: 'TESTFLIGHT', status: 'RELEASED', started_at: new Date(), heartbeat_at: new Date() }] });
    const preflight = await releasePreflight(doc.id, 'APP_REVIEW');
    expect(preflight).toMatchObject({
      app: 'CRM', app_name: 'Duncit CRM', identifier: 'com.duncit.crm', store: 'APP_STORE', distribution: 'APPLE_CUSTOM_APP',
      organizations: ['Duncit (LC0123abcd)', 'C0123wxyz'], signing_identity: 'SER · CRM profile', staged_rollout: false, can_release: true,
    });
  });

  it('is blocked from production without its private setup', async () => {
    const preflight = await releasePreflight((await crmIos()).id, 'APP_REVIEW');
    expect(statuses(preflight.checks)).toMatchObject({ distribution: 'BLOCK', signing: 'WARN', testing: 'PASS' });
    expect(detailOf(preflight.checks, 'testing')).toBe(TESTING_OPTIONAL_IOS);
    expect(storePresence).not.toHaveBeenCalled();
    expect(preflight.can_release).toBe(false);
  });

  it('blocks a build signed for another bundle ID, with an expired certificate, or with no build number', async () => {
    await signing({ bundle_id: 'com.other' });
    expect(detailOf((await releasePreflight((await crmIos()).id, 'TESTFLIGHT')).checks, 'signing')).toBe('Signed for com.other, not com.duncit.crm.');
    await IosSigningModel.deleteMany({});
    await signing({ expires_at: new Date(Date.now() - 1000) });
    expect(detailOf((await releasePreflight((await crmIos()).id, 'TESTFLIGHT')).checks, 'signing')).toContain('has expired');
    await IosSigningModel.deleteMany({});
    await signing({ expires_at: null });
    const noNumber = await releasePreflight((await crmIos({ build_number: '' })).id, 'TESTFLIGHT');
    expect(statuses(noNumber.checks)).toMatchObject({ version: 'BLOCK', signing: 'PASS' });
  });

  it('is told apart by its own App Store Connect bundle ID', async () => {
    env({ APP_STORE_CONNECT_CRM_BUNDLE_ID: '' });
    const preflight = await releasePreflight((await crmIos()).id, 'TESTFLIGHT');
    expect(detailOf(preflight.checks, 'credentials')).toContain('App Store Connect is not connected for Duncit CRM');
  });
});

describe('the newest releasable build', () => {
  it('is always the application’s own, however new the other’s is', async () => {
    const member = await build({ build_no: 'DUN-BLD-OLD', created_at: new Date('2026-01-01') });
    const crm = await build({ app: 'CRM', bundle_id: 'com.duncit.crm', build_no: 'DUN-BLD-CRM', created_at: new Date('2026-06-01') });
    expect((await latestReleasePreflight('DUNCIT', 'GOOGLE_PLAY')).build_id).toBe(member.id);
    expect((await latestReleasePreflight('CRM', 'GOOGLE_PLAY')).build_id).toBe(crm.id);
    await expect(latestReleasePreflight('CRM', 'APP_STORE')).rejects.toThrow('no successful production IOS build');
  });

  it('is an iOS build sent to App Review on the App Store', async () => {
    await build({ platform: 'IOS', artifacts: [{ kind: 'IPA', name: 'a.ipa', url: 'u', file_id: 'i' }] });
    expect((await latestReleasePreflight('DUNCIT', 'APP_STORE')).target).toBe('APP_REVIEW');
  });
});

describe('store listings', () => {
  it('start as a copy of the member app’s one listing, then live on their own', async () => {
    await updateStoreListing({ name: 'Duncit', description: 'Public copy', website_screenshots: ['https://web/1'] }, 'ops');
    const ios = await getStoreListing('DUNCIT', 'IOS');
    const android = await getStoreListing('DUNCIT', 'ANDROID');
    expect([ios.name, android.description, ios.app, android.platform]).toEqual(['Duncit', 'Public copy', 'DUNCIT', 'ANDROID']);
    await updateStoreListing({ name: 'Duncit iOS' }, 'ops', 'DUNCIT', 'IOS');
    expect((await getStoreListing('DUNCIT', 'ANDROID')).name).toBe('Duncit');
    expect((await getStoreListing('DUNCIT', 'IOS')).name).toBe('Duncit iOS');
  });

  it('still reach both stores when an older client saves without a platform', async () => {
    await getStoreListing('DUNCIT', 'IOS');
    await getStoreListing('DUNCIT', 'ANDROID');
    await updateStoreListing({ whats_new: 'Both' }, 'ops');
    const notes = await StoreListingModel.find({}).distinct('whats_new');
    expect(notes).toEqual(['Both']);
  });

  it('are blank for Duncit CRM, which always names its platform', async () => {
    await updateStoreListing({ name: 'Duncit', description: 'Public copy' }, 'ops');
    expect(await getStoreListing('CRM', 'ANDROID')).toMatchObject({ name: '', description: '', app: 'CRM', platform: 'ANDROID' });
    await expect(getStoreListing('CRM')).rejects.toThrow('Name the platform');
  });

  it('refuse the other application’s images and description, both ways, and website screens on Duncit CRM', async () => {
    await updateStoreListing({ description: 'Public copy', iphone_screenshots: ['https://duncit/1'], android_icon: 'https://duncit/icon' }, 'ops', 'DUNCIT', 'IOS');
    await expect(updateStoreListing({ iphone_screenshots: ['https://duncit/1'] }, 'ops', 'CRM', 'IOS')).rejects.toThrow('An image here belongs to the Duncit listing');
    await expect(updateStoreListing({ description: 'Public copy' }, 'ops', 'CRM', 'ANDROID')).rejects.toThrow('This description is the Duncit listing');
    await expect(updateStoreListing({ website_screenshots: ['https://w/1'] }, 'ops', 'CRM', 'IOS')).rejects.toThrow('has no website screens');
    await updateStoreListing({ description: 'Internal copy', android_icon: 'https://crm/icon' }, 'ops', 'CRM', 'ANDROID');
    await expect(updateStoreListing({ android_icon: 'https://crm/icon' }, 'ops', 'DUNCIT', 'ANDROID')).rejects.toThrow('belongs to the Duncit CRM listing');
    expect((await getStoreListing('DUNCIT', 'ANDROID')).android_icon).toBe('');
  });
});
