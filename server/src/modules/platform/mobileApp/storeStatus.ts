import { logs } from '@observability/log';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MOBILE_APP_LIST } from '@modules/platform/appBuild/appRegistry';
import type { ReleaseStore } from '@modules/platform/appBuild/storeRelease.model';
import type { MobileReleaseState, StoreReleaseStatus } from '@modules/platform/appBuild/storeRelease.rows';
import { storeReleases, type StoreReleasePage } from '@modules/platform/appBuild/storeRelease.service';
import { storePresence } from './installs/storePresence';
import { MobileAppAuditModel } from './mobileApp.model';
import { mobileAppState } from './mobileApp.state';
import { checklistFor } from './storeChecklist';
import type { ReleaseCheck } from './releaseCheck';

/**
 * The Status table: every application on Android and iOS in one list — its
 * version, what the store says about it, when it was last sent, and what the
 * pre-flight check would stop a release on. Each row is read from the stores
 * themselves; a store or a check that cannot be read puts its reason in the
 * row, never an empty cell that looks fine.
 */

export interface StoreStatusRow {
  app: AppBuildApp;
  app_name: string;
  platform: AppBuildPlatform;
  store: ReleaseStore;
  configured: boolean;
  /** The release the row is about: one in flight first, then the live one. Empty when the store lists none. */
  version: string;
  build_number: string;
  /** The shared vocabulary; null when the store lists no release. */
  state: MobileReleaseState | null;
  /** The store's own word for it. */
  store_state: string;
  rollout_pct: number | null;
  /** The newest version everyone can update to; empty when none is known. */
  live_version: string;
  last_submit_at: string | null;
  availability: string;
  blockers: ReleaseCheck[];
  warning_count: number;
  /** Why the store or the check could not be read; empty when both were. */
  error: string;
  fetched_at: string;
}

const STORE_OF: Record<AppBuildPlatform, ReleaseStore> = { ANDROID: 'GOOGLE_PLAY', IOS: 'APP_STORE' };
const BATCH = 3;

// What needs a person's eye comes before what is simply live, and that before history.
const IN_FLIGHT = new Set<StoreReleaseStatus>(['PREPARING', 'WAITING', 'IN_REVIEW', 'APPROVED', 'ROLLING_OUT', 'HALTED', 'REJECTED']);

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** The row to show: the first one in flight, else the first live or in testing, else the newest. */
export function headlineRow(rows: StoreReleasePage['rows']): StoreReleasePage['rows'][number] | undefined {
  return rows.find((row) => IN_FLIGHT.has(row.status)) ?? rows.find((row) => row.status === 'LIVE' || row.status === 'TESTING') ?? rows[0];
}

const later = (a: string | null, b: string | null): string | null => {
  if (!a || !b) return a ?? b;
  return new Date(a) > new Date(b) ? a : b;
};

/** When each application's release was last started from the portal, keyed `<app>:<platform>`. */
async function lastStarted(): Promise<Map<string, string>> {
  const found: { _id: { app: AppBuildApp; platform: AppBuildPlatform }; at: Date }[] = await MobileAppAuditModel.aggregate([
    { $match: { action: 'RELEASE_STARTED' } },
    { $group: { _id: { app: '$app', platform: '$platform' }, at: { $max: '$created_at' } } },
  ]);
  return new Map(found.map((entry) => [`${entry._id.app}:${entry._id.platform}`, entry.at.toISOString()]));
}

async function checklistOf(app: AppBuildApp, platform: AppBuildPlatform): Promise<Pick<StoreStatusRow, 'blockers' | 'warning_count' | 'error'>> {
  try {
    const { items } = await checklistFor(app, platform);
    return { blockers: items.filter((item) => item.status === 'BLOCK'), warning_count: items.filter((item) => item.status === 'WARN').length, error: '' };
  } catch (err) {
    logs.server.error('mobileApp', 'storeStatusChecklist', { error: err, app, platform });
    return { blockers: [], warning_count: 0, error: errorText(err) };
  }
}

async function rowOf(app: AppBuildApp, name: string, platform: AppBuildPlatform, refresh: boolean, started: Map<string, string>): Promise<StoreStatusRow> {
  const store = STORE_OF[platform];
  const [page, presence, checklist, state] = await Promise.all([
    storeReleases(store, app),
    storePresence(app, platform, refresh),
    checklistOf(app, platform),
    mobileAppState(app, platform),
  ]);
  const headline = headlineRow(page.rows);
  return {
    app,
    app_name: name,
    platform,
    store,
    configured: page.configured,
    version: headline?.version ?? '',
    build_number: headline?.build_number ?? '',
    state: headline?.release_state ?? null,
    store_state: headline?.state ?? '',
    rollout_pct: headline?.rollout_pct ?? null,
    live_version: presence.live_version ?? '',
    last_submit_at: later(headline?.submitted_at ?? null, started.get(`${app}:${platform}`) ?? null),
    availability: state.availability,
    ...checklist,
    error: page.error || checklist.error,
    fetched_at: page.fetched_at,
  };
}

/** A row that could not be built at all still answers, with why. */
const failedRow = (app: AppBuildApp, name: string, platform: AppBuildPlatform, err: unknown): StoreStatusRow => ({
  app,
  app_name: name,
  platform,
  store: STORE_OF[platform],
  configured: false,
  version: '',
  build_number: '',
  state: null,
  store_state: '',
  rollout_pct: null,
  live_version: '',
  last_submit_at: null,
  availability: '',
  blockers: [],
  warning_count: 0,
  error: errorText(err),
  fetched_at: new Date().toISOString(),
});

/** Every application on both platforms, read in small batches so the stores and the checks are not hit all at once. */
export async function storeStatusTable(refresh = false): Promise<StoreStatusRow[]> {
  const started = await lastStarted();
  const targets = MOBILE_APP_LIST.flatMap((definition) => (['ANDROID', 'IOS'] as const).map((platform) => ({ app: definition.app, name: definition.name, platform })));
  const rows: StoreStatusRow[] = [];
  for (let from = 0; from < targets.length; from += BATCH) {
    const batch = targets.slice(from, from + BATCH);
    rows.push(
      ...(await Promise.all(
        batch.map((target) =>
          rowOf(target.app, target.name, target.platform, refresh, started).catch((err: unknown) => {
            logs.server.error('mobileApp', 'storeStatusRow', { error: err, app: target.app, platform: target.platform });
            return failedRow(target.app, target.name, target.platform, err);
          })
        )
      ))
    );
  }
  return rows;
}
