/**
 * Analytics › App releases against a real database: the member app's builds and
 * releases on both stores, with Duncit CRM's builds counted beside them and
 * never among them.
 */
import { AppBuildModel } from '@modules/platform/appBuild/appBuild.model';
import { BrandingModel } from '@modules/platform/settings/settings.model';
import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';
import { appReleaseAnalytics } from '../../entity/appReleases.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

/** A push to a store; `null` while it is still going. */
const pushed = (track: string, finishedDaysAgo: number | null, status = 'RELEASED') => ({
  track,
  status,
  started_at: ago(finishedDaysAgo ?? 1),
  finished_at: finishedDaysAgo === null ? null : ago(finishedDaysAgo),
});

let serial = 0;
/** A build as it was stored before the CRM app existed: no app, no store releases. */
const legacyBuild = (platform: 'ANDROID' | 'IOS', daysAgo: number, over: Record<string, unknown> = {}) => {
  serial += 1;
  return {
    build_no: `DUN-BLD-${serial}`,
    platform,
    status: 'SUCCESS',
    version: '2.0.0',
    duration_seconds: 600,
    trigger_source: 'PUSH',
    app_env: 'PRODUCTION',
    created_at: ago(daysAgo),
    ...over,
  };
};
const build = (platform: 'ANDROID' | 'IOS', daysAgo: number, over: Record<string, unknown> = {}) =>
  legacyBuild(platform, daysAgo, { app: 'DUNCIT', play_releases: [], app_store_releases: [], ...over });

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(page.breakdowns.find((b) => b.key === key)?.slices.map((s) => [s.key, s.value]) ?? []);

describe('appReleaseAnalytics', () => {
  beforeEach(async () => {
    await AppBuildModel.collection.insertMany([
      build('ANDROID', 2, { play_releases: [pushed('INTERNAL', 2), pushed('CLOSED', 1), pushed('PRODUCTION', null, 'PUSHING')] }),
      build('ANDROID', 3, { play_releases: [pushed('PRODUCTION', 1), pushed('PRODUCTION', 1, 'FAILED')] }),
      build('IOS', 3, { app_store_releases: [pushed('TESTFLIGHT', 2), pushed('APP_STORE', 1)] }),
      build('IOS', 4, { status: 'FAILED', duration_seconds: 60 }),
      build('IOS', 1, { status: 'QUEUED', version: '', trigger_source: 'PORTAL', app_env: 'STAGING' }),
      legacyBuild('ANDROID', 5, { version: '1.9.0' }),
      // Duncit CRM, on the same version and released to its own private listing.
      build('ANDROID', 2, { app: 'CRM', play_releases: [pushed('INTERNAL', 1)] }),
      build('IOS', 2, { app: 'CRM', status: 'FAILED', app_store_releases: [pushed('TESTFLIGHT', 1)] }),
      // Venue Studio, counted as an app of its own and never as the member app.
      build('IOS', 2, { app: 'VENUE' }),
      // The period before.
      build('ANDROID', 40, { version: '1.8.0', play_releases: [pushed('INTERNAL', 38)] }),
      build('IOS', 41, { version: '1.8.0', app_store_releases: [pushed('TESTFLIGHT', 39)] }),
      build('ANDROID', 42, { app: 'CRM' }),
    ]);
    await BrandingModel.collection.insertOne({ singleton_key: 'branding', app_latest_version: '2.0.0' });
    await TelemetryLogModel.collection.insertMany([
      { level: 'error', source: 'mobileApp:android', client: { app_version: '2.0.0' }, created_at: ago(1) },
      { level: 'error', source: 'crmApp:android', client: { app_version: '2.0.0' }, created_at: ago(1) },
    ]);
  });

  it('counts the member app’s builds, with Duncit CRM’s beside them', async () => {
    const page = await appReleaseAnalytics(window);

    expect(kpi(page, 'app_builds')).toMatchObject({ value: 6, previous: 2 });
    expect(kpi(page, 'app_android_builds')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'app_ios_builds')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'app_crm_builds')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'app_failed_builds')?.value).toBe(1);
    // Four of the five finished builds; the CRM's failure is not this app's.
    expect(kpi(page, 'app_build_success_rate')?.value).toBe(80);
    expect(kpi(page, 'app_native_errors')?.value).toBe(1);
    expect(slices(page, 'app_builds_by_app')).toEqual({ DUNCIT: 6, CRM: 2, VENUE: 1, HOST: 0, CLUB: 0, BRAND: 0, GIG: 0 });
    expect(slices(page, 'app_builds_by_status')).toEqual({ SUCCESS: 4, FAILED: 1, IN_PROGRESS: 1 });
  });

  it('counts accepted pushes to both stores by track, closed testing included', async () => {
    const page = await appReleaseAnalytics(window);

    expect(kpi(page, 'app_store_releases')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'app_production_releases')).toMatchObject({ value: 1, previous: 0 });
    expect(kpi(page, 'app_apple_releases')).toMatchObject({ value: 2, previous: 1 });
    expect(slices(page, 'app_releases_by_track')).toEqual({ INTERNAL: 1, CLOSED: 1, PRODUCTION: 1, TESTFLIGHT: 1, APP_STORE: 1 });
  });

  it('says whether the latest version reached a store, whichever store it was', async () => {
    const page = await appReleaseAnalytics(window);

    expect(kpi(page, 'app_latest_version_builds')?.value).toBe(3);
    expect(kpi(page, 'app_latest_version_released')?.value).toBe(3);
    const [newest, older] = page.leaderboard?.rows ?? [];
    expect(newest).toMatchObject({ name: '2.0.0', values: [2, 2, 1, 600_000, 3, 1] });
    expect(older).toMatchObject({ name: '1.9.0', values: [1, 0, 0, 600_000, 0, 0] });
  });

  it('opens each app’s own workspace in Tech', async () => {
    const page = await appReleaseAnalytics(window);

    expect(kpi(page, 'app_android_builds')?.link).toEqual({ surface: 'tech', path: '/mobile-apps/duncit/android/builds' });
    expect(kpi(page, 'app_ios_builds')?.link).toEqual({ surface: 'tech', path: '/mobile-apps/duncit/ios/builds' });
    expect(kpi(page, 'app_crm_builds')?.link).toEqual({ surface: 'tech', path: '/mobile-apps/duncit-crm/android/builds' });
  });

  it('reads zero, and no latest version, with nothing built', async () => {
    await Promise.all([
      AppBuildModel.collection.deleteMany({}),
      BrandingModel.collection.deleteMany({}),
      TelemetryLogModel.collection.deleteMany({}),
    ]);
    const page = await appReleaseAnalytics(window);

    expect(page.kpis.every((k) => k.value === 0 && k.previous === 0)).toBe(true);
    expect(kpi(page, 'app_latest_version_builds')).toBeUndefined();
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
