/**
 * Venue Studio by Duncit (app/venue-app) is the third app built from this
 * repository: a public app for venue owners. Its builds keep to their own rows,
 * workflows and Slack channels, and never pass for the member app or Duncit CRM.
 */
const mockEnv: Record<string, string> = {};
jest.mock('@config/runtimeEnv', () => ({
  ...jest.requireActual('@config/runtimeEnv'),
  getRuntimeEnvValue: jest.fn(async (key: string) => mockEnv[key] ?? ''),
}));
jest.mock('@modules/platform/slack/slack.gateway', () => ({
  ...jest.requireActual('@modules/platform/slack/slack.gateway'),
  postMessage: jest.fn(),
}));
jest.mock('@utils/github-actions', () => ({
  ...jest.requireActual('@utils/github-actions'),
  dispatchWorkflow: jest.fn().mockResolvedValue(undefined),
}));

import { postMessage } from '@modules/platform/slack/slack.gateway';
import { dispatchWorkflow } from '@utils/github-actions';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { appBuildService } from '../../appBuild.service';
import { AppBuildModel } from '../../appBuild.model';

const post = postMessage as jest.Mock;
const dispatch = dispatchWorkflow as jest.Mock;
const user = { id: '64b0000000000000000000bb', email: 'ops@example.com', roles: ['TECH_MANAGER'] } as any;
const APK = { kind: 'APK', name: 'duncit-venue.apk', url: 'https://server.duncit.com/app-builds/duncit-venue.apk', size_mb: 41 };
const IPA = { kind: 'IPA', name: 'duncit-venue.ipa', url: 'https://server.duncit.com/app-builds/duncit-venue.ipa', size_mb: 23 };

const report = (over: Record<string, unknown> = {}) =>
  appBuildService.report(
    {
      platform: 'ANDROID',
      version: '1.0.0',
      workflow_run_id: String(Math.random()).slice(2),
      branch: 'main',
      status: 'SUCCESS',
      artifacts: [APK],
      ...over,
    },
    'ci'
  );

beforeEach(() => {
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
  Object.assign(mockEnv, {
    SERVER_URL: 'https://api.example.test/',
    GITHUB_TOKEN: 'gh-test-token',
    GITHUB_OWNER: 'acme',
    GITHUB_REPO: 'app',
    SLACK_ANDROID_BUILDS_CHANNEL: 'C-ANDROID',
  });
  post.mockReset();
  post.mockResolvedValue({ channel: 'C-X', ts: '1.2' });
  dispatch.mockClear();
});

describe('a Venue Studio build', () => {
  it('is recorded as VENUE and listed apart from the member app and Duncit CRM', async () => {
    const venue = await report({ app: 'VENUE', version: '1.0.0' });
    await report({ app: 'CRM', version: '2.0.0' });
    await report({ version: '9.0.0' });

    expect(venue.app).toBe('VENUE');
    expect((await appBuildService.table('ANDROID', null, null, 'VENUE')).rows.map((r) => r.version)).toEqual(['1.0.0']);
    expect((await appBuildService.table('ANDROID', null, null, null)).rows.map((r) => r.version)).toEqual(['9.0.0']);
    expect((await appBuildService.table('ANDROID', null, null, 'CRM')).rows.map((r) => r.version)).toEqual(['2.0.0']);
  });

  it('refuses an artifact that carries the member app’s or Duncit CRM’s identifier', async () => {
    Object.assign(mockEnv, { GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile', GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm', GOOGLE_PLAY_VENUE_PACKAGE_NAME: 'com.duncit.venuestudio' });
    await expect(report({ app: 'VENUE', bundle_id: 'com.duncit.crm' })).rejects.toThrow('com.duncit.crm is Duncit CRM; it cannot be recorded as Venue Studio.');
    await expect(report({ app: 'VENUE', bundle_id: 'com.duncit.mobile' })).rejects.toThrow('com.duncit.mobile is Duncit; it cannot be recorded as Venue Studio.');
    await expect(report({ app: 'CRM', bundle_id: 'com.duncit.venuestudio' })).rejects.toThrow('com.duncit.venuestudio is Venue Studio; it cannot be recorded as Duncit CRM.');
    expect(await AppBuildModel.countDocuments({})).toBe(0);
    await expect(report({ app: 'VENUE', bundle_id: 'com.duncit.venuestudio' })).resolves.toMatchObject({ app: 'VENUE', bundle_id: 'com.duncit.venuestudio' });
  });
});

