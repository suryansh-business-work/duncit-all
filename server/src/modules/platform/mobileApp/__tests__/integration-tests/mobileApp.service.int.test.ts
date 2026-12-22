/**
 * The overview, the configuration references, the release history, the record
 * ownership report and the connection test — each reading one app's records
 * and never the other's. The stores' own probes are mocked.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@modules/platform/envEntry/envEntry.connection', () => ({ googlePlayConnection: jest.fn(), appStoreConnectConnection: jest.fn() }));
jest.mock('@modules/platform/appBuild/googlePlay.gateway', () => ({
  ...jest.requireActual('@modules/platform/appBuild/googlePlay.gateway'),
  changeRollout: jest.fn(),
}));
jest.mock('@modules/platform/appBuild/playRelease.service', () => ({
  ...jest.requireActual('@modules/platform/appBuild/playRelease.service'),
  requirePlayConfig: jest.fn(async (app: string) => ({ account: {}, packageName: `pkg-${app}` })),
}));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { AppBuildModel } from '@modules/platform/appBuild/appBuild.model';
import { changeRollout } from '@modules/platform/appBuild/googlePlay.gateway';
import { IosSigningModel } from '@modules/platform/appBuild/iosSigning.model';
import { StoreReleaseIssueModel } from '@modules/platform/appBuild/storeRelease.model';
import { appStoreConnectConnection, googlePlayConnection } from '@modules/platform/envEntry/envEntry.connection';
import { mobileAppAuditTable } from '../../mobileApp.audit';
import { mobileAppConfig } from '../../mobileApp.config';
import { MobileAppStateModel } from '../../mobileApp.model';
import { mobileApp, mobileApps, testMobileConnection } from '../../mobileApp.service';
import { setMobileAvailability } from '../../availability';
import { applyMobileOwnership, mobileOwnershipReport } from '../../ownership';
import { changePlayRollout, mobileReleaseHistory } from '../../releaseHistory';

const VALUES: Record<string, string> = {
  GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile',
  GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm',
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{"member":1}',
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
    build_no: `DUN-BLD-${counter}`, platform: 'ANDROID', app: 'DUNCIT', status: 'SUCCESS', app_env: 'PRODUCTION', version: '1.0.0', build_number: String(counter),
    bundle_id: 'com.duncit.mobile', ...over,
  });
};
const at = (day: string) => new Date(`2026-03-${day}T00:00:00Z`);

beforeEach(() => env());

describe('mobileApps', () => {
  it('lists both applications, each with its own audience, identifier and distribution', async () => {
    const [member, crm] = await mobileApps();
    expect(member).toMatchObject({ app: 'DUNCIT', name: 'Duncit', audience: 'PUBLIC', slug: 'duncit', staged_rollout: true });
    expect(crm).toMatchObject({ app: 'CRM', name: 'Duncit CRM', audience: 'ORGANIZATION', slug: 'duncit-crm', staged_rollout: false, supports_tablet: false });
    expect(member.android).toMatchObject({ identifier: 'com.duncit.mobile', distribution: 'PUBLIC', distribution_state: 'NOT_REQUIRED', store_configured: true, shared_account: false, latest_build: null, latest_release: null });
    expect(crm.android).toMatchObject({ identifier: 'com.duncit.crm', distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE', distribution_state: 'NOT_CONFIGURED', store_configured: true, shared_account: true });
    expect(crm.ios).toMatchObject({ distribution: 'APPLE_CUSTOM_APP', shared_account: true, release_targets: ['TESTFLIGHT', 'APP_REVIEW'], connection_ok: null });
  });

  it('shows each application its own newest build, release, signing and open issues', async () => {
    await build({ version: '1.0.0', signing_fingerprint: 'AA', created_at: at('01'), play_releases: [{ track: 'PRODUCTION', status: 'RELEASED', started_at: at('01'), finished_at: at('02') }] });
    await build({ version: '1.1.0', status: 'FAILED', created_at: at('05') });
    await build({ app: 'CRM', bundle_id: 'com.duncit.crm', version: '9.0.0', created_at: at('06'), play_releases: [{ track: 'INTERNAL', status: 'RELEASED', started_at: at('06') }] });
    await build({
      app: 'CRM', platform: 'IOS', bundle_id: 'com.duncit.crm', version: '9.1.0', created_at: at('07'),
      app_store_releases: [{ track: 'APP_STORE', status: 'RELEASED', started_at: at('07'), heartbeat_at: at('07') }],
    });
    await StoreReleaseIssueModel.create({ store: 'GOOGLE_PLAY', kind: 'REJECTION', source: 'MANUAL', dedupe_key: 'a', detected_at: new Date() });
    await StoreReleaseIssueModel.create({ app: 'CRM', store: 'APP_STORE', kind: 'REJECTION', source: 'MANUAL', dedupe_key: 'b', detected_at: new Date() });
    await IosSigningModel.create({ app: 'CRM', bundle_id: 'com.duncit.crm', certificate_id: 'c', certificate_base64: 'x', private_key_pem: 'k', profile_id: 'p', profile_uuid: 'u', profile_base64: 'b' });

    const member = await mobileApp('DUNCIT');
    expect(member.android).toMatchObject({
      latest_build: { version: '1.1.0', status: 'FAILED' },
      latest_production_build: { version: '1.0.0' },
      latest_release: { version: '1.0.0', at: at('02').toISOString() },
      open_issues: 1, signing_fingerprint: 'AA', signing: null,
    });
    expect(member.ios).toMatchObject({ latest_build: null, open_issues: 0, signing: null });
    const crm = await mobileApp('CRM');
    expect(crm.android).toMatchObject({ latest_build: { version: '9.0.0' }, latest_release: null, open_issues: 0, signing_fingerprint: '' });
    expect(crm.ios).toMatchObject({ latest_release: { version: '9.1.0', at: null }, open_issues: 1, signing: { bundle_id: 'com.duncit.crm' } });
  });

  it('is not configured without a key, and not shared once Duncit CRM has its own account', async () => {
    env({ GOOGLE_PLAY_CRM_SERVICE_ACCOUNT_JSON: '{"crm":1}', APP_STORE_CONNECT_KEY_ID: '' });
    const crm = await mobileApp('CRM');
    expect(crm.android).toMatchObject({ store_configured: true, shared_account: false });
    expect(crm.ios.store_configured).toBe(false);
    env({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '' });
    expect((await mobileApp('DUNCIT')).android).toMatchObject({ store_configured: false, shared_account: false });
  });
});

describe('testMobileConnection', () => {
  it('tests each application with its own identifier, and remembers the answer', async () => {
    (googlePlayConnection as jest.Mock).mockImplementation(async (str: (n: string) => string) => ({
      ok: true, message: `${str('package_name')} ${str('service_account_json')} ${str('reports_bucket')}`, details: ['d'],
    }));
    await expect(testMobileConnection('CRM', 'ANDROID', 'ops')).resolves.toEqual({ ok: true, message: 'com.duncit.crm {"member":1} ', details: ['d'] });
    expect((await mobileApp('CRM')).android).toMatchObject({ connection_ok: true, connection_checked_by: 'ops' });
    (appStoreConnectConnection as jest.Mock).mockImplementation(async (str: (n: string) => string) => ({
      ok: false, message: `${str('bundle_id')} ${str('issuer_id')} ${str('key_id')} ${str('private_key')}`, details: [],
    }));
    await expect(testMobileConnection('DUNCIT', 'IOS', 'ops')).resolves.toMatchObject({ ok: false, message: 'com.duncit.mobile i k p' });
    expect((await mobileAppAuditTable('CRM')).rows[0]).toMatchObject({ action: 'CONNECTION_TESTED', platform: 'ANDROID' });
  });
});

describe('mobileAppConfig', () => {
  it('names every setting and whether it is there — never a value', async () => {
    await MobileAppStateModel.create({ app: 'CRM', platform: 'ANDROID', organizations: [{ organization_id: 'LC0123abcd' }] });
    const items = await mobileAppConfig('CRM');
    const byKey = new Map(items.map((i) => [i.key, i]));
    expect(byKey.get('GOOGLE_PLAY_CRM_PACKAGE_NAME')).toMatchObject({ kind: 'STORE_CREDENTIAL', source: 'TECH_ENV', platform: 'ANDROID', configured: true, section: 'GOOGLE_PLAY' });
    expect(byKey.get('GOOGLE_PLAY_CRM_SERVICE_ACCOUNT_JSON')).toMatchObject({ configured: false });
    expect(byKey.get('APP_STORE_CONNECT_CRM_BUNDLE_ID')).toMatchObject({ platform: 'IOS', section: 'APP_STORE_CONNECT' });
    expect(byKey.get('ORGANIZATION_ANDROID')).toMatchObject({ kind: 'ORGANIZATION', configured: true });
    expect(byKey.get('ORGANIZATION_IOS')).toMatchObject({ configured: false });
    expect(byKey.get('ANDROID_UPLOAD_KEYSTORE_BASE64')).toMatchObject({ kind: 'CODE_SIGNING', source: 'GITHUB_SECRET', configured: null });
    expect(byKey.get('DUNCIT_RELEASE_TOKEN')).toMatchObject({ kind: 'CI_SECRET' });
    expect(byKey.get('EXPO_PUBLIC_API_URL')).toMatchObject({ kind: 'BUILD_TIME', source: 'WORKFLOW' });
    expect(byKey.get('TWILIO')).toMatchObject({ kind: 'RUNTIME', configured: false, section: 'TWILIO' });
    expect(byKey.has('APP_STORE_CONNECT_BUNDLE_ID')).toBe(false);
    expect(JSON.stringify(items)).not.toContain('{"member":1}');
  });

  it('gives the public application its own sections and no organizations', async () => {
    env({ GOOGLE_OAUTH_WEB_CLIENT_ID: 'x', GOOGLE_MAPS_API_KEY: 'x' });
    const items = await mobileAppConfig('DUNCIT');
    expect(items.some((i) => i.kind === 'ORGANIZATION')).toBe(false);
    expect(items.some((i) => i.key === 'GOOGLE_PLAY_CRM_PACKAGE_NAME')).toBe(false);
    expect(items.find((i) => i.key === 'GOOGLE_MAPS')).toMatchObject({ kind: 'RUNTIME', section: 'GOOGLE_MAPS' });
  });
});

describe('mobileReleaseHistory', () => {
  it('lists one application’s pushes on one platform, newest first, with what they were for', async () => {
    await build({
      play_releases: [
        { track: 'INTERNAL', status: 'RELEASED', version_code: '7', by: 'ops', started_at: at('01'), finished_at: at('01') },
        { track: 'PRODUCTION', status: 'FAILED', error: 'refused', started_at: at('03'), rollout_pct: 20, distribution: 'PUBLIC', release_notes: 'Notes' },
      ],
    });
    await build({ app: 'CRM', bundle_id: 'com.duncit.crm', play_releases: [{ track: 'PRODUCTION', status: 'RELEASED', draft: true, started_at: at('04'), organizations: ['LC0123abcd'], distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE' }] });
    await build({
      platform: 'IOS',
      app_store_releases: [
        { track: 'TESTFLIGHT', status: 'RELEASED', asc_build_id: 'asc-1', started_at: at('05'), heartbeat_at: at('05') },
        { track: 'APP_STORE', status: 'PUSHING', step: 'PROCESSING', version_id: 'ver-1', started_at: at('06'), heartbeat_at: at('06') },
      ],
    });

    const android = await mobileReleaseHistory('DUNCIT', 'ANDROID');
    expect(android.map((e) => [e.target, e.state])).toEqual([['PLAY_PRODUCTION', 'FAILED'], ['PLAY_INTERNAL', 'TESTING']]);
    expect(android[0]).toMatchObject({ error: 'refused', rollout_pct: 20, release_notes: 'Notes', distribution: 'PUBLIC', finished_at: null });
    expect(android[1]).toMatchObject({ provider_id: '7', by: 'ops', rollout_pct: null, distribution: '', organizations: [] });
    const crm = await mobileReleaseHistory('CRM', 'ANDROID');
    expect(crm).toHaveLength(1);
    expect(crm[0]).toMatchObject({ state: 'READY_FOR_RELEASE', organizations: ['LC0123abcd'], distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE' });
    const ios = await mobileReleaseHistory('DUNCIT', 'IOS');
    expect(ios.map((e) => [e.target, e.state, e.provider_id])).toEqual([['APP_REVIEW', 'PROCESSING', 'ver-1'], ['TESTFLIGHT', 'READY_FOR_TESTING', 'asc-1']]);
    expect(await mobileReleaseHistory('CRM', 'IOS')).toEqual([]);
  });
});

describe('changePlayRollout', () => {
  it('changes the member app’s staged rollout and records it', async () => {
    (changeRollout as jest.Mock).mockResolvedValue(['45']);
    await expect(changePlayRollout('DUNCIT', { action: 'SET', rollout_pct: 50 }, 'ops')).resolves.toEqual(['45']);
    expect(changeRollout).toHaveBeenLastCalledWith(expect.objectContaining({ packageName: 'pkg-DUNCIT' }), 'SET', 0.5);
    await changePlayRollout('DUNCIT', { action: 'HALT' }, 'ops');
    expect(changeRollout).toHaveBeenLastCalledWith(expect.anything(), 'HALT', null);
    expect((await mobileAppAuditTable('DUNCIT')).rows.map((r) => r.summary)).toEqual(expect.arrayContaining(['SET 50% · 45', 'HALT · 45']));
  });

  it.each([[null], [0], [100], [12.5]])('refuses to widen it to %p', async (pct) => {
    await expect(changePlayRollout('DUNCIT', { action: 'SET', rollout_pct: pct }, 'ops')).rejects.toThrow('from 1 to 99');
  });

  it('refuses Duncit CRM, and passes on what Google said', async () => {
    await expect(changePlayRollout('CRM', { action: 'HALT' }, 'ops')).rejects.toThrow('Duncit CRM has no staged rollout');
    (changeRollout as jest.Mock).mockRejectedValueOnce(new Error('There is no staged rollout on the production track.'));
    await expect(changePlayRollout('DUNCIT', { action: 'COMPLETE' }, 'ops')).rejects.toThrow('There is no staged rollout');
    (changeRollout as jest.Mock).mockRejectedValueOnce('odd');
    await expect(changePlayRollout('DUNCIT', { action: 'RESUME' }, 'ops')).rejects.toThrow('odd');
  });
});

describe('record ownership', () => {
  const legacy = (over: Record<string, unknown>) =>
    AppBuildModel.collection.insertOne({ build_no: `L-${Math.random()}`, platform: 'ANDROID', version: '0.1', created_at: at('01'), ...over } as never);

  it('reports what can be proven, what cannot and what contradicts itself, changing nothing', async () => {
    await legacy({ bundle_id: 'com.duncit.mobile' });
    await legacy({ bundle_id: 'com.duncit.mobile', platform: 'IOS' });
    await legacy({ bundle_id: '' });
    await legacy({ bundle_id: 'com.duncit.crm' });
    await build({ app: 'DUNCIT', bundle_id: 'com.duncit.crm' });
    await build({ app: 'CRM', bundle_id: 'com.duncit.mobile' });
    await StoreReleaseIssueModel.collection.insertOne({ store: 'APP_STORE' } as never);
    const report = await mobileOwnershipReport();
    expect(report).toMatchObject({ provable_builds: 2, ambiguous_builds: 2, mismatched_builds: 2, unowned_issues: 1, unowned_signing: 0 });
    expect(report.needs_review.map((r) => r.reason).sort((a, b) => a.localeCompare(b))).toEqual(['NO_IDENTIFIER', 'NO_IDENTIFIER', 'OTHER_IDENTIFIER', 'OTHER_IDENTIFIER']);
    expect(report.needs_review.some((r) => r.label.endsWith('—'))).toBe(true);
    expect(await AppBuildModel.collection.countDocuments({ app: { $exists: false } })).toBe(4);
  });

  it('writes the member app on exactly the provable ones, and nothing the second time', async () => {
    await legacy({ bundle_id: 'com.duncit.mobile' });
    await legacy({ bundle_id: 'com.duncit.crm' });
    const after = await applyMobileOwnership('ops');
    expect(after).toMatchObject({ provable_builds: 0, ambiguous_builds: 1 });
    expect(await AppBuildModel.collection.countDocuments({ app: 'DUNCIT' })).toBe(1);
    await applyMobileOwnership('ops');
    const summaries = (await mobileAppAuditTable('DUNCIT')).rows.map((r) => r.summary);
    expect(summaries).toEqual(expect.arrayContaining(['1 build(s)', '0 build(s)']));
  });

  it('proves nothing while no identifier is set', async () => {
    env({ GOOGLE_PLAY_PACKAGE_NAME: '', GOOGLE_PLAY_CRM_PACKAGE_NAME: '', APP_STORE_CONNECT_BUNDLE_ID: '', APP_STORE_CONNECT_CRM_BUNDLE_ID: '' });
    await legacy({ bundle_id: 'com.duncit.mobile' });
    await legacy({ bundle_id: '' });
    expect(await mobileOwnershipReport()).toMatchObject({ provable_builds: 0, mismatched_builds: 0 });
  });
});

describe('where an application is sold', () => {
  it('is India only until someone chooses otherwise, per platform, and the choice is audited', async () => {
    const before = await mobileApp('CRM');
    expect([before.android.availability, before.ios.availability]).toEqual(['INDIA', 'INDIA']);
    await setMobileAvailability('CRM', 'IOS', 'GLOBAL', 'ops');
    const after = await mobileApp('CRM');
    expect([after.android.availability, after.ios.availability]).toEqual(['INDIA', 'GLOBAL']);
    expect((await mobileAppAuditTable('CRM')).rows[0]).toMatchObject({ action: 'AVAILABILITY_CHANGED', platform: 'IOS', summary: 'Availability set to GLOBAL.' });
  });
});
