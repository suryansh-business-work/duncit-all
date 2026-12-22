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
import { pushBuildToAppStore, resumeAppStoreReleases } from '../../appStoreRelease.service';
import { pendingSteps } from '../../appStoreRelease.steps';
import { asc, AscError } from '../../appStoreConnect.gateway';
import { StoreReleaseIssueModel } from '../../storeRelease.model';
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

const openIssue = () =>
  StoreReleaseIssueModel.create({
    dedupe_key: 'asc:1.4.0:rejected',
    app: 'DUNCIT',
    store: 'APP_STORE',
    platform: 'IOS',
    kind: 'REJECTION',
    source: 'MANUAL',
    state: 'REJECTED',
    version: '1.4.0',
    detected_at: new Date(),
  });

const marked = async (id: unknown) => (await StoreReleaseIssueModel.findById(id).lean())?.resubmitted_build_no;

const statuses = (entry: { steps: { key: string; status: string }[] }) => entry.steps.map((s) => `${s.key}:${s.status}`);

describe('what an App Review push reports', () => {
  it('marks every step done, and the open rejection resubmitted, once Apple accepted the submission', async () => {
    use(fakeAsc());
    const issue = await openIssue();
    const entry = await submit();
    expect(statuses(entry)).toEqual(['VERSION:DONE', 'BUILD:DONE', 'LISTING:DONE', 'REVIEW:DONE']);
    expect(await marked(issue._id)).toBe('IOS-88');
  });

  it.each([
    ['POST /appStoreVersions', ['VERSION:FAILED', 'BUILD:PENDING', 'LISTING:PENDING', 'REVIEW:PENDING']],
    ['/relationships/build', ['VERSION:DONE', 'BUILD:FAILED', 'LISTING:PENDING', 'REVIEW:PENDING']],
    ['PATCH /appInfoLocalizations', ['VERSION:DONE', 'BUILD:DONE', 'LISTING:FAILED', 'REVIEW:PENDING']],
    ['PATCH /reviewSubmissions/', ['VERSION:DONE', 'BUILD:DONE', 'LISTING:DONE', 'REVIEW:FAILED']],
  ])('stops at %s with Apple’s words on that step and claims nothing', async (call, expected) => {
    const store = fakeAsc();
    store.refuse.set(call, new AscError(409, 'Screenshots are missing.'));
    use(store);
    const issue = await openIssue();
    const entry = await submit();
    const words = 'App Store Connect refused the request (HTTP 409): Screenshots are missing.';
    expect(entry).toMatchObject({ status: 'FAILED', error: words });
    expect(statuses(entry)).toEqual(expected);
    expect(entry.steps.find((s) => s.status === 'FAILED')?.detail).toBe(words);
    expect(store.submitted).toEqual([]);
    expect(await marked(issue._id)).toBe('');
  });

  it('keeps pushing, with no step called failed, while Apple is only busy', async () => {
    const store = fakeAsc();
    store.refuse.set('PATCH /reviewSubmissions/', new AscError(503, 'busy'));
    use(store);
    const build = await makeBuild();
    await pushBuildToAppStore(build.id, 'APP_STORE', 'ops@duncit.com');
    let entry = (await AppBuildModel.findById(build.id).lean())?.app_store_releases[0];
    for (let i = 0; i < 500 && !entry?.stage.includes('retrying'); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      entry = (await AppBuildModel.findById(build.id).lean())?.app_store_releases[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(entry).toMatchObject({ status: 'PUSHING', error: '' });
    expect(statuses(entry!)).toEqual(['VERSION:DONE', 'BUILD:DONE', 'LISTING:DONE', 'REVIEW:PENDING']);
  });

  it('keeps no steps on a TestFlight push, which submits nothing', async () => {
    use(fakeAsc());
    const build = await makeBuild();
    await pushBuildToAppStore(build.id, 'TESTFLIGHT', 'ops@duncit.com');
    let entry = (await AppBuildModel.findById(build.id).lean())?.app_store_releases[0];
    for (let i = 0; i < 500 && entry?.status === 'PUSHING'; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      entry = (await AppBuildModel.findById(build.id).lean())?.app_store_releases[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(entry).toMatchObject({ status: 'RELEASED', steps: [] });
  });
});

describe('a push that finds no build id on its row', () => {
  /** Resumed at the listing step with nothing recorded about the build, as a row from an older server would be. */
  async function resumed() {
    const stale = new Date(Date.now() - 10 * 60_000);
    const build = await AppBuildModel.create({
      build_no: 'IOS-88',
      platform: 'IOS',
      status: 'SUCCESS',
      app_env: 'PRODUCTION',
      version: '1.88.44',
      build_number: '44',
      artifacts: [{ kind: 'IPA', name: 'duncit.ipa', file_id: 'duncit.ipa' }],
      app_store_releases: [
        { track: 'APP_STORE', status: 'PUSHING', step: 'LISTING', stage: 'Applying the store listing', asc_app_id: 'app-1', steps: pendingSteps('APP_STORE'), by: 'ops@duncit.com', started_at: stale, heartbeat_at: stale },
      ],
    });
    await resumeAppStoreReleases();
    return build.id as string;
  }
  const entryOf = async (id: string) => (await AppBuildModel.findById(id).lean())!.app_store_releases[0];
  const until = async (done: (e: Awaited<ReturnType<typeof entryOf>>) => boolean, id: string) => {
    let entry = await entryOf(id);
    for (let i = 0; i < 500 && !done(entry); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      entry = await entryOf(id);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    return entryOf(id);
  };

  it('attaches the newest processed build of the version and submits it', async () => {
    use(fakeAsc({ builds: [{ id: 'b-ready', version: '1.88.44', buildNumber: '44', processingState: 'VALID' }] }));
    const entry = await until((e) => e.status !== 'PUSHING', await resumed());
    expect(entry).toMatchObject({ status: 'RELEASED', error: '' });
    expect(store.versions.at(-1)).toMatchObject({ versionString: '1.88.44', buildId: 'b-ready' });
  });

  it('says Apple is still processing it and waits, instead of failing', async () => {
    use(fakeAsc({ builds: [{ id: 'b-busy', version: '1.88.44', buildNumber: '44', processingState: 'PROCESSING' }] }));
    const entry = await until((e) => e.stage.includes('still processing'), await resumed());
    expect(entry).toMatchObject({ status: 'PUSHING', error: '', stage: expect.stringContaining('Apple is still processing the build of version 1.88.44') });
    expect(statuses(entry)).toEqual(['VERSION:DONE', 'BUILD:PENDING', 'LISTING:PENDING', 'REVIEW:PENDING']);
    expect(store.submitted).toEqual([]);
  });

  it('fails the build step with a plain reason when Apple holds no build of the version', async () => {
    use(fakeAsc({ builds: [{ id: 'b-old', version: '1.80.0', buildNumber: '1', processingState: 'FAILED' }] }));
    const entry = await until((e) => e.status !== 'PUSHING', await resumed());
    expect(entry).toMatchObject({ status: 'FAILED', error: 'App Store Connect holds no build of version 1.88.44 yet — upload one first.' });
    expect(statuses(entry)).toEqual(['VERSION:DONE', 'BUILD:FAILED', 'LISTING:PENDING', 'REVIEW:PENDING']);
  });
});
