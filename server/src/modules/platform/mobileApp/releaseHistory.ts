import { clip } from '@utils/slack-blocks';
import { badInput } from '@modules/platform/appBuild/releaseGuards';
import { appFilter, appOf } from '@modules/platform/appBuild/appBuild.apps';
import {
  AppBuildModel,
  type AppBuildApp,
  type AppBuildPlatform,
  type IAppBuild,
} from '@modules/platform/appBuild/appBuild.model';
import { MOBILE_APPS, appleTarget, playTarget, type MobileReleaseTarget } from '@modules/platform/appBuild/appRegistry';
import { changeRollout, type RolloutAction } from '@modules/platform/appBuild/googlePlay.gateway';
import { requirePlayConfig } from '@modules/platform/appBuild/playRelease.service';
import { ROLLOUT_PCT } from '@modules/platform/appBuild/store.limits';
import { appleEntryState, playEntryState, pubReleaseRecord } from '@modules/platform/appBuild/releaseEntryState';
import type { MobileReleaseState } from '@modules/platform/appBuild/storeRelease.rows';
import { recordMobileAudit } from './mobileApp.audit';

/**
 * Every push this server made of one app to one store, newest first — the
 * record of what was sent, by whom and how it ended. What the store made of it
 * afterwards is on the live Releases table beside it.
 */

/** The newest builds that carry pushes; enough for years of releases and bounded all the same. */
const MAX_BUILDS = 300;

export interface MobileReleaseEntry {
  id: string;
  build_id: string;
  build_no: string;
  version: string;
  build_number: string;
  target: MobileReleaseTarget;
  state: MobileReleaseState;
  distribution: string;
  organizations: string[];
  release_notes: string;
  /** What the store filed it under: a Play version code, an Apple build or version id. */
  provider_id: string;
  rollout_pct: number | null;
  error: string;
  by: string;
  started_at: string;
  finished_at: string | null;
}

const base = (build: IAppBuild, kind: string, index: number) => ({
  id: `${String(build._id)}:${kind}:${index}`,
  build_id: String(build._id),
  build_no: build.build_no,
  version: build.version,
  build_number: build.build_number,
});

const playEntries = (build: IAppBuild): MobileReleaseEntry[] =>
  build.play_releases.map((r, index) => ({
    ...base(build, 'play', index),
    ...pubReleaseRecord(r),
    target: playTarget(r.track),
    state: playEntryState(r),
    provider_id: r.version_code,
    rollout_pct: r.rollout_pct ?? null,
    error: r.error,
    by: r.by,
    started_at: r.started_at.toISOString(),
    finished_at: r.finished_at?.toISOString() ?? null,
  }));

const appleEntries = (build: IAppBuild): MobileReleaseEntry[] =>
  build.app_store_releases.map((r, index) => ({
    ...base(build, 'apple', index),
    ...pubReleaseRecord(r),
    target: appleTarget(r.track),
    state: appleEntryState(r),
    provider_id: r.version_id || r.asc_build_id,
    rollout_pct: null,
    error: r.error,
    by: r.by,
    started_at: r.started_at.toISOString(),
    finished_at: r.finished_at?.toISOString() ?? null,
  }));

export async function mobileReleaseHistory(app: AppBuildApp, platform: AppBuildPlatform): Promise<MobileReleaseEntry[]> {
  const field = platform === 'IOS' ? 'app_store_releases' : 'play_releases';
  const builds = await AppBuildModel.find({ ...appFilter(app), platform, [`${field}.0`]: { $exists: true } })
    .sort({ created_at: -1 })
    .limit(MAX_BUILDS);
  const entries = builds.flatMap(platform === 'IOS' ? appleEntries : playEntries);
  entries.sort((a, b) => b.started_at.localeCompare(a.started_at));
  return entries;
}

export interface RolloutInput {
  action: RolloutAction;
  rollout_pct?: number | null;
}

/** Halt, resume, widen or finish the member app's staged rollout on Google Play. */
export async function changePlayRollout(app: AppBuildApp, input: RolloutInput, by: string): Promise<string[]> {
  const definition = MOBILE_APPS[appOf(app)];
  if (!definition.stagedRollout) throw badInput(`${definition.name} has no staged rollout.`);
  const pct = input.rollout_pct ?? null;
  if (input.action === 'SET' && (pct === null || !Number.isInteger(pct) || pct < ROLLOUT_PCT.min || pct > ROLLOUT_PCT.maxStaged)) {
    throw badInput(`A staged rollout is a whole percentage from ${ROLLOUT_PCT.min} to ${ROLLOUT_PCT.maxStaged}.`);
  }
  const cfg = await requirePlayConfig(definition.app);
  let codes: string[];
  try {
    codes = await changeRollout(cfg, input.action, pct === null ? null : pct / 100);
  } catch (err) {
    throw badInput(clip(err instanceof Error ? err.message : String(err), 500));
  }
  const share = pct === null ? '' : ` ${pct}%`;
  await recordMobileAudit({
    app: definition.app,
    platform: 'ANDROID',
    action: 'ROLLOUT_CHANGED',
    summary: `${input.action}${share} · ${codes.join(', ')}`,
    actor: by,
  });
  return codes;
}
