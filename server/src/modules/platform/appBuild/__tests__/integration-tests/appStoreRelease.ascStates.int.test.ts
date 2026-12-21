/**
 * The App Review push against a fake App Store Connect that enforces its state
 * rules. The listing, review and release code run for real; only the transport,
 * the binary upload and the image fetch are stood in for.
 */
jest.mock('@modules/platform/appBuild/appStoreConnect.gateway', () => ({
  ...jest.requireActual('@modules/platform/appBuild/appStoreConnect.gateway'),
  ascToken: jest.fn(() => 'asc-token'),
  findApp: jest.fn(async () => ({ id: 'app-1', name: 'Duncit' })),
  asc: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));
jest.mock('@modules/platform/appBuild/iosSigning.service', () => ({
  ...jest.requireActual('@modules/platform/appBuild/iosSigning.service'),
  requireAscConfig: jest.fn(),
}));
jest.mock('@modules/platform/appBuild/ascBuildUpload.gateway', () => ({
  ...jest.requireActual('@modules/platform/appBuild/ascBuildUpload.gateway'),
  findBuild: jest.fn(),
  readBuildProcessingState: jest.fn(),
}));
jest.mock('@modules/platform/appBuild/ascScreenshots.gateway', () => ({ syncScreenshotSet: jest.fn() }));
jest.mock('@modules/platform/appBuild/storeAssets', () => ({ fetchStoreAssets: jest.fn(async () => []) }));
jest.mock('@modules/platform/appBuild/storeListing.service', () => ({
  ...jest.requireActual('@modules/platform/appBuild/storeListing.service'),
  getStoreListing: jest.fn(),
}));
jest.mock('@modules/platform/appBuild/releaseGuards', () => ({
  ...jest.requireActual('@modules/platform/appBuild/releaseGuards'),
  storedArtifactPath: jest.fn(async () => '/tmp/duncit.ipa'),
  announceRelease: jest.fn(),
}));
jest.mock('@modules/platform/mobileApp/releasePolicy', () => ({
  ...jest.requireActual('@modules/platform/mobileApp/releasePolicy'),
  assertReleasePolicy: jest.fn(),
  assertConfirmed: jest.fn(async () => ''),
}));

import { logs } from '@observability/log';
import { AppBuildModel } from '../../appBuild.model';
import { pushBuildToAppStore } from '../../appStoreRelease.service';
import { asc } from '../../appStoreConnect.gateway';
import { requireAscConfig } from '../../iosSigning.service';
import * as uploads from '../../ascBuildUpload.gateway';
import { getStoreListing } from '../../storeListing.service';
import { fakeAsc, type FakeAsc } from '../support/fakeAsc';

const m = (fn: unknown) => fn as jest.Mock;

const listing = {
  locale: 'en-US',
  name: 'Duncit',
  subtitle: 'Meet people',
  description: 'Find your people.',
  keywords: 'pods',
  whats_new: 'Fixes',
  privacy_policy_url: 'https://duncit.com/privacy',
  support_url: 'https://duncit.com/support',
  marketing_url: '',
  copyright: '2026 Duncit',
  primary_category: 'SOCIAL_NETWORKING',
  contact_email: 'review@duncit.com',
  contact_phone: '+910000000000',
  review_first_name: 'Rev',
  review_last_name: 'Iewer',
  demo_account_required: false,
  demo_account_name: '',
  demo_account_password: '',
  review_notes: '',
  iphone_screenshots: ['https://cdn/iphone-1.png'],
  ipad_screenshots: ['https://cdn/ipad-1.png'],
};

let store: FakeAsc;

/** Route the mocked transport into one fake store. */
function use(next: FakeAsc): void {
  store = next;
  m(asc.get).mockImplementation(next.get);
  m(asc.post).mockImplementation(next.post);
  m(asc.patch).mockImplementation(next.patch);
  m(asc.delete).mockImplementation(next.delete);
}

beforeEach(() => {
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
  m(requireAscConfig).mockResolvedValue({ creds: { issuerId: 'i', keyId: 'k', privateKey: 'p' }, bundleId: 'com.duncit.app' });
  m(uploads.findBuild).mockResolvedValue({ id: 'b-new', processingState: 'VALID' });
  m(uploads.readBuildProcessingState).mockResolvedValue('VALID');
  m(getStoreListing).mockResolvedValue(listing);
});

const makeBuild = () =>
  AppBuildModel.create({
    build_no: 'IOS-88',
    platform: 'IOS',
    status: 'SUCCESS',
    app_env: 'PRODUCTION',
    version: '1.88.44',
    build_number: '44',
    artifacts: [{ kind: 'IPA', name: 'duncit.ipa', file_id: 'duncit.ipa' }],
  });

/** Press App Review and wait for the push to end either way. */
async function submit() {
  const build = await makeBuild();
  await pushBuildToAppStore(build.id, 'APP_STORE', 'ops@duncit.com');
  const deadline = Date.now() + 5000;
  for (;;) {
    const entry = (await AppBuildModel.findById(build.id).lean())?.app_store_releases[0];
    if (entry && entry.status !== 'PUSHING') {
      // Let the driver unwind: it holds an in-process lock until its last write.
      await new Promise((resolve) => setTimeout(resolve, 100));
      return entry;
    }
    if (Date.now() > deadline) throw new Error('the push did not finish');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('submitting a new version of a live app', () => {
  it('creates the version first and submits it, without renaming the live app record', async () => {
    use(fakeAsc());
    const entry = await submit();
    expect(entry).toMatchObject({ status: 'RELEASED', error: '' });
    expect(store.submitted).toEqual(['v-new']);
    expect(store.versions.at(-1)).toMatchObject({ versionString: '1.88.44', buildId: 'b-new' });
    expect(store.writes).not.toContain('PATCH /appInfoLocalizations/loc-info-live');
  });

  it('carries on without name and category when App Store Connect offers no editable app record', async () => {
    const open = { id: 'v-open', versionString: '1.88.44', state: 'PREPARE_FOR_SUBMISSION', buildId: '' };
    use(fakeAsc({ versions: [{ id: 'v-live', versionString: '1.4.0', state: 'READY_FOR_SALE', buildId: 'b-old' }, open] }));
    const entry = await submit();
    expect(entry).toMatchObject({ status: 'RELEASED', error: '' });
    expect(store.submitted).toEqual(['v-open']);
    expect(store.writes.filter((w) => w.includes('appInfo'))).toEqual([]);
  });

  it('reuses a version left in Ready for Review by a failed attempt instead of creating a second', async () => {
    const left = { id: 'v-left', versionString: '1.88.44', state: 'READY_FOR_REVIEW', buildId: 'b-new' };
    use(fakeAsc({ versions: [left] }));
    const entry = await submit();
    expect(entry).toMatchObject({ status: 'RELEASED', version_id: 'v-left' });
    expect(store.writes).not.toContain('POST /appStoreVersions');
  });
});