describe('announcing a Venue Studio build', () => {
  it('posts a staging build to the Venue Studio staging channel under its own headline', async () => {
    Object.assign(mockEnv, { SLACK_VENUE_ANDROID_BUILDS_CHANNEL: 'C-VENUE', SLACK_VENUE_ANDROID_STAGING_BUILDS_CHANNEL: 'C-VENUE-QA' });
    await report({ app: 'VENUE', app_env: 'STAGING', branch: 'staging' });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ channel: 'C-VENUE-QA' }));
    expect(post.mock.calls[0][0].text).toContain('New Venue Studio Staging Android build v1.0.0');
  });

  it('falls back to its production channel, then to the member app’s channel of the platform', async () => {
    mockEnv.SLACK_IOS_BUILDS_CHANNEL = 'C-IOS';
    await report({ app: 'VENUE', platform: 'IOS', artifacts: [IPA] });
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ channel: 'C-IOS' }));
    mockEnv.SLACK_VENUE_ANDROID_BUILDS_CHANNEL = 'C-VENUE';
    await report({ app: 'VENUE', platform: 'IOS', app_env: 'STAGING', artifacts: [IPA] });
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ channel: 'C-VENUE' }));
  });
});

describe('starting a Venue Studio build from the portal', () => {
  it('dispatches the Venue Studio Android workflow with the artifacts and never a Play submission', async () => {
    const res = await appBuildService.trigger(
      { platform: 'ANDROID', app_env: 'PRODUCTION', app: 'VENUE', artifacts: ['AAB', 'APK'], submit_to_play_store: true },
      user
    );
    expect(res.build).toMatchObject({ app: 'VENUE', requested_artifacts: ['APK', 'AAB'], submit_to_play_store: false });
    expect(dispatch).toHaveBeenCalledWith(
      { token: 'gh-test-token', owner: 'acme', repo: 'app' },
      'studio-android-build.yml',
      'main',
      { app_env: 'production', dispatch_id: res.build.dispatch_id, report_url: 'https://api.example.test/graphql', artifacts: 'APK,AAB', studio: 'venue' }
    );
    expect(res.actions_url).toBe('https://github.com/acme/app/actions/workflows/studio-android-build.yml?query=branch%3Amain');
  });

  it('dispatches the Venue Studio iOS workflow from the staging branch', async () => {
    const res = await appBuildService.trigger({ platform: 'IOS', app_env: 'STAGING', app: 'VENUE', artifacts: ['IPA'] }, user);
    expect(res.build).toMatchObject({ app: 'VENUE', platform: 'IOS', branch: 'staging', submit_to_play_store: false });
    expect(dispatch).toHaveBeenCalledWith(expect.anything(), 'studio-ios-build.yml', 'staging', {
      app_env: 'staging',
      dispatch_id: res.build.dispatch_id,
      report_url: 'https://api.example.test/graphql',
      studio: 'venue',
    });
  });

  it.each([
    ['HOST', 'host'],
    ['CLUB', 'club'],
    ['BRAND', 'brand'],
    ['GIG', 'gig'],
  ] as const)('dispatches the shared studio workflow for %s, naming the studio it builds', async (app, studio) => {
    const res = await appBuildService.trigger({ platform: 'ANDROID', app_env: 'STAGING', app, artifacts: ['APK'] }, user);
    expect(res.build).toMatchObject({ app, submit_to_play_store: false });
    expect(dispatch).toHaveBeenCalledWith(expect.anything(), 'studio-android-build.yml', 'staging', {
      app_env: 'staging',
      dispatch_id: res.build.dispatch_id,
      report_url: 'https://api.example.test/graphql',
      artifacts: 'APK',
      studio,
    });
  });

  it('never names a studio for the member app or Duncit CRM', async () => {
    await appBuildService.trigger({ platform: 'IOS', app_env: 'STAGING', artifacts: ['IPA'] }, user);
    await appBuildService.trigger({ platform: 'IOS', app_env: 'STAGING', app: 'CRM', artifacts: ['IPA'] }, user);
    expect(dispatch.mock.calls.map((call) => call[1])).toEqual(['ios-build.yml', 'crm-ios-build.yml']);
    for (const call of dispatch.mock.calls) expect(call[3]).not.toHaveProperty('studio');
  });
});

