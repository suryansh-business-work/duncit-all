/**
 * Venue Studio, the third application, against a real database: it is listed
 * with its own identity, reads its own store keys, may never ship another app's
 * artifact, and keeps its own listing, release settings and rejection keys.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/platform/envEntry/envEntry.connection', () => ({ googlePlayConnection: jest.fn(), appStoreConnectConnection: jest.fn() }));
jest.mock('../../mobileApp.visibility', () => ({ readPublicVisibility: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { AppBuildModel } from '@modules/platform/appBuild/appBuild.model';
import { getStoreListing } from '@modules/platform/appBuild/storeListing.service';
import { storeReleaseSettingsKey } from '@modules/platform/appBuild/storeRelease.model';
import { mobileAppConfig } from '../../mobileApp.config';
import { mobileApp, mobileApps } from '../../mobileApp.service';
import { mobileOwnershipReport } from '../../ownership';
import { assertReleasePolicy, policyChecks } from '../../releasePolicy';

const VALUES: Record<string, string> = {
  GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile',
  GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm',
  GOOGLE_PLAY_VENUE_PACKAGE_NAME: 'com.duncit.venuestudio',
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{"member":1}',
  APP_STORE_CONNECT_BUNDLE_ID: 'com.duncit.mobile',
  APP_STORE_CONNECT_CRM_BUNDLE_ID: 'com.duncit.crm',
  APP_STORE_CONNECT_VENUE_BUNDLE_ID: 'com.duncit.venuestudio',
  APP_STORE_CONNECT_ISSUER_ID: 'i',
  APP_STORE_CONNECT_KEY_ID: 'k',
  APP_STORE_CONNECT_PRIVATE_KEY: 'p',
};
const env = (over: Record<string, string> = {}) =>
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => ({ ...VALUES, ...over })[key] ?? '');

beforeEach(() => env());

describe('Venue Studio in the application list', () => {
  it('is listed third, before the other studio apps, as a public, phone-only app with staged rollout', async () => {
    const apps = await mobileApps();
    expect(apps.map((a) => a.app)).toEqual(['DUNCIT', 'CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG']);
    const venue = apps[2];
    expect(venue).toMatchObject({ app: 'VENUE', name: 'Venue Studio', audience: 'PUBLIC', slug: 'venue-studio', staged_rollout: true, supports_tablet: false });
    expect(venue.android).toMatchObject({ identifier: 'com.duncit.venuestudio', distribution: 'PUBLIC', distribution_state: 'NOT_REQUIRED', store_configured: true, shared_account: true });
    expect(venue.ios).toMatchObject({ identifier: 'com.duncit.venuestudio', distribution: 'PUBLIC', shared_account: true });
  });

  it('uses its own Play service account when one is set', async () => {
    env({ GOOGLE_PLAY_VENUE_SERVICE_ACCOUNT_JSON: '{"venue":1}' });
    expect((await mobileApp('VENUE')).android).toMatchObject({ store_configured: true, shared_account: false });
  });

  it('shows only its own newest build', async () => {
    await AppBuildModel.create({ build_no: 'V-1', platform: 'ANDROID', app: 'VENUE', status: 'SUCCESS', app_env: 'PRODUCTION', version: '1.0.0', build_number: '7', bundle_id: 'com.duncit.venuestudio' });
    await AppBuildModel.create({ build_no: 'C-1', platform: 'ANDROID', app: 'CRM', status: 'SUCCESS', app_env: 'PRODUCTION', version: '9.0.0', build_number: '8', bundle_id: 'com.duncit.crm' });
    expect((await mobileApp('VENUE')).android.latest_build).toMatchObject({ version: '1.0.0' });
  });
});

describe('Venue Studio settings', () => {
  it('reads its own store keys and asks for no organization', async () => {
    const items = await mobileAppConfig('VENUE');
    const keys = items.map((item) => item.key);
    expect(keys).toEqual(expect.arrayContaining(['GOOGLE_PLAY_VENUE_PACKAGE_NAME', 'GOOGLE_PLAY_VENUE_SERVICE_ACCOUNT_JSON', 'APP_STORE_CONNECT_VENUE_BUNDLE_ID']));
    expect(keys).not.toContain('GOOGLE_PLAY_CRM_PACKAGE_NAME');
    expect(items.some((item) => item.kind === 'ORGANIZATION')).toBe(false);
  });

  it('keeps its release settings under its own key', () => {
    expect(storeReleaseSettingsKey('VENUE')).toBe(`${storeReleaseSettingsKey('DUNCIT')}:VENUE`);
  });

  it('has one listing per platform, starting blank', async () => {
    await expect(getStoreListing('VENUE')).rejects.toThrow('Name the platform: Venue Studio has one listing for Android and one for iOS.');
    const listing = await getStoreListing('VENUE', 'IOS');
    expect(listing).toMatchObject({ app: 'VENUE', platform: 'IOS' });
  });
});

describe('Venue Studio release identity', () => {
  it('lets its own artifact out', async () => {
    const [identity] = await policyChecks({ app: 'VENUE', bundle_id: 'com.duncit.venuestudio' }, 'PLAY_PRODUCTION');
    expect(identity).toEqual({ key: 'identity', status: 'PASS', detail: 'com.duncit.venuestudio' });
  });

  it('refuses the member app’s or the CRM’s artifact', async () => {
    await expect(assertReleasePolicy({ app: 'VENUE', bundle_id: 'com.duncit.crm' }, 'PLAY_PRODUCTION')).rejects.toThrow('Venue Studio is released as com.duncit.venuestudio');
    await expect(assertReleasePolicy({ app: 'DUNCIT', bundle_id: 'com.duncit.venuestudio' }, 'PLAY_PRODUCTION')).rejects.toThrow('This build is com.duncit.venuestudio');
  });

  it('blocks a Venue Studio build that names no identifier', async () => {
    const [identity] = await policyChecks({ app: 'VENUE', bundle_id: '' }, 'APP_REVIEW');
    expect(identity.status).toBe('BLOCK');
  });

  it('blocks when Venue Studio is set to the CRM’s identifier', async () => {
    env({ GOOGLE_PLAY_VENUE_PACKAGE_NAME: 'com.duncit.crm' });
    const [identity] = await policyChecks({ app: 'VENUE', bundle_id: 'com.duncit.crm' }, 'PLAY_PRODUCTION');
    expect(identity.status).toBe('BLOCK');
  });
});

describe('ownership with three applications', () => {
  it('flags a Venue Studio row carrying another app’s identifier', async () => {
    await AppBuildModel.create({ build_no: 'V-2', platform: 'ANDROID', app: 'VENUE', status: 'SUCCESS', app_env: 'PRODUCTION', version: '1.0.0', build_number: '9', bundle_id: 'com.duncit.mobile' });
    await AppBuildModel.create({ build_no: 'V-3', platform: 'ANDROID', app: 'VENUE', status: 'SUCCESS', app_env: 'PRODUCTION', version: '1.0.0', build_number: '10', bundle_id: 'com.duncit.venuestudio' });
    expect(await mobileOwnershipReport()).toMatchObject({ mismatched_builds: 1 });
  });
});

describe('the other studio apps', () => {
  it('read their own store keys, the shared App Store key and the runtime sections Venue Studio reads', async () => {
    const host = await mobileAppConfig('HOST');
    const store = host.filter((item) => item.kind === 'STORE_CREDENTIAL').map((item) => item.key);
    expect(store).toEqual(
      expect.arrayContaining([
        'GOOGLE_PLAY_HOST_PACKAGE_NAME',
        'GOOGLE_PLAY_HOST_SERVICE_ACCOUNT_JSON',
        'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON',
        'APP_STORE_CONNECT_HOST_BUNDLE_ID',
        'APP_STORE_CONNECT_ISSUER_ID',
      ])
    );
    expect(store).not.toContain('GOOGLE_PLAY_VENUE_PACKAGE_NAME');
    const runtime = (items: typeof host) => items.filter((item) => item.kind === 'RUNTIME').map((item) => item.key);
    expect(runtime(host)).toEqual(runtime(await mobileAppConfig('VENUE')));
    expect(runtime(await mobileAppConfig('GIG'))).toEqual(['GOOGLE_OAUTH', 'APPLE_SIGNIN', 'MSG91', 'GOOGLE_MAPS', 'RAZORPAY']);
  });

  it('flag a Host Studio row carrying Venue Studio’s identifier', async () => {
    env({ GOOGLE_PLAY_HOST_PACKAGE_NAME: 'com.duncit.hoststudio' });
    await AppBuildModel.create({ build_no: 'H-1', platform: 'ANDROID', app: 'HOST', status: 'SUCCESS', app_env: 'PRODUCTION', version: '1.0.0', build_number: '1', bundle_id: 'com.duncit.venuestudio' });
    await AppBuildModel.create({ build_no: 'H-2', platform: 'ANDROID', app: 'HOST', status: 'SUCCESS', app_env: 'PRODUCTION', version: '1.0.0', build_number: '2', bundle_id: 'com.duncit.hoststudio' });
    expect(await mobileOwnershipReport()).toMatchObject({ mismatched_builds: 1 });
  });
});
