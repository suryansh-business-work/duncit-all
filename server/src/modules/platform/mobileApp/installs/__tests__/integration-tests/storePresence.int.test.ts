/**
 * What each store hands out right now, read from the stores (mocked here) and
 * matched to our own builds in the database: the live version(s), and what
 * testers have that is not live.
 */
jest.mock('@modules/platform/appBuild/playRelease.service', () => ({ playStoreSettings: jest.fn(), requirePlayConfig: jest.fn() }));
jest.mock('@modules/platform/appBuild/storeRelease.play', () => ({ listPlayReleases: jest.fn() }));
jest.mock('@modules/platform/appBuild/storeRelease.apple', () => ({ listAppleReleases: jest.fn() }));
jest.mock('@modules/platform/appBuild/iosSigning.service', () => ({ readAscConfig: jest.fn() }));
jest.mock('../../../testflight', () => ({ testFlight: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));

import { logs } from '@observability/log';
import { AppBuildModel } from '@modules/platform/appBuild/appBuild.model';
import { readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { playStoreSettings, requirePlayConfig } from '@modules/platform/appBuild/playRelease.service';
import { listAppleReleases } from '@modules/platform/appBuild/storeRelease.apple';
import { listPlayReleases } from '@modules/platform/appBuild/storeRelease.play';
import { testFlight } from '../../../testflight';
import { liveVersionOf, storePresence } from '../../storePresence';

const play = (track: string, status: string, version: string, build_number: string, rollout_pct: number | null = null) => ({
  id: `${track}-${build_number}`, store: 'GOOGLE_PLAY', version, build_number, state: '', status, track, review_state: '',
  created_at: null, submitted_at: null, rollout_pct, store_ref: version,
});
const apple = (version: string, build_number: string, status = 'LIVE') => ({ ...play('', status, version, build_number), store: 'APP_STORE' });
const flight = (version: string, build_number: string, over: Record<string, unknown> = {}) => ({
  id: build_number, version, build_number, processing_state: 'VALID', internal_state: '', external_state: '', expired: false, uploaded_at: null, expires_at: null, ...over,
});

let counter = 0;
const ourBuild = (platform: 'ANDROID' | 'IOS', build_number: string, version: string, app = 'DUNCIT') => {
  counter += 1;
  return AppBuildModel.create({ build_no: `DUN-BLD-${counter}`, platform, app, status: 'SUCCESS', app_env: 'PRODUCTION', version, build_number });
};

beforeEach(() => {
  (playStoreSettings as jest.Mock).mockResolvedValue({ configured: true, packageName: 'com.duncit.mobile' });
  (requirePlayConfig as jest.Mock).mockResolvedValue({ packageName: 'com.duncit.mobile' });
  (readAscConfig as jest.Mock).mockResolvedValue({ bundleId: 'com.duncit.mobile' });
  (testFlight as jest.Mock).mockResolvedValue({ builds: [], error: '' });
});

describe('Google Play', () => {
  it('reads production as live and the testing tracks as testers, matched to our builds', async () => {
    const live = await ourBuild('ANDROID', '211631557', '1.87.1575');
    (listPlayReleases as jest.Mock).mockResolvedValue({
      rows: [
        play('production', 'LIVE', '211631557 (1.87.1575)', '211631557'),
        play('production', 'ROLLING_OUT', '211631573 (1.87.1591)', '211631573, 211631574', 20),
        play('internal', 'TESTING', '1.0.0', '3'),
        play('beta', 'ROLLING_OUT', '211631573 (1.87.1591)', '211631573'),
        play('alpha', 'PREPARING', '5 (1.0.2)', '5'),
        play('production', 'HALTED', '4 (1.0.1)', '4'),
      ],
    });
    const presence = await storePresence('DUNCIT', 'ANDROID', true);
    expect(presence).toMatchObject({
      app: 'DUNCIT', platform: 'ANDROID', configured: true, error: '', live_version: '1.87.1575',
      store_url: 'https://play.google.com/store/apps/details?id=com.duncit.mobile',
    });
    expect(presence.live).toEqual([
      { version: '1.87.1575', build_number: '211631557', track: 'production', rollout_pct: null, build_no: live.build_no },
      { version: '1.87.1591', build_number: '211631573', track: 'production', rollout_pct: 20, build_no: '' },
    ]);
    // The beta build is the one rolling out, so it is live, not with testers.
    expect(presence.testing).toEqual([{ version: '1.0.0', build_number: '3', track: 'internal', rollout_pct: null, build_no: '' }]);
  });

  it('is not configured without a service account and package name', async () => {
    (playStoreSettings as jest.Mock).mockResolvedValue({ configured: false, packageName: '' });
    expect(await storePresence('CRM', 'ANDROID', true)).toMatchObject({ configured: false, live: [], testing: [], live_version: null, store_url: '' });
  });

  it('answers a store it cannot read with its error, logged, and asks again next time', async () => {
    (listPlayReleases as jest.Mock).mockRejectedValueOnce(new Error('401 from Play')).mockResolvedValueOnce({ rows: [] });
    expect(await storePresence('VENUE', 'ANDROID')).toMatchObject({ configured: true, error: '401 from Play', live: [], live_version: null });
    expect(logs.server.error).toHaveBeenCalledWith('mobileApp', 'storePresence', expect.objectContaining({ app: 'VENUE', platform: 'ANDROID' }));
    expect(await storePresence('VENUE', 'ANDROID')).toMatchObject({ error: '', live: [] });
  });

  it('reads an unusual failure in words', async () => {
    (listPlayReleases as jest.Mock).mockRejectedValueOnce('timeout');
    expect((await storePresence('DUNCIT', 'ANDROID', true)).error).toBe('timeout');
  });
});

describe('App Store', () => {
  it('takes the newest ready version as live, and valid TestFlight builds beside it as testers', async () => {
    await ourBuild('IOS', '211631573', '1.87.1591');
    (listAppleReleases as jest.Mock).mockResolvedValue({
      appId: '6740000000',
      rows: [apple('1.87.1550', '211631530'), apple('1.87.1575', '211631557'), apple('1.87.1591', '211631573', 'IN_REVIEW')],
    });
    (testFlight as jest.Mock).mockResolvedValue({
      error: '',
      builds: [
        flight('1.87.1591', '211631573'),
        flight('1.87.1575', '211631557'),
        flight('1.87.1580', '211631562', { processing_state: 'PROCESSING' }),
        flight('1.87.1500', '211631480', { expired: true }),
      ],
    });
    const presence = await storePresence('DUNCIT', 'IOS', true);
    expect(presence).toMatchObject({ live_version: '1.87.1575', store_url: 'https://apps.apple.com/app/id6740000000', error: '' });
    expect(presence.live).toEqual([{ version: '1.87.1575', build_number: '211631557', track: 'app_store', rollout_pct: null, build_no: '' }]);
    expect(presence.testing).toEqual([{ version: '1.87.1591', build_number: '211631573', track: 'testflight', rollout_pct: null, build_no: expect.stringMatching(/^DUN-BLD-/) }]);
  });

  it('keeps the live version when TestFlight answers with an error, and shows the error', async () => {
    (listAppleReleases as jest.Mock).mockResolvedValue({ appId: '1', rows: [] });
    (testFlight as jest.Mock).mockResolvedValue({ error: 'TestFlight is down', builds: [flight('2.0.0', '9')] });
    expect(await storePresence('CRM', 'IOS', true)).toMatchObject({ live: [], live_version: null, error: 'TestFlight is down', testing: [{ version: '2.0.0' }] });
  });

  it('is not configured without App Store Connect keys', async () => {
    (readAscConfig as jest.Mock).mockResolvedValue(null);
    expect(await storePresence('VENUE', 'IOS', true)).toMatchObject({ configured: false });
    expect(listAppleReleases).not.toHaveBeenCalledWith('VENUE');
  });

  it('keeps its answer for a while, unless asked to read again', async () => {
    (listAppleReleases as jest.Mock).mockResolvedValue({ appId: '1', rows: [apple('1.0.0', '1')] });
    await storePresence('DUNCIT', 'IOS', true);
    (listAppleReleases as jest.Mock).mockResolvedValue({ appId: '1', rows: [apple('1.0.1', '2')] });
    expect((await storePresence('DUNCIT', 'IOS')).live_version).toBe('1.0.0');
    expect((await storePresence('DUNCIT', 'IOS', true)).live_version).toBe('1.0.1');
  });
});

describe('liveVersionOf', () => {
  const ref = (version: string, rollout_pct: number | null) => ({ version, build_number: '', track: '', rollout_pct, build_no: '' });

  it('is the newest version rolled out to everyone', () => {
    expect(liveVersionOf([ref('1.2.0', null), ref('1.10.0', 100), ref('2.0.0', 10)])).toBe('1.10.0');
  });

  it('is the rollout while only a rollout is live', () => {
    expect(liveVersionOf([ref('2.0.0', 10)])).toBe('2.0.0');
  });

  it('is unknown when nothing is live or nothing has a version', () => {
    expect(liveVersionOf([])).toBeNull();
    expect(liveVersionOf([ref('', null)])).toBeNull();
  });
});
