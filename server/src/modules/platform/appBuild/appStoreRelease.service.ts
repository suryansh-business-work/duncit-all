import fs from 'node:fs';
import path from 'node:path';
import { logs } from '@observability/log';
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
import { appleTarget, isProductionTarget, MOBILE_APPS } from './appRegistry';
import {
  AppBuildModel,
  type AppStoreReleaseStep,
  type AppStoreTrack,
  type IAppBuild,
  type IAppBuildAppStoreRelease,
} from './appBuild.model';
import { ascToken, findApp, isTransientAscError } from './appStoreConnect.gateway';
import { requireAscConfig } from './iosSigning.service';
import * as uploads from './ascBuildUpload.gateway';
import * as listings from './ascListing.gateway';
import { addVersionToSubmission, openReviewSubmission, submitForReview } from './ascReview.gateway';
import { appleListingOf, writeAppleAppInfo, writeAppleVersionListing } from './appleListing';
import { applyAppleAvailability } from './appleAvailability';
import { getStoreListing, requireAppleListing } from './storeListing.service';
import { announceRelease, badInput, releasableBuild, storedArtifactPath } from './releaseGuards';
import { pendingSteps, trackedStep } from './appStoreRelease.steps';
import { markResubmitted } from './storeRelease.resubmitted';

/**
 * Pushing a build's stored IPA to App Store Connect from the Tech portal — the
 * whole way, with no Mac: upload over the API, wait for Apple to process it,
 * and for the APP_STORE track apply the Store Listing and submit for review.
 *
 * A state machine on the build row rather than one long promise, because the
 * middle of it belongs to Apple: processing takes ten to thirty minutes and
 * the server may be redeployed meanwhile. Each step records what it learned
 * (the app id, the upload id, the build id, the version id) with a positional
 * `$set`, and `drive` runs steps until one has to wait. The scheduler hands
 * any PUSHING entry nobody has touched lately back to `drive`, which carries
 * on from the recorded step — a retry after a failure finds the build Apple
 * already holds instead of uploading it twice.
 */

const STORE = 'App Store Connect';

/** Untouched this long → the process driving it is gone; the scheduler takes over. */
const STALE_MS = 2 * 60_000;
/** Apple never finished → give up, so the button comes back. */
const GIVE_UP_MS = 3 * 60 * 60_000;

const STAGE: Record<AppStoreReleaseStep, string> = {
  UPLOAD: 'Uploading the IPA to App Store Connect',
  PROCESSING: 'Waiting for Apple to process the build',
  LISTING: 'Applying the store listing',
  SUBMIT: 'Submitting for App Review',
  DONE: '',
};

const TRACK_LABEL: Record<AppStoreTrack, string> = { TESTFLIGHT: 'TestFlight', APP_STORE: 'App Review' };

type Next = AppStoreReleaseStep | 'WAIT';

const isPushing = (r: IAppBuildAppStoreRelease): boolean => r.status === 'PUSHING';

/** Entries this process is driving right now, so a scheduler tick never doubles up on one. */
const active = new Set<string>();

/** Positional write onto one entry, stamping the heartbeat with it. */
async function patch(buildId: string, index: number, fields: Record<string, unknown>): Promise<void> {
  const $set: Record<string, unknown> = { [`app_store_releases.${index}.heartbeat_at`]: new Date() };
  for (const [key, value] of Object.entries(fields)) $set[`app_store_releases.${index}.${key}`] = value;
  await AppBuildModel.updateOne({ _id: buildId }, { $set });
}

function outcomeText(build: IAppBuild, entry: IAppBuildAppStoreRelease, error: string): string {
  const who = `${appLabel(build.app)}iOS v${build.version} build ${build.build_number} (${build.build_no})`;
  if (error) return `:x: ${who} could not be pushed to ${TRACK_LABEL[entry.track]} — ${clip(error, 300)}`;
  if (entry.track === 'TESTFLIGHT') return `:rocket: ${who} is processed and on TestFlight — pushed by ${entry.by}`;
  return `:rocket: ${who} was submitted to App Review — pushed by ${entry.by}`;
}

const lockOwner = (build: IAppBuild, index: number): string => `${String(build._id)}:apple:${index}`;

