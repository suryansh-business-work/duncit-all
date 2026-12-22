import { logs } from '@observability/log';
import { parseServiceAccount } from '@utils/googleServiceAccount';
import { clip } from '@utils/slack-blocks';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import {
  assertConfirmed,
  assertReleasePolicy,
  releaseRecord,
  type ReleaseConfirmation,
} from '@modules/platform/mobileApp/releasePolicy';
import { acquireReleaseLock, freeReleaseLock } from '@modules/platform/mobileApp/releaseLock';
import { appLabel, appOf, releaseChannelKeys } from './appBuild.apps';
import { configuredIdentifier, isProductionTarget, MOBILE_APPS, playAccountJson, playTarget } from './appRegistry';
import { AppBuildModel, type AppBuildApp, type IAppBuild, type PlayStoreTrack } from './appBuild.model';
import {
  releaseBundle,
  type PlayConfig,
  type PlayTrack,
  type ReleaseExtras,
} from './googlePlay.gateway';
import { applyPlayListing, playListingOf, type PlayListing } from './googlePlayListing';
import { ROLLOUT_PCT } from './store.limits';
import { getStoreListing, requirePlayListing } from './storeListing.service';
import { announceRelease, badInput, releasableBuild, storedArtifactPath } from './releaseGuards';
import { markResubmitted } from './storeRelease.resubmitted';

/**
 * Pushing a build's stored AAB to Google Play from the Tech portal.
 *
 * The build row is the record: every press appends a release entry, the
 * mutation answers the moment that entry says PUSHING, and the upload and
 * commit run behind it. A GraphQL request that waited for Google would sit
 * behind the proxy's timeout on exactly the pushes that matter — a 50 MB
 * upload plus a production commit — and a request that times out AFTER Google
 * applied the release would look like a failure that a retry then turns into
 * "version code already used".
 */

const STORE = 'Google Play';

/**
 * A PUSHING entry older than this belongs to a server that died mid-push —
 * nothing is coming back to finish it, so the button is offered again.
 */
const PUSH_STALE_MS = 15 * 60_000;
const MAX_LOG_LINES = 200;

const API_TRACK: Record<PlayStoreTrack, PlayTrack> = { INTERNAL: 'internal', CLOSED: 'alpha', PRODUCTION: 'production' };
const TRACK_LABEL: Record<PlayStoreTrack, string> = {
  INTERNAL: 'internal testing',
  CLOSED: 'closed testing',
  PRODUCTION: 'production',
};

const notConfigured = (app: AppBuildApp) =>
  badInput(
    `Google Play is not connected for ${MOBILE_APPS[app].name}. Add a service account key and package name in Environment Variables → Google Play.`
  );

/** What the settings page shows — present or not, and which app. Never the key. */
export async function playStoreSettings(app: AppBuildApp = 'DUNCIT'): Promise<{ configured: boolean; packageName: string }> {
  const [{ json }, packageName] = await Promise.all([playAccountJson(app), configuredIdentifier(app, 'ANDROID')]);
  const configured = Boolean(json && packageName);
  return { configured, packageName: configured ? packageName : '' };
}

/** One app's service account and package name, or a thrown error naming where to configure them. */
export async function requirePlayConfig(app: AppBuildApp = 'DUNCIT'): Promise<PlayConfig> {
  const [{ json }, packageName] = await Promise.all([playAccountJson(app), configuredIdentifier(app, 'ANDROID')]);
  if (!json || !packageName) throw notConfigured(app);
  try {
    return { account: parseServiceAccount(json), packageName };
  } catch (err) {
    throw badInput(err instanceof Error ? err.message : String(err));
  }
}

const isInFlight = (r: IAppBuild['play_releases'][number]): boolean =>
  r.status === 'PUSHING' && Date.now() - r.started_at.getTime() < PUSH_STALE_MS;

/**
 * A production release carries the Store Listing with it, inside the same edit
 * — copy, images and the release notes on the track. Internal testing is only
 * for testers, and the listing is store-wide, so it is left alone there.
 */
