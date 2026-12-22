import { playStoreSettings, pushBuildToPlayStore, requirePlayConfig } from '../../playRelease.service';
import { AppBuildModel } from '../../appBuild.model';
import { releaseBundle } from '../../googlePlay.gateway';
import { applyPlayListing, playListingOf } from '../../googlePlayListing';
import { getStoreListing, requirePlayListing } from '../../storeListing.service';
import { announceRelease, releasableBuild, storedArtifactPath } from '../../releaseGuards';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { assertConfirmed, assertReleasePolicy, releaseRecord } from '@modules/platform/mobileApp/releasePolicy';
import { acquireReleaseLock, freeReleaseLock } from '@modules/platform/mobileApp/releaseLock';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { parseServiceAccount } from '@utils/googleServiceAccount';
import { logs } from '@observability/log';
import { markResubmitted } from '../../storeRelease.resubmitted';

jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('@modules/platform/mobileApp/releasePolicy', () => ({
  assertConfirmed: jest.fn(),
  assertReleasePolicy: jest.fn(),
  releaseRecord: jest.fn(),
}));
jest.mock('@modules/platform/mobileApp/releaseLock', () => ({ acquireReleaseLock: jest.fn(), freeReleaseLock: jest.fn() }));
jest.mock('../../appBuild.model', () => ({ AppBuildModel: { updateOne: jest.fn(), findOneAndUpdate: jest.fn() } }));
jest.mock('../../googlePlay.gateway', () => ({ releaseBundle: jest.fn() }));
jest.mock('../../googlePlayListing', () => ({ applyPlayListing: jest.fn(), playListingOf: jest.fn() }));
jest.mock('../../storeListing.service', () => ({ getStoreListing: jest.fn(), requirePlayListing: jest.fn((doc) => doc) }));
jest.mock('../../releaseGuards', () => ({
  announceRelease: jest.fn(),
  badInput: (msg: string) => Object.assign(new Error(msg), { extensions: { code: 'BAD_USER_INPUT' } }),
  releasableBuild: jest.fn(),
  storedArtifactPath: jest.fn(),
}));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@utils/googleServiceAccount', () => ({ parseServiceAccount: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../storeRelease.resubmitted', () => ({ markResubmitted: jest.fn() }));