async function finish(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, error: string): Promise<void> {
  const app = appOf(build.app);
  await patch(build.id, index, {
    status: error ? 'FAILED' : 'RELEASED',
    ...(error ? {} : { step: 'DONE' }),
    stage: '',
    error,
    finished_at: new Date(),
  });
  logs.server.warn('appBuild', 'appStoreRelease', {
    build_no: build.build_no,
    track: entry.track,
    by: entry.by,
    asc_build_id: entry.asc_build_id,
    error,
  });
  if (isProductionTarget(appleTarget(entry.track))) await freeReleaseLock(app, 'IOS', lockOwner(build, index));
  if (!error && entry.track === 'APP_STORE') await markResubmitted(app, 'APP_STORE', build.build_no, entry.by);
  const outcome = error ? `: ${clip(error, 200)}` : '';
  await recordMobileAudit({
    app,
    platform: 'IOS',
    action: error ? 'RELEASE_FAILED' : 'RELEASE_FINISHED',
    summary: `${build.build_no} v${build.version} → ${TRACK_LABEL[entry.track]}${outcome}`,
    actor: entry.by,
  });
  await announceRelease(releaseChannelKeys(app, 'IOS'), outcomeText(build, entry, error), build.build_no);
}

// --- the steps ---------------------------------------------------------------

async function stepUpload(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, token: string, bundleId: string): Promise<Next> {
  const app = entry.asc_app_id ? { id: entry.asc_app_id } : await findApp(token, bundleId);
  if (!app) throw new Error(`No App Store Connect app uses ${bundleId} yet — create it under Apps → New App first.`);
  await patch(build.id, index, { asc_app_id: app.id });
  // Idempotent: a retry after a failure further down finds the build Apple already has.
  const known = await uploads.findBuild(token, app.id, build.version, build.build_number);
  if (known) {
    await patch(build.id, index, { asc_build_id: known.id });
    return 'PROCESSING';
  }
  if (entry.build_upload_id) {
    const previous = await uploads.readBuildUpload(token, entry.build_upload_id);
    if (previous.state === 'PROCESSING' || previous.state === 'COMPLETE') return 'PROCESSING';
    // Died mid-upload: which parts landed is unknowable, so start the upload over.
    await uploads.deleteBuildUpload(token, entry.build_upload_id).catch((err) =>
      logs.server.warn('appBuild', 'appStoreUploadDiscard', { error: err, build_no: build.build_no })
    );
  }
  const ipaPath = await storedArtifactPath(build, 'IPA', STORE);
  const { size } = await fs.promises.stat(ipaPath);
  const uploadId = await uploads.createBuildUpload(token, app.id, build.version, build.build_number);
  await patch(build.id, index, { build_upload_id: uploadId });
  const file = await uploads.reserveBuildUploadFile(token, uploadId, path.basename(ipaPath), size);
  await uploads.putFileParts(ipaPath, file.operations, () => patch(build.id, index, {}));
  await uploads.commitBuildUploadFile(token, file.id);
  return 'PROCESSING';
}

async function stepProcessing(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, token: string): Promise<Next> {
  let buildId = entry.asc_build_id;
  if (!buildId) {
    const state = await uploads.readBuildUpload(token, entry.build_upload_id);
    if (state.state === 'FAILED') {
      throw new Error(`Apple rejected the upload: ${state.errors.join('; ') || 'no reason given'}`);
    }
    if (!state.buildId) return 'WAIT';
    buildId = state.buildId;
    await patch(build.id, index, { asc_build_id: buildId });
  }
  const processing = await uploads.readBuildProcessingState(token, buildId);
  if (processing === 'PROCESSING') return 'WAIT';
  if (processing !== 'VALID') {
    throw new Error(`Apple marked the build ${processing} — App Store Connect → TestFlight has the reason.`);
  }
  return entry.track === 'TESTFLIGHT' ? 'DONE' : 'LISTING';
}

/** Name, subtitle, privacy policy and category, when App Store Connect has a record that takes them. */
async function writeDraftAppInfo(build: IAppBuild, token: string, appId: string, listing: listings.AppleListing): Promise<void> {
  const appInfoId = await listings.draftAppInfo(token, appId);
  if (appInfoId) {
    await writeAppleAppInfo(token, appInfoId, listing);
    return;
  }
  logs.server.warn('appBuild', 'appStoreAppInfoSkipped', { build_no: build.build_no });
}