function releaseExtras(cfg: PlayConfig, listing: PlayListing | null): ReleaseExtras {
  if (!listing) return {};
  return {
    applyListing: (token, editId) => applyPlayListing(token, cfg.packageName, editId, listing),
    releaseNotes: listing.releaseNotes ? [{ language: listing.language, text: listing.releaseNotes }] : [],
  };
}

/**
 * The background half: talk to Google, then write the outcome onto the entry
 * the mutation opened. Positional `$set`, not `save()`, so a report landing
 * on the same row meanwhile cannot overwrite this and this cannot overwrite it.
 */
interface PlayPush {
  build: IAppBuild;
  index: number;
  cfg: PlayConfig;
  aabPath: string;
  track: PlayStoreTrack;
  by: string;
  listing: PlayListing | null;
  rolloutPct: number | null;
}

async function runRelease({ build, index, cfg, aabPath, track, by, listing, rolloutPct }: PlayPush): Promise<void> {
  const app = appOf(build.app);
  const releaseName = `v${build.version} (${build.commit_sha.slice(0, 7)})`;
  let versionCode = '';
  let error = '';
  let draft = false;
  // The push's own log, shown in the portal when it fails. Bounded: a retried upload is the longest it gets.
  const log: string[] = [];
  const onStep = (line: string) => {
    if (log.length < MAX_LOG_LINES) log.push(`${new Date().toISOString()} ${clip(line, 300)}`);
  };
  try {
    versionCode = String(
      await releaseBundle(cfg, aabPath, API_TRACK[track], releaseName, {
        ...releaseExtras(cfg, listing),
        ...(rolloutPct === null ? {} : { userFraction: rolloutPct / ROLLOUT_PCT.full }),
        // A private app's first production release waits for a person in the Play
        // Console, where the organizations it reaches can be seen before it does.
        draftWhenFirst: app === 'CRM' && track === 'PRODUCTION',
        onDraft: () => {
          draft = true;
        },
        onStep,
      })
    );
  } catch (err) {
    error = clip(err instanceof Error ? err.message : String(err), 500);
  }
  await AppBuildModel.updateOne(
    { _id: build._id },
    {
      $set: {
        [`play_releases.${index}.status`]: error ? 'FAILED' : 'RELEASED',
        [`play_releases.${index}.version_code`]: versionCode,
        [`play_releases.${index}.draft`]: draft,
        [`play_releases.${index}.error`]: error,
        [`play_releases.${index}.log`]: log,
        [`play_releases.${index}.finished_at`]: new Date(),
      },
    }
  );
  logs.server.warn('appBuild', 'playRelease', {
    build_no: build.build_no,
    track,
    by,
    version_code: versionCode,
    error,
  });
  if (isProductionTarget(playTarget(track))) await freeReleaseLock(app, 'ANDROID', lockOwner(build, index));
  if (!error && track === 'PRODUCTION') await markResubmitted(app, 'GOOGLE_PLAY', build.build_no, by);
  const where = `${STORE} ${TRACK_LABEL[track]}`;
  const who = `${appLabel(app)}Android v${build.version} (${build.build_no})`;
  const waiting = draft ? ' as a draft — roll it out in the Play Console' : '';
  const text = error
    ? `:x: ${who} could not be pushed to ${where} — ${clip(error, 300)}`
    : `:rocket: ${who} is on ${where}${waiting} as version code ${versionCode} — pushed by ${by}`;
  const outcome = error ? `: ${clip(error, 200)}` : waiting;
  await recordMobileAudit({
    app,
    platform: 'ANDROID',
    action: error ? 'RELEASE_FAILED' : 'RELEASE_FINISHED',
    summary: `${build.build_no} v${build.version} → ${where}${outcome}`,
    actor: by,
  });
  await announceRelease(releaseChannelKeys(app, 'ANDROID'), text, build.build_no);
}

const lockOwner = (build: IAppBuild, index: number): string => `${String(build._id)}:play:${index}`;

