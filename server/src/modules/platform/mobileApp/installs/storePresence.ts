import { logs } from '@observability/log';
import { ttlCache } from '@utils/ttlCache';
import { compareVersions } from '@modules/platform/analytics/clickstream/config/versionMatch';
import { appFilter } from '@modules/platform/appBuild/appBuild.apps';
import { AppBuildModel, type AppBuildApp, type AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MOBILE_APP_IDS } from '@modules/platform/appBuild/appRegistry';
import { readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { playStoreSettings, requirePlayConfig } from '@modules/platform/appBuild/playRelease.service';
import { listAppleReleases } from '@modules/platform/appBuild/storeRelease.apple';
import { listPlayReleases } from '@modules/platform/appBuild/storeRelease.play';
import type { StoreReleaseRow } from '@modules/platform/appBuild/storeRelease.rows';
import { testFlight } from '../testflight';

/**
 * What each store hands out right now, for one app on one platform: the
 * version(s) live in production, and the builds testers can install (Google
 * Play's internal, closed and other testing tracks; TestFlight). Read from the
 * stores themselves — Google Play's tracks and App Store Connect — and kept five
 * minutes, so the Builds table's polling and the Installed versions page never
 * hammer either API. `refresh` reads again at once.
 */

export interface StoreBuildRef {
  version: string;
  build_number: string;
  /** Play's track, `testflight`, or `app_store`. */
  track: string;
  /** A staged Play rollout, 0–100; null when not staged. */
  rollout_pct: number | null;
  /** The build of ours it is, when one matches its build number. */
  build_no: string;
}

export interface StorePresence {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  configured: boolean;
  error: string;
  fetched_at: string;
  /** Live in production: one on the App Store; on Play a completed release and any rollout beside it. */
  live: StoreBuildRef[];
  /** With testers and not live. */
  testing: StoreBuildRef[];
  /** The newest version everyone can update to, or null when none is known. */
  live_version: string | null;
  /** The app's public store page; empty while it is not known. */
  store_url: string;
}

export const PRESENCE_TTL_MS = 5 * 60_000;
// One answer per app and platform, so the public studio list and the Tech pages never push each other out.
const cache = ttlCache<StorePresence>(PRESENCE_TTL_MS, MOBILE_APP_IDS.length * 2);

const PLAY_PAGE = 'https://play.google.com/store/apps/details?id=';
const APP_STORE_PAGE = 'https://apps.apple.com/app/id';
const PLAY_LIVE = new Set(['LIVE', 'ROLLING_OUT']);
const PLAY_TESTING = new Set(['TESTING', 'ROLLING_OUT']);

type Draft = Omit<StoreBuildRef, 'build_no'>;
type Found = Pick<StorePresence, 'store_url' | 'error'> & { live: Draft[]; testing: Draft[] };

/** Play names a release `211631557 (1.87.1575)`; the version is the part in brackets. */
const playVersionOf = (name: string): string => /\(([\d.]+)\)\s*$/.exec(name)?.[1] ?? name;

const refOfPlay = (row: StoreReleaseRow): Draft => ({
  version: playVersionOf(row.version),
  build_number: row.build_number.split(',')[0].trim(),
  track: row.track,
  rollout_pct: row.rollout_pct,
});

async function readPlay(app: AppBuildApp): Promise<Found | null> {
  const play = await playStoreSettings(app);
  if (!play.configured) return null;
  const releases = await listPlayReleases(await requirePlayConfig(app));
  const live = releases.rows.filter((row) => row.track === 'production' && PLAY_LIVE.has(row.status)).map(refOfPlay);
  const liveNumbers = new Set(live.map((ref) => ref.build_number));
  const testing = releases.rows
    .filter((row) => row.track !== 'production' && PLAY_TESTING.has(row.status))
    .map(refOfPlay)
    .filter((ref) => !liveNumbers.has(ref.build_number));
  return { live, testing, store_url: `${PLAY_PAGE}${play.packageName}`, error: '' };
}

async function readApple(app: AppBuildApp): Promise<Found | null> {
  if (!(await readAscConfig(app))) return null;
  const [apple, flight] = await Promise.all([listAppleReleases(app), testFlight(app)]);
  // Apple keeps every version it ever sold as ready; only the newest is the one on sale.
  const [newest] = apple.rows.filter((row) => row.status === 'LIVE').sort((a, b) => compareVersions(b.version, a.version));
  const live: Draft[] = newest
    ? [{ version: newest.version, build_number: newest.build_number, track: 'app_store', rollout_pct: null }]
    : [];
  const testing = flight.builds
    .filter((build) => build.processing_state === 'VALID' && !build.expired && build.build_number !== newest?.build_number)
    .map((build) => ({ version: build.version, build_number: build.build_number, track: 'testflight', rollout_pct: null }));
  // TestFlight answers with its own error rather than throwing; the live version still stands.
  return { live, testing, store_url: `${APP_STORE_PAGE}${apple.appId}`, error: flight.error };
}

/** Our build behind each store entry, by its build number; and its version when the store's name for it is not one. */
async function withBuilds(app: AppBuildApp, platform: AppBuildPlatform, drafts: Draft[]): Promise<StoreBuildRef[]> {
  const numbers = [...new Set(drafts.map((draft) => draft.build_number).filter(Boolean))];
  const builds = numbers.length
    ? await AppBuildModel.find({ ...appFilter(app), platform, build_number: { $in: numbers } }, { build_no: 1, build_number: 1, version: 1 }).lean()
    : [];
  const byNumber = new Map(builds.map((build) => [build.build_number, build]));
  return drafts.map((draft) => {
    const build = byNumber.get(draft.build_number);
    return { ...draft, version: build?.version || draft.version, build_no: build?.build_no ?? '' };
  });
}

/** The version everyone can update to: the newest one rolled out to all; while only a rollout is live, that. */
export function liveVersionOf(live: readonly StoreBuildRef[]): string | null {
  const full = live.filter((ref) => ref.rollout_pct === null || ref.rollout_pct >= 100);
  const [newest] = (full.length ? full : live).map((ref) => ref.version).filter(Boolean).sort((a, b) => compareVersions(b, a));
  return newest ?? null;
}

async function readPresence(app: AppBuildApp, platform: AppBuildPlatform): Promise<StorePresence> {
  const found = platform === 'IOS' ? await readApple(app) : await readPlay(app);
  const base = { app, platform, fetched_at: new Date().toISOString() };
  if (!found) return { ...base, error: '', configured: false, live: [], testing: [], live_version: null, store_url: '' };
  const live = await withBuilds(app, platform, found.live);
  const testing = await withBuilds(app, platform, found.testing);
  return { ...base, error: found.error, configured: true, live, testing, live_version: liveVersionOf(live), store_url: found.store_url };
}

/** One app's presence on one store. A store that cannot be read answers with its error, and is asked again next time. */
export async function storePresence(app: AppBuildApp, platform: AppBuildPlatform, refresh = false): Promise<StorePresence> {
  const key = `${app}:${platform}`;
  if (refresh) cache.forget(key);
  try {
    return await cache.get(key, () => readPresence(app, platform));
  } catch (error_) {
    logs.server.error('mobileApp', 'storePresence', { error: error_, app, platform });
    const error = error_ instanceof Error ? error_.message : String(error_);
    return {
      app,
      platform,
      configured: true,
      error,
      fetched_at: new Date().toISOString(),
      live: [],
      testing: [],
      live_version: null,
      store_url: '',
    };
  }
}