async function stepListing(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, token: string): Promise<Next> {
  const app = appOf(build.app);
  const doc = requireAppleListing(await getStoreListing(app, 'IOS'), MOBILE_APPS[app].supportsTablet);
  const listing = appleListingOf(doc);
  // A private app waits for a person after approval: they check in App Store
  // Connect who it reaches, then release it. The member app goes out by itself.
  const releaseType = app === 'CRM' ? 'MANUAL' : 'AFTER_APPROVAL';
  // The version comes first: a live app has a writable app record only once its next version exists.
  const version = await trackedStep(build, index, entry, 'VERSION', () =>
    listings.ensureAppStoreVersion(token, entry.asc_app_id, build.version, listing.copyright, releaseType)
  );
  await patch(build.id, index, { version_id: version.id });
  try {
    await trackedStep(build, index, entry, 'BUILD', () =>
      listings.ensureBuildAttached(token, entry.asc_app_id, version.id, build.version, entry.asc_build_id)
    );
  } catch (err) {
    // Not a failure: Apple has the build and is still processing it. Say so and come back.
    if (!(err instanceof listings.BuildNotReadyError)) throw err;
    await patch(build.id, index, { stage: err.message });
    return 'WAIT';
  }
  await trackedStep(build, index, entry, 'LISTING', async () => {
    await writeDraftAppInfo(build, token, entry.asc_app_id, listing);
    await writeAppleVersionListing(token, version, doc, listing);
  });
  await applyAppleAvailability(build.app, token, entry.asc_app_id);
  return 'SUBMIT';
}

async function submitVersion(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, token: string): Promise<void> {
  // Half an hour may have passed since the press; the rules are read again before review.
  await assertReleasePolicy(build, 'APP_REVIEW');
  const submissionId = entry.submission_id || (await openReviewSubmission(token, entry.asc_app_id));
  await patch(build.id, index, { submission_id: submissionId });
  await addVersionToSubmission(token, submissionId, entry.version_id);
  await submitForReview(token, submissionId);
}

async function stepSubmit(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, token: string): Promise<Next> {
  await trackedStep(build, index, entry, 'REVIEW', () => submitVersion(build, index, entry, token));
  return 'DONE';
}

async function runStep(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease): Promise<Next> {
  const { creds, bundleId } = await requireAscConfig(appOf(build.app));
  const token = ascToken(creds);
  switch (entry.step) {
    case 'UPLOAD':
      return stepUpload(build, index, entry, token, bundleId);
    case 'PROCESSING':
      return stepProcessing(build, index, entry, token);
    case 'LISTING':
      return stepListing(build, index, entry, token);
    case 'SUBMIT':
      return stepSubmit(build, index, entry, token);
    default:
      return 'DONE';
  }
}

/**
 * What a step's failure means for the push. A dropped connection or an Apple
 * that is busy is worth another go: the entry stays PUSHING with a note on
 * its stage, and the scheduler hands it back to `drive` once the heartbeat
 * is stale — every step re-reads what the row recorded, so it carries on
 * rather than starting over. Only a refusal ends the push.
 */
async function settleFailure(build: IAppBuild, index: number, entry: IAppBuildAppStoreRelease, err: unknown): Promise<void> {
  // Long enough for every item Apple lists when it refuses a submission.
  const reason = clip(err instanceof Error ? err.message : String(err), 1500);
  if (!isTransientAscError(err)) {
    await finish(build, index, entry, reason);
    return;
  }
  await patch(build.id, index, { stage: `${STAGE[entry.step]} — retrying shortly (${reason})` });
  logs.server.warn('appBuild', 'appStoreDeferred', {
    build_no: build.build_no,
    track: entry.track,
    step: entry.step,
    reason,
  });
}

/** After a deferral the stage still carries the note; a step that then ran and is waiting gets its own words back. */
async function restoreStage(buildId: string, index: number, entry: IAppBuildAppStoreRelease): Promise<void> {
  if (entry.stage === STAGE[entry.step]) return;
  await patch(buildId, index, { stage: STAGE[entry.step] });
}