export interface PlayPushOptions {
  /** The share of users a production rollout starts at. Left out, everyone. */
  rolloutPct?: number | null;
  confirm?: ReleaseConfirmation | null;
}

/** The staged share asked for, refused where the app or the track has no staged rollout. */
function requestedRollout(app: AppBuildApp, track: PlayStoreTrack, pct: number | null | undefined): number | null {
  if (pct === null || pct === undefined || pct === ROLLOUT_PCT.full) return null;
  if (track !== 'PRODUCTION' || !MOBILE_APPS[app].stagedRollout) {
    throw badInput(`${MOBILE_APPS[app].name} cannot be rolled out in stages to this track.`);
  }
  if (!Number.isInteger(pct) || pct < ROLLOUT_PCT.min || pct > ROLLOUT_PCT.full) {
    throw badInput(`A staged rollout is a whole percentage from ${ROLLOUT_PCT.min} to ${ROLLOUT_PCT.full}.`);
  }
  return pct;
}

/** Which entry a push opened, found again by its start: two presses cannot share one. */
async function openPush(build: IAppBuild, entry: IAppBuild['play_releases'][number]): Promise<IAppBuild> {
  const cutoff = new Date(Date.now() - PUSH_STALE_MS);
  const opened = await AppBuildModel.findOneAndUpdate(
    { _id: build._id, play_releases: { $not: { $elemMatch: { status: 'PUSHING', started_at: { $gt: cutoff } } } } },
    { $push: { play_releases: entry } },
    { new: true }
  );
  if (!opened) throw badInput(`A push to ${STORE} is already in progress for ${build.build_no}.`);
  return opened;
}

/**
 * Record the push and start it. Resolves with the row already showing PUSHING;
 * the outcome arrives on the row, not on this promise.
 */
export async function pushBuildToPlayStore(
  id: string,
  track: PlayStoreTrack,
  by: string,
  options: PlayPushOptions = {}
): Promise<IAppBuild> {
  const build = await releasableBuild(id, 'ANDROID', STORE);
  const app = appOf(build.app);
  const target = playTarget(track);
  const key = await assertConfirmed(build, target, options.confirm);
  // The same press arriving twice (a retry after a dropped connection) is one release.
  if (key && build.play_releases.some((r) => r.idempotency_key === key)) return build;
  const rolloutPct = requestedRollout(app, track, options.rolloutPct);
  if (build.play_releases.some(isInFlight)) {
    throw badInput(`A push to ${STORE} is already in progress for ${build.build_no}.`);
  }
  const aabPath = await storedArtifactPath(build, 'AAB', STORE);
  const cfg = await requirePlayConfig(app);
  await assertReleasePolicy(build, target);
  // What Store Listing still lacks is refused here, at the click, not in the background.
  const listing = track === 'PRODUCTION' ? playListingOf(requirePlayListing(await getStoreListing(app, 'ANDROID'))) : null;
  const owner = lockOwner(build, build.play_releases.length);
  if (isProductionTarget(target)) await acquireReleaseLock(app, 'ANDROID', owner, PUSH_STALE_MS);
  let opened: IAppBuild;
  try {
    opened = await openPush(build, {
      ...(await releaseRecord(app, target, listing?.releaseNotes ?? '', key)),
      track,
      status: 'PUSHING',
      version_code: '',
      rollout_pct: rolloutPct,
      draft: false,
      error: '',
      by,
      log: [],
      started_at: new Date(),
      finished_at: null,
    });
  } catch (err) {
    await freeReleaseLock(app, 'ANDROID', owner);
    throw err;
  }
  const index = opened.play_releases.length - 1;
  await recordMobileAudit({
    app,
    platform: 'ANDROID',
    action: 'RELEASE_STARTED',
    summary: `${build.build_no} v${build.version} → ${STORE} ${TRACK_LABEL[track]}`,
    actor: by,
  });
  runRelease({ build: opened, index, cfg, aabPath, track, by, listing, rolloutPct }).catch((err) =>
    logs.server.error('appBuild', 'playRelease', { error: err, build_no: build.build_no })
  );
  return opened;
}
