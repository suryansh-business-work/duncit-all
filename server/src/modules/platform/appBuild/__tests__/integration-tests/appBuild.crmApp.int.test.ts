/**
 * The Duncit CRM app is built from the same repository as the member app. Its
 * builds must stay out of the member app's table, changelog base and store
 * pushes, announce on their own Slack channel, and be downloadable by CRM staff.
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

import type { GraphQLContext } from '@context';
import { postMessage } from '@modules/platform/slack/slack.gateway';
import { appBuildService } from '../../appBuild.service';
import { appBuildResolvers } from '../../appBuild.resolver';
import { AppBuildModel } from '../../appBuild.model';
import { releasableBuild } from '../../releaseGuards';

const post = postMessage as jest.Mock;
const crmStaff = { user: { id: 'crm-1', roles: ['CRM_MANAGER'] } } as unknown as GraphQLContext;
const member = { user: { id: 'u-1', roles: ['USER'] } } as unknown as GraphQLContext;

const APK_URL = 'https://server.duncit.com/app-builds/duncit-crm.apk';
const APK = { kind: 'APK', name: 'duncit-crm.apk', url: APK_URL, size_mb: 40.5 };
const AAB = { kind: 'AAB', name: 'duncit-crm.aab', url: 'https://server.duncit.com/app-builds/duncit-crm.aab', size_mb: 31.2 };
const IPA = { kind: 'IPA', name: 'duncit-crm.ipa', url: 'https://server.duncit.com/app-builds/duncit-crm.ipa', size_mb: 22.4 };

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
  mockEnv.SLACK_ANDROID_BUILDS_CHANNEL = 'C-ANDROID';
  post.mockReset();
  post.mockResolvedValue({ channel: 'C-X', ts: '1.2' });
});

describe('the app a build belongs to', () => {
  it('is CRM when the reporter says so, and the member app when it says nothing', async () => {
    const crm = await report({ app: 'CRM' });
    const legacy = await report();
    expect(crm.app).toBe('CRM');
    expect(legacy.app).toBe('DUNCIT');
  });

  it('cannot be moved to the other app by a later report of the same dispatch', async () => {
    await report({ app: 'CRM', dispatch_id: 'd-900', status: 'RUNNING' });
    await expect(report({ app: 'DUNCIT', dispatch_id: 'd-900' })).rejects.toThrow('This report is for Duncit, but');
    expect(await AppBuildModel.countDocuments({ dispatch_id: 'd-900' })).toBe(1);
  });

  it('lands a report that names no app (an older reporter) on the row of its run', async () => {
    const started = await report({ app: 'CRM', workflow_run_id: '900', status: 'RUNNING' });
    const finished = await report({ app: undefined, workflow_run_id: '900' });
    expect(finished.build_no).toBe(started.build_no);
    expect(finished.app).toBe('CRM');
  });

  it('gives each app its own row when one run builds several (the studio matrix)', async () => {
    const studios = ['VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'];
    // Every job reports its start under the same run id, in whatever order the runners get to it.
    const started = await Promise.all(studios.map((app) => report({ app, workflow_run_id: '901', status: 'RUNNING' })));
    const finished = [];
    for (const app of [...studios].reverse()) finished.push(await report({ app, workflow_run_id: '901' }));

    expect(new Set(started.map((row) => row.build_no)).size).toBe(5);
    for (const row of finished) {
      expect(row.build_no).toBe(started[studios.indexOf(row.app)].build_no);
      expect(row.status).toBe('SUCCESS');
    }
    expect(await AppBuildModel.countDocuments({ workflow_run_id: '901' })).toBe(5);
  });

  it('keeps a member-app report of a run apart from the CRM row of that run', async () => {
    const crm = await report({ app: 'CRM', workflow_run_id: '902', status: 'RUNNING' });
    const member = await report({ app: 'DUNCIT', workflow_run_id: '902' });
    expect(member.build_no).not.toBe(crm.build_no);
    expect(member.app).toBe('DUNCIT');
    expect((await AppBuildModel.findOne({ build_no: crm.build_no }))?.app).toBe('CRM');
  });

  it('keeps each app to its own table; rows from before the field count as the member app', async () => {
    await report({ app: 'CRM', version: '1.0.0' });
    await report({ version: '9.9.9' });
    await AppBuildModel.collection.insertOne({
      build_no: 'DUN-BLD-LEGACY',
      platform: 'ANDROID',
      status: 'SUCCESS',
      version: '0.1.0',
      artifacts: [],
      commits: [],
      stages: [],
      play_releases: [],
      app_store_releases: [],
      created_at: new Date(),
    });

    const crm = await appBuildService.table('ANDROID', null, null, 'CRM');
    const memberApp = await appBuildService.table('ANDROID', null, null, null);

    expect(crm.rows.map((r) => r.version)).toEqual(['1.0.0']);
    expect(memberApp.rows.map((r) => r.version).sort()).toEqual(['0.1.0', '9.9.9']);
    expect(memberApp.rows.every((r) => r.app === 'DUNCIT')).toBe(true);
  });
});

describe('a row with empty values in the newer fields', () => {
  it('still reads: no fingerprint, no rollout and not a draft', async () => {
    await AppBuildModel.collection.insertOne({
      build_no: 'DUN-BLD-NULLS',
      platform: 'ANDROID',
      status: 'SUCCESS',
      version: '0.2.0',
      signing_fingerprint: null,
      artifacts: [],
      commits: [],
      stages: [],
      play_releases: [{ track: 'PRODUCTION', status: 'RELEASED', version_code: '7', rollout_pct: null, draft: null, started_at: new Date('2026-01-01T00:00:00Z') }],
      app_store_releases: [],
      created_at: new Date(),
    });
    const { rows } = await appBuildService.table('ANDROID', null, null, null);
    expect(rows[0]).toMatchObject({ build_no: 'DUN-BLD-NULLS', signing_fingerprint: '' });
    expect(rows[0].play_releases[0]).toMatchObject({ version_code: '7', rollout_pct: null, draft: false });
  });
});

describe('the last report on the settings page', () => {
  it('is the named application’s own, and the newest of both when none is named', async () => {
    await report({ app: 'CRM' });
    await AppBuildModel.collection.updateMany({ app: 'CRM' }, { $set: { created_at: new Date('2026-01-01T00:00:00Z'), reported_by: 'crm-ci' } });
    await report();
    await AppBuildModel.collection.updateMany({ app: 'DUNCIT' }, { $set: { created_at: new Date('2026-02-01T00:00:00Z'), reported_by: 'member-ci' } });
    expect(await appBuildService.settings('CRM')).toMatchObject({ last_reported_by: 'crm-ci', last_reported_at: '2026-01-01T00:00:00.000Z' });
    expect(await appBuildService.settings('DUNCIT')).toMatchObject({ last_reported_by: 'member-ci' });
    expect(await appBuildService.settings()).toMatchObject({ last_reported_by: 'member-ci' });
  });
});

describe('announcing a CRM build', () => {
  it('posts to the CRM channel under a Duncit CRM headline', async () => {
    mockEnv.SLACK_CRM_ANDROID_BUILDS_CHANNEL = 'C-CRM';
    await report({ app: 'CRM', app_env: 'STAGING', branch: 'staging' });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ channel: 'C-CRM' }));
    expect(post.mock.calls[0][0].text).toContain('New Duncit CRM Staging Android build v1.0.0');
  });

  it('falls back to the Android builds channel until a CRM channel is chosen', async () => {
    await report({ app: 'CRM' });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ channel: 'C-ANDROID' }));
  });

  it('posts CRM iOS builds to the same CRM channel, and to the iOS builds channel until one is chosen', async () => {
    mockEnv.SLACK_IOS_BUILDS_CHANNEL = 'C-IOS';
    await report({ app: 'CRM', platform: 'IOS', artifacts: [IPA] });
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ channel: 'C-IOS' }));
    expect(post.mock.calls[0][0].text).toContain('New Duncit CRM iOS build v1.0.0');
    mockEnv.SLACK_CRM_ANDROID_BUILDS_CHANNEL = 'C-CRM';
    await report({ app: 'CRM', platform: 'IOS', artifacts: [IPA] });
    expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ channel: 'C-CRM' }));
  });

  it('leaves the member app’s announcements exactly as they were', async () => {
    mockEnv.SLACK_CRM_ANDROID_BUILDS_CHANNEL = 'C-CRM';
    await report();
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ channel: 'C-ANDROID' }));
    expect(post.mock.calls[0][0].text).toContain('New Android build v1.0.0');
  });
});

describe('crmAppDownload', () => {
  it('offers the newest successful APK of each environment', async () => {
    await report({ app: 'CRM', version: '1.0.0' });
    await report({ app: 'CRM', version: '1.0.1', build_number: '12' });
    await report({ app: 'CRM', version: '1.0.2', status: 'FAILED', artifacts: [] });
    await report({ app: 'CRM', version: '0.9.0', app_env: 'STAGING' });
    await report({ version: '5.0.0' });

    const download = await appBuildResolvers.Query.crmAppDownload({}, {}, crmStaff);

    expect(download.production).toMatchObject({
      version: '1.0.1',
      build_number: '12',
      platform: 'ANDROID',
      apk_url: APK_URL,
      size_mb: 40.5,
      app_env: 'PRODUCTION',
    });
    expect(download.staging).toMatchObject({ version: '0.9.0', app_env: 'STAGING' });
  });

  it('lists the AAB beside the APK, and skips a build that stored no APK', async () => {
    await report({ app: 'CRM', version: '2.0.0', artifacts: [APK, AAB] });
    await report({ app: 'CRM', version: '2.0.1', artifacts: [{ ...APK, url: '', error: 'disk full' }, AAB] });

    const { production } = await appBuildService.crmDownload();

    expect(production).toMatchObject({ version: '2.0.0', apk_url: APK_URL, size_mb: 40.5 });
    expect(production?.artifacts.map((a) => [a.kind, a.url, a.size_mb])).toEqual([
      ['APK', APK_URL, 40.5],
      ['AAB', AAB.url, 31.2],
    ]);
  });

  it('offers the newest iOS IPA of each environment, apart from Android', async () => {
    await report({ app: 'CRM', platform: 'IOS', version: '3.0.0', build_number: '700', artifacts: [IPA] });
    await report({ app: 'CRM', platform: 'IOS', version: '2.9.0', app_env: 'STAGING', artifacts: [IPA] });
    await report({ platform: 'IOS', version: '8.0.0', artifacts: [IPA] });

    const download = await appBuildService.crmDownload();

    expect(download.production).toBeNull();
    expect(download.ios_production).toMatchObject({
      version: '3.0.0',
      build_number: '700',
      platform: 'IOS',
      apk_url: '',
      size_mb: 22.4,
      app_env: 'PRODUCTION',
    });
    expect(download.ios_production?.artifacts.map((a) => a.kind)).toEqual(['IPA']);
    expect(download.ios_staging).toMatchObject({ version: '2.9.0', app_env: 'STAGING' });
  });

  it('is null for an environment with no CRM build yet', async () => {
    await report({ version: '5.0.0' });
    expect(await appBuildService.crmDownload()).toEqual({
      production: null,
      staging: null,
      ios_production: null,
      ios_staging: null,
    });
  });

  it('is CRM staff only', () => {
    expect(() => appBuildResolvers.Query.crmAppDownload({}, {}, member)).toThrow('Access Denied');
  });
});

describe('a report’s identity', () => {
  beforeEach(() => Object.assign(mockEnv, { GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile', GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm' }));

  it('refuses an artifact that carries the other application’s identifier', async () => {
    await expect(report({ app: 'CRM', bundle_id: 'com.duncit.mobile' })).rejects.toThrow('com.duncit.mobile is Duncit; it cannot be recorded as Duncit CRM.');
    await expect(report({ app: 'DUNCIT', bundle_id: 'com.duncit.crm' })).rejects.toThrow('cannot be recorded as Duncit.');
    expect(await AppBuildModel.countDocuments({})).toBe(0);
  });

  it('keeps the signing fingerprint the runner read, through the reports that do not carry it', async () => {
    await report({ app: 'CRM', workflow_run_id: '77', bundle_id: 'com.duncit.crm', signing_fingerprint: ' AA:BB ', status: 'RUNNING' });
    const finished = await report({ app: 'CRM', workflow_run_id: '77', bundle_id: 'com.duncit.crm' });
    expect(finished.signing_fingerprint).toBe('AA:BB');
  });
});

describe('store pushes', () => {
  it('take a CRM build as its own app’s: the release policy, not the app, decides where it may go', async () => {
    const crm = await report({ app: 'CRM' });
    const build = await releasableBuild(crm.id, 'ANDROID', 'Google Play');
    expect(build.app).toBe('CRM');
  });
});