const env = (json: string, pkg: string) =>
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => (key === 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON' ? json : pkg));
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('playStoreSettings', () => {
  it('reports the package name when both the key and the package are set', async () => {
    env('{"k":1}', '  com.duncit.app  ');
    await expect(playStoreSettings()).resolves.toEqual({ configured: true, packageName: 'com.duncit.app' });
  });

  it.each([['', 'com.x'], ['  ', 'com.x'], ['{"k":1}', ''], ['{"k":1}', '   ']])('is not configured with key %p and package %p', async (json, pkg) => {
    env(json, pkg);
    await expect(playStoreSettings()).resolves.toEqual({ configured: false, packageName: '' });
  });
});

describe('requirePlayConfig', () => {
  it('returns the parsed account and the trimmed package name', async () => {
    env('{"client_email":"sa"}', ' com.x ');
    (parseServiceAccount as jest.Mock).mockReturnValue({ client_email: 'sa' });
    await expect(requirePlayConfig()).resolves.toEqual({ account: { client_email: 'sa' }, packageName: 'com.x' });
  });

  it.each([['', 'com.x'], ['{"a":1}', ' ']])('names where to configure Google Play when key %p / package %p is missing', async (json, pkg) => {
    env(json, pkg);
    await expect(requirePlayConfig()).rejects.toMatchObject({ message: expect.stringContaining('Environment Variables → Google Play') });
  });

  it('turns an unparseable key into a bad-input error, for an Error or a plain throw', async () => {
    env('{"a":1}', 'com.x');
    (parseServiceAccount as jest.Mock).mockImplementationOnce(() => {
      throw new Error('The key is not valid JSON');
    });
    await expect(requirePlayConfig()).rejects.toMatchObject({ message: 'The key is not valid JSON', extensions: { code: 'BAD_USER_INPUT' } });
    (parseServiceAccount as jest.Mock).mockImplementationOnce(() => {
      throw 'broken';
    });
    await expect(requirePlayConfig()).rejects.toMatchObject({ message: 'broken' });
  });
});

describe('pushBuildToPlayStore', () => {
  const buildDoc = (over: Record<string, unknown> = {}) => ({
    _id: 'b1', build_no: 'B-45', version: '1.2.0', commit_sha: 'abcdef1234567', play_releases: [] as any[], save: jest.fn().mockResolvedValue(undefined), ...over,
  });
  const arrange = (build: any, listing: unknown = { name: 'x' }) => {
    (releasableBuild as jest.Mock).mockResolvedValue(build);
    (storedArtifactPath as jest.Mock).mockResolvedValue('/store/app.aab');
    env('{"a":1}', 'com.duncit.app');
    (parseServiceAccount as jest.Mock).mockReturnValue({ client_email: 'sa' });
    (getStoreListing as jest.Mock).mockResolvedValue({});
    (playListingOf as jest.Mock).mockReturnValue(listing);
    (releaseBundle as jest.Mock).mockResolvedValue(77);
    (assertConfirmed as jest.Mock).mockResolvedValue('');
    (assertReleasePolicy as jest.Mock).mockResolvedValue(undefined);
    (acquireReleaseLock as jest.Mock).mockResolvedValue(undefined);
    (releaseRecord as jest.Mock).mockResolvedValue({ idempotency_key: '', distribution: 'PUBLIC', organizations: [], release_notes: '' });
    (AppBuildModel.findOneAndUpdate as jest.Mock).mockImplementation(async (_filter, update) => {
      build.play_releases.push(update.$push.play_releases);
      return build;
    });
  };

  it('records PUSHING and answers at once, then writes the outcome and tells Slack', async () => {
    const build = buildDoc();
    arrange(build, { language: 'en-US', releaseNotes: 'Fixes' });
    const result = await pushBuildToPlayStore('b1', 'PRODUCTION', 'ops@duncit.com');
    expect(result).toBe(build);
    expect(releasableBuild).toHaveBeenCalledWith('b1', 'ANDROID', 'Google Play');
    expect(storedArtifactPath).toHaveBeenCalledWith(build, 'AAB', 'Google Play');
    expect(requirePlayListing).toHaveBeenCalled();
    expect(build.play_releases).toHaveLength(1);
    expect(build.play_releases[0]).toMatchObject({ track: 'PRODUCTION', status: 'PUSHING', by: 'ops@duncit.com', finished_at: null });
    expect(assertReleasePolicy).toHaveBeenCalledWith(build, 'PLAY_PRODUCTION');
    expect(acquireReleaseLock).toHaveBeenCalledWith('DUNCIT', 'ANDROID', 'b1:play:0', expect.any(Number));
    expect(getStoreListing).toHaveBeenCalledWith('DUNCIT', 'ANDROID');

    await settle();
    const [cfg, aab, track, releaseName, extras] = (releaseBundle as jest.Mock).mock.calls[0];
    expect(cfg).toEqual({ account: { client_email: 'sa' }, packageName: 'com.duncit.app' });
    expect(aab).toBe('/store/app.aab');
    expect(track).toBe('production');
    expect(releaseName).toBe('v1.2.0 (abcdef1)');
    expect(extras.releaseNotes).toEqual([{ language: 'en-US', text: 'Fixes' }]);
    await extras.applyListing('tok', 'edit1');
    expect(applyPlayListing).toHaveBeenCalledWith('tok', 'com.duncit.app', 'edit1', { language: 'en-US', releaseNotes: 'Fixes' });

    const update = (AppBuildModel.updateOne as jest.Mock).mock.calls[0];
    expect(update[0]).toEqual({ _id: 'b1' });
    expect(update[1].$set).toMatchObject({
      'play_releases.0.status': 'RELEASED', 'play_releases.0.version_code': '77', 'play_releases.0.error': '',
    });
    expect(update[1].$set['play_releases.0.finished_at']).toBeInstanceOf(Date);
    expect(freeReleaseLock).toHaveBeenCalledWith('DUNCIT', 'ANDROID', 'b1:play:0');
    expect(announceRelease).toHaveBeenCalledWith(
      'SLACK_ANDROID_BUILDS_CHANNEL',
      ':rocket: Android v1.2.0 (B-45) is on Google Play production as version code 77 — pushed by ops@duncit.com',
      'B-45'
    );
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'playRelease', expect.objectContaining({ version_code: '77', error: '' }));
    expect(markResubmitted).toHaveBeenCalledWith('DUNCIT', 'GOOGLE_PLAY', 'B-45', 'ops@duncit.com');
  });

  it('pushes internal testing without the store listing and without release notes', async () => {
    const build = buildDoc();
    arrange(build);
    await pushBuildToPlayStore('b1', 'INTERNAL', 'u');
    await settle();
    expect(requirePlayListing).not.toHaveBeenCalled();
    const [, , track, , extras] = (releaseBundle as jest.Mock).mock.calls[0];
    expect(track).toBe('internal');
    expect(extras.applyListing).toBeUndefined();
    expect(extras.releaseNotes).toBeUndefined();
    expect(extras.draftWhenFirst).toBe(false);
    expect(acquireReleaseLock).not.toHaveBeenCalled();
    expect((announceRelease as jest.Mock).mock.calls[0][1]).toContain('Google Play internal testing');
    // A testing track resubmits nothing to review.
    expect(markResubmitted).not.toHaveBeenCalled();
  });

  it('sends no release note when the listing has none', async () => {
    arrange(buildDoc(), { language: 'en-US', releaseNotes: '' });
    await pushBuildToPlayStore('b1', 'PRODUCTION', 'u');
    await settle();
    expect((releaseBundle as jest.Mock).mock.calls[0][4].releaseNotes).toEqual([]);
  });

  it('records a failure with the error, a bounded step log, and says so on Slack', async () => {
    const build = buildDoc();
    arrange(build);
    (releaseBundle as jest.Mock).mockImplementation(async (_c, _p, _t, _n, extras) => {
      for (let i = 0; i < 250; i += 1) extras.onStep(`step ${i} ${'x'.repeat(400)}`);
      throw new Error('E'.repeat(700));
    });
    await pushBuildToPlayStore('b1', 'INTERNAL', 'u');
    await settle();
    const set = (AppBuildModel.updateOne as jest.Mock).mock.calls[0][1].$set;
    expect(set['play_releases.0.status']).toBe('FAILED');
    expect(set['play_releases.0.version_code']).toBe('');
    expect(set['play_releases.0.error']).toHaveLength(500);
    expect(set['play_releases.0.log']).toHaveLength(200);
    expect(set['play_releases.0.log'][0]).toMatch(/^\d{4}-\d\d-\d\dT.*step 0 /);
    expect((announceRelease as jest.Mock).mock.calls[0][1]).toMatch(/^:x: Android v1\.2\.0 \(B-45\) could not be pushed to Google Play internal testing — /);
  });

  it('writes a non-Error failure as text, and resubmits nothing', async () => {
    arrange(buildDoc());
    (releaseBundle as jest.Mock).mockRejectedValue('plain failure');
    await pushBuildToPlayStore('b1', 'PRODUCTION', 'u');
    await settle();
    expect(markResubmitted).not.toHaveBeenCalled();
    expect((AppBuildModel.updateOne as jest.Mock).mock.calls[0][1].$set['play_releases.0.error']).toBe('plain failure');
  });

  it('indexes a new entry after the earlier ones and ignores a finished or stale push', async () => {
    const old = { status: 'RELEASED', started_at: new Date() };
    const stale = { status: 'PUSHING', started_at: new Date(Date.now() - 16 * 60_000) };
    const build = buildDoc({ play_releases: [old, stale] });
    arrange(build);
    await pushBuildToPlayStore('b1', 'INTERNAL', 'u');
    await settle();
    expect(build.play_releases).toHaveLength(3);
    expect((AppBuildModel.updateOne as jest.Mock).mock.calls[0][1].$set['play_releases.2.status']).toBe('RELEASED');
  });

  it('refuses while a push to Play is already running for the build', async () => {
    const build = buildDoc({ play_releases: [{ status: 'PUSHING', started_at: new Date() }] });
    arrange(build);
    await expect(pushBuildToPlayStore('b1', 'INTERNAL', 'u')).rejects.toMatchObject({ message: 'A push to Google Play is already in progress for B-45.' });
    expect(AppBuildModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('refuses in the request, before recording anything, when the listing is incomplete', async () => {
    const build = buildDoc();
    arrange(build);
    (requirePlayListing as jest.Mock).mockImplementationOnce(() => {
      throw new Error('Store Listing is missing what Google Play needs: name');
    });
    await expect(pushBuildToPlayStore('b1', 'PRODUCTION', 'u')).rejects.toThrow('Store Listing is missing');
    expect(AppBuildModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(releaseBundle).not.toHaveBeenCalled();
  });

  it('refuses a second press that lost the race, and gives the lock back', async () => {
    arrange(buildDoc());
    (AppBuildModel.findOneAndUpdate as jest.Mock).mockResolvedValue(null);
    await expect(pushBuildToPlayStore('b1', 'PRODUCTION', 'u')).rejects.toThrow('A push to Google Play is already in progress for B-45.');
    expect(freeReleaseLock).toHaveBeenCalledWith('DUNCIT', 'ANDROID', 'b1:play:0');
    expect(releaseBundle).not.toHaveBeenCalled();
  });

  it('answers with the same build when the same press arrives twice, pushing nothing', async () => {
    const build = buildDoc({ play_releases: [{ idempotency_key: 'k-1', status: 'RELEASED', started_at: new Date() }] });
    arrange(build);
    (assertConfirmed as jest.Mock).mockResolvedValue('k-1');
    await expect(pushBuildToPlayStore('b1', 'PRODUCTION', 'u', { confirm: { idempotency_key: 'k-1' } as never })).resolves.toBe(build);
    expect(AppBuildModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(releaseBundle).not.toHaveBeenCalled();
  });

  it('refuses in the request, before recording anything, when a release rule is broken', async () => {
    arrange(buildDoc());
    (assertReleasePolicy as jest.Mock).mockRejectedValue(new Error('No organization is set.'));
    await expect(pushBuildToPlayStore('b1', 'PRODUCTION', 'u')).rejects.toThrow('No organization is set.');
    expect(AppBuildModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('starts a staged rollout at the share asked for, and takes 100% as everyone', async () => {
    arrange(buildDoc());
    await pushBuildToPlayStore('b1', 'PRODUCTION', 'u', { rolloutPct: 20 });
    await settle();
    expect((releaseBundle as jest.Mock).mock.calls[0][4].userFraction).toBe(0.2);
    arrange(buildDoc());
    await pushBuildToPlayStore('b1', 'PRODUCTION', 'u', { rolloutPct: 100 });
    await settle();
    expect((releaseBundle as jest.Mock).mock.calls[1][4].userFraction).toBeUndefined();
  });

  it.each([[0], [101], [12.5]])('refuses a staged rollout of %p per cent', async (pct) => {
    arrange(buildDoc());
    await expect(pushBuildToPlayStore('b1', 'PRODUCTION', 'u', { rolloutPct: pct })).rejects.toThrow('from 1 to 100');
  });

  it('refuses a staged rollout on a testing track, and for Duncit CRM', async () => {
    arrange(buildDoc());
    await expect(pushBuildToPlayStore('b1', 'INTERNAL', 'u', { rolloutPct: 20 })).rejects.toThrow('cannot be rolled out in stages');
    arrange(buildDoc({ app: 'CRM' }));
    await expect(pushBuildToPlayStore('b1', 'PRODUCTION', 'u', { rolloutPct: 20 })).rejects.toThrow('Duncit CRM cannot be rolled out in stages');
  });

  it('pushes a Duncit CRM build to its own package, as a draft when it is the first, and says so', async () => {
    const build = buildDoc({ app: 'CRM' });
    arrange(build, { language: 'en-US', releaseNotes: '' });
    (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => {
      const values: Record<string, string> = { GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: '{"a":1}', GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm', GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.app' };
      return values[key] ?? '';
    });
    (releaseBundle as jest.Mock).mockImplementation(async (_c, _p, _t, _n, extras) => {
      extras.onDraft();
      return 9;
    });
    await pushBuildToPlayStore('b1', 'PRODUCTION', 'u');
    await settle();
    const [cfg, , , , extras] = (releaseBundle as jest.Mock).mock.calls[0];
    expect(cfg.packageName).toBe('com.duncit.crm');
    expect(extras.draftWhenFirst).toBe(true);
    expect((AppBuildModel.updateOne as jest.Mock).mock.calls[0][1].$set['play_releases.0.draft']).toBe(true);
    const [channels, text] = (announceRelease as jest.Mock).mock.calls[0];
    expect(channels).toEqual(['SLACK_CRM_ANDROID_BUILDS_CHANNEL', 'SLACK_ANDROID_BUILDS_CHANNEL']);
    expect(text).toContain('Duncit CRM Android v1.2.0 (B-45) is on Google Play production as a draft');
    expect(recordMobileAudit).toHaveBeenCalledWith(expect.objectContaining({ app: 'CRM', action: 'RELEASE_FINISHED' }));
  });

  it('logs a failure of the background bookkeeping itself', async () => {
    arrange(buildDoc());
    (AppBuildModel.updateOne as jest.Mock).mockRejectedValueOnce(new Error('mongo down'));
    await pushBuildToPlayStore('b1', 'INTERNAL', 'u');
    await settle();
    expect(logs.server.error).toHaveBeenCalledWith('appBuild', 'playRelease', { error: expect.any(Error), build_no: 'B-45' });
  });
});