describe('the Venue Studio channels on the settings page', () => {
  it('reads both channels, and writes only the ones it was given, trimmed', async () => {
    Object.assign(mockEnv, { SLACK_VENUE_ANDROID_BUILDS_CHANNEL: ' C-VENUE ', SLACK_VENUE_ANDROID_STAGING_BUILDS_CHANNEL: '' });
    expect(await appBuildService.settings('VENUE')).toMatchObject({ venue_channel: 'C-VENUE', venue_staging_channel: null });

    const entry = await EnvEntryModel.create({
      name: 'Slack',
      category: 'SLACK',
      is_default: true,
      is_active: true,
      config: { venue_android_builds_channel: 'C-KEEP' },
    });
    await appBuildService.updateSettings({ venue_staging_channel: ' C-QA ' });
    let stored = await EnvEntryModel.findById(entry._id).lean<any>();
    expect(stored.config).toMatchObject({ venue_android_builds_channel: 'C-KEEP', venue_android_staging_builds_channel: 'C-QA' });

    await appBuildService.updateSettings({ venue_channel: null });
    stored = await EnvEntryModel.findById(entry._id).lean<any>();
    expect(stored.config.venue_android_builds_channel).toBe('');
  });
});

describe('every app’s own channels on the settings page', () => {
  it('lists each app with channels of its own, in the registry’s order, trimmed and blank as null', async () => {
    Object.assign(mockEnv, {
      SLACK_CRM_ANDROID_BUILDS_CHANNEL: 'C-CRM',
      SLACK_VENUE_ANDROID_BUILDS_CHANNEL: ' C-VENUE ',
      SLACK_HOST_ANDROID_BUILDS_CHANNEL: 'C-HOST',
      SLACK_HOST_ANDROID_STAGING_BUILDS_CHANNEL: 'C-HOST-QA',
      SLACK_GIG_ANDROID_STAGING_BUILDS_CHANNEL: '   ',
    });
    const settings = await appBuildService.settings(null);
    expect(settings.app_channels).toEqual([
      { app: 'CRM', channel: 'C-CRM', staging_channel: null },
      { app: 'VENUE', channel: 'C-VENUE', staging_channel: null },
      { app: 'HOST', channel: 'C-HOST', staging_channel: 'C-HOST-QA' },
      { app: 'CLUB', channel: null, staging_channel: null },
      { app: 'BRAND', channel: null, staging_channel: null },
      { app: 'GIG', channel: null, staging_channel: null },
    ]);
    // The deprecated venue fields read the very same values.
    expect(settings).toMatchObject({ venue_channel: 'C-VENUE', venue_staging_channel: null });
  });

  it('saves one app’s pair in its own fields, leaving out what it was not given', async () => {
    const entry = await EnvEntryModel.create({
      name: 'Slack',
      category: 'SLACK',
      is_default: true,
      is_active: true,
      config: { host_android_staging_builds_channel: 'C-KEEP', venue_android_builds_channel: 'C-VENUE' },
    });
    await appBuildService.updateSettings({ app_channel: { app: 'HOST', channel: ' C-HOST ' } });
    let stored = await EnvEntryModel.findById(entry._id).lean<any>();
    expect(stored.config).toMatchObject({
      host_android_builds_channel: 'C-HOST',
      host_android_staging_builds_channel: 'C-KEEP',
      venue_android_builds_channel: 'C-VENUE',
    });

    await appBuildService.updateSettings({ app_channel: { app: 'HOST', staging_channel: null } });
    stored = await EnvEntryModel.findById(entry._id).lean<any>();
    expect(stored.config).toMatchObject({ host_android_builds_channel: 'C-HOST', host_android_staging_builds_channel: '' });
  });

  it('writes Venue Studio’s entry to the fields venue_channel uses', async () => {
    const entry = await EnvEntryModel.create({ name: 'Slack', category: 'SLACK', is_default: true, is_active: true, config: {} });
    await appBuildService.updateSettings({ app_channel: { app: 'VENUE', channel: 'C-V', staging_channel: 'C-VQ' } });
    const stored = await EnvEntryModel.findById(entry._id).lean<any>();
    expect(stored.config).toMatchObject({ venue_android_builds_channel: 'C-V', venue_android_staging_builds_channel: 'C-VQ' });
  });

  it('refuses the member app, which announces per platform, and saves nothing', async () => {
    const entry = await EnvEntryModel.create({ name: 'Slack', category: 'SLACK', is_default: true, is_active: true, config: { android_builds_channel: 'C-A' } });
    await expect(appBuildService.updateSettings({ app_channel: { app: 'DUNCIT', channel: 'C-X' } })).rejects.toMatchObject({
      message: 'The member app announces per platform: set android_channel and ios_channel instead.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    const stored = await EnvEntryModel.findById(entry._id).lean<any>();
    expect(stored.config).toEqual({ android_builds_channel: 'C-A' });
  });
});