/** Run steps until one has to wait for Apple, or the push is over either way. */
async function drive(buildId: string, index: number): Promise<void> {
  const key = `${buildId}:${index}`;
  if (active.has(key)) return;
  active.add(key);
  try {
    for (;;) {
      const build = await AppBuildModel.findById(buildId);
      const entry = build?.app_store_releases[index];
      if (!build || !entry || !isPushing(entry)) return;
      if (Date.now() - entry.started_at.getTime() > GIVE_UP_MS) {
        await finish(build, index, entry, 'Apple did not finish within three hours; press again to retry.');
        return;
      }
      let next: Next;
      try {
        next = await runStep(build, index, entry);
      } catch (err) {
        await settleFailure(build, index, entry, err);
        return;
      }
      if (next === 'WAIT') {
        await restoreStage(buildId, index, entry);
        return;
      }
      if (next === 'DONE') {
        await finish(build, index, entry, '');
        return;
      }
      await patch(buildId, index, { step: next, stage: STAGE[next] });
    }
  } finally {
    active.delete(key);
  }
}

/**
 * Record the push and start it. Resolves with the row already showing PUSHING;
 * the outcome arrives on the row. What Store Listing still lacks is refused
 * HERE, at the click, not twenty minutes later after Apple processed the build.
 */
export async function pushBuildToAppStore(
  id: string,
  track: AppStoreTrack,
  by: string,
  confirm?: ReleaseConfirmation | null
): Promise<IAppBuild> {
  const build = await releasableBuild(id, 'IOS', STORE);
  const app = appOf(build.app);
  const target = appleTarget(track);
  const key = await assertConfirmed(build, target, confirm);
  // The same press arriving twice (a retry after a dropped connection) is one release.
  if (key && build.app_store_releases.some((r) => r.idempotency_key === key)) return build;
  if (!build.build_number) {
    throw badInput(
      'This build was reported before the runner sent its build number, which App Store Connect needs up front. Make a new build.'
    );
  }
  if (build.app_store_releases.some(isPushing)) {
    throw badInput(`A push to ${STORE} is already in progress for ${build.build_no}.`);
  }
  await storedArtifactPath(build, 'IPA', STORE);
  await requireAscConfig(app);
  await assertReleasePolicy(build, target);
  let notes = '';
  if (track === 'APP_STORE') {
    notes = requireAppleListing(await getStoreListing(app, 'IOS'), MOBILE_APPS[app].supportsTablet).whats_new;
  }
  const now = new Date();
  const owner = lockOwner(build, build.app_store_releases.length);
  if (isProductionTarget(target)) await acquireReleaseLock(app, 'IOS', owner, GIVE_UP_MS);
  const entry: IAppBuildAppStoreRelease = {
    ...(await releaseRecord(app, target, notes, key)),
    track,
    status: 'PUSHING',
    step: 'UPLOAD',
    stage: STAGE.UPLOAD,
    asc_app_id: '',
    build_upload_id: '',
    asc_build_id: '',
    version_id: '',
    submission_id: '',
    error: '',
    steps: pendingSteps(track),
    by,
    started_at: now,
    heartbeat_at: now,
    finished_at: null,
  };
  // One atomic write, so two presses in the same second cannot both open a push.
  const opened = await AppBuildModel.findOneAndUpdate(
    { _id: build._id, app_store_releases: { $not: { $elemMatch: { status: 'PUSHING' } } } },
    { $push: { app_store_releases: entry } },
    { new: true }
  );
  if (!opened) {
    await freeReleaseLock(app, 'IOS', owner);
    throw badInput(`A push to ${STORE} is already in progress for ${build.build_no}.`);
  }
  await recordMobileAudit({
    app,
    platform: 'IOS',
    action: 'RELEASE_STARTED',
    summary: `${build.build_no} v${build.version} → ${TRACK_LABEL[track]}`,
    actor: by,
  });
  const index = opened.app_store_releases.length - 1;
  drive(opened.id, index).catch((err) =>
    logs.server.error('appBuild', 'appStoreRelease', { error: err, build_no: build.build_no })
  );
  return opened;
}

/** The scheduler's tick: carry on every PUSHING entry nobody has touched lately. */
export async function resumeAppStoreReleases(): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_MS);
  const builds = await AppBuildModel.find(
    { app_store_releases: { $elemMatch: { status: 'PUSHING', heartbeat_at: { $lt: cutoff } } } },
    { app_store_releases: 1, build_no: 1 }
  );
  for (const build of builds) {
    build.app_store_releases.forEach((entry, index) => {
      if (!isPushing(entry) || entry.heartbeat_at >= cutoff) return;
      drive(build.id, index).catch((err) =>
        logs.server.error('appBuild', 'appStoreResume', { error: err, build_no: build.build_no })
      );
    });
  }
}
