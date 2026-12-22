import { Schema, model, type Document } from 'mongoose';

export type AppBuildPlatform = 'ANDROID' | 'IOS';
/**
 * QUEUED is the portal's doing: a build started from Tech exists as a row
 * BEFORE GitHub has a runner for it, because the dispatch REST call answers
 * 204 with no run id and the operator still needs to see that their click
 * landed. CI moves it to RUNNING with the run url attached.
 */
export type AppBuildStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED';

export type AppBuildArtifactKind = 'APK' | 'AAB' | 'IPA';

/** Which stack the built app talks to — NOT where this row is recorded. */
export type AppBuildEnv = 'PRODUCTION' | 'STAGING';

/**
 * Which app a build is of: the member app, the internal Duncit CRM app, or one
 * of the five public studio apps built from app/studio-app (Venue Studio, Host
 * Studio, Club Admin Studio, Brand Studio, Gig Jobs).
 */
export type AppBuildApp = 'DUNCIT' | 'CRM' | 'VENUE' | 'HOST' | 'CLUB' | 'BRAND' | 'GIG';
export const APP_BUILD_APPS: readonly AppBuildApp[] = ['DUNCIT', 'CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG'];

/** What started the build. */
export type AppBuildTrigger = 'PUSH' | 'PORTAL';

/**
 * One stage of a run, stamped when the runner entered it. The workflow reports
 * these as it goes, so a build that is still running can say what it is doing
 * rather than only how long it has been doing something.
 */
export interface IAppBuildStage {
  name: string;
  at: Date;
}

export interface IAppBuildCommit {
  hash: string;
  subject: string;
  author: string;
}

/** The Google Play tracks a stored AAB can be released to from the portal. */
export type PlayStoreTrack = 'INTERNAL' | 'CLOSED' | 'PRODUCTION';
export const PLAY_STORE_TRACKS: readonly PlayStoreTrack[] = ['INTERNAL', 'CLOSED', 'PRODUCTION'];

/**
 * PUSHING while the server is talking to Google — the upload and the commit
 * take longer than a request should — then whichever way it ended.
 */
export type PlayReleaseStatus = 'PUSHING' | 'RELEASED' | 'FAILED';

/**
 * What every push records about itself at the moment it started, so a release's
 * history still reads correctly after the listing or the organizations change.
 */
export interface IReleaseRecord {
  /** The client's own key for this press; a repeat of it never pushes twice. */
  idempotency_key?: string;
  /** How the store hands the app out: PUBLIC, MANAGED_GOOGLE_PLAY_PRIVATE or APPLE_CUSTOM_APP. */
  distribution?: string;
  /** The organization IDs a private release was for. */
  organizations?: string[];
  /** The release notes sent with it. */
  release_notes?: string;
}

/**
 * One press of "Push to Google Play" on this build. Appended, never replaced:
 * a failed push followed by a successful one is two facts, and a build that
 * went to internal testing and then to production is two releases.
 */
export interface IAppBuildPlayRelease extends IReleaseRecord {
  track: PlayStoreTrack;
  status: PlayReleaseStatus;
  /** What Google filed the bundle under. Empty until it answered. */
  version_code: string;
  /** Share of users a staged production rollout started at. Null when everyone got it. */
  rollout_pct?: number | null;
  /** Committed as a draft the store console has to roll out (a private app’s first release). */
  draft?: boolean;
  /** Why it FAILED. Empty otherwise. */
  error: string;
  /** Who pressed the button. */
  by: string;
  /** What each step of the push did, in order, each line stamped with its time. Never a credential. */
  log: string[];
  started_at: Date;
  finished_at: Date | null;
}

/** Where a stored IPA can go from the portal: testers, or App Review. */
export type AppStoreTrack = 'TESTFLIGHT' | 'APP_STORE';

/**
 * PUSHING for as long as the state machine below is working — an upload, then
 * Apple's processing (minutes, sometimes half an hour), then the listing and
 * the review submission — and the scheduler resumes it across restarts.
 */
export type AppStoreReleaseStatus = 'PUSHING' | 'RELEASED' | 'FAILED';

/**
 * Which part of the push is next. Kept on the row so a server that restarts
 * mid-push carries on from where it was rather than uploading twice.
 */
export type AppStoreReleaseStep = 'UPLOAD' | 'PROCESSING' | 'LISTING' | 'SUBMIT' | 'DONE';

/** The parts of an App Review push that are reported one by one, in the order they run. */
export const APP_STORE_SUBMIT_STEPS = ['VERSION', 'BUILD', 'LISTING', 'REVIEW'] as const;
export type AppStoreStepKey = (typeof APP_STORE_SUBMIT_STEPS)[number];
export type AppStoreStepStatus = 'PENDING' | 'DONE' | 'FAILED';

export interface IAppStoreStepState {
  key: AppStoreStepKey;
  status: AppStoreStepStatus;
  /** App Store Connect's own words when the step FAILED. Empty otherwise. */
  detail: string;
}

/**
 * One press of "Push to TestFlight / App Store" on this build. Appended, never
 * replaced, like the Play releases above. The Apple ids it collects on the way
 * are what make it resumable AND idempotent: a retry finds the build Apple
 * already has instead of uploading it again.
 */
export interface IAppBuildAppStoreRelease extends IReleaseRecord {
  track: AppStoreTrack;
  status: AppStoreReleaseStatus;
  step: AppStoreReleaseStep;
  /** What is happening right now, for the row. */
  stage: string;
  asc_app_id: string;
  build_upload_id: string;
  asc_build_id: string;
  version_id: string;
  submission_id: string;
  /** Why it FAILED. Empty otherwise. */
  error: string;
  /** What the App Review push has done so far. Empty on a TestFlight push. */
  steps: IAppStoreStepState[];
  by: string;
  started_at: Date;
  /** Last time the state machine touched this entry — how a dead push is told from a slow one. */
  heartbeat_at: Date;
  finished_at: Date | null;
}

/**
 * One file a build produced. Android makes two of these — the APK people
 * sideload and the AAB that goes to Play — from a single compile, so they
 * belong to one build row rather than two.
 */
export interface IAppBuildArtifact {
  kind: AppBuildArtifactKind;
  name: string;
  url: string;
  /** The on-disk file name in the VPS build store; how it is deleted. */
  file_id: string;
  size_mb: number | null;
  /** Why this one is missing. Empty whenever there is a url. */
  error: string;
}

export interface IAppBuild extends Document {
  /** Permanent, human-readable id (DUN-BLD-000001) — never reused. */
  build_no: string;
  platform: AppBuildPlatform;
  status: AppBuildStatus;
  /** app.json expo.version at the commit the build was made from. */
  version: string;
  /**
   * The store's build identifier: CFBundleVersion on iOS, versionCode on
   * Android. The runner reads it from app.json (one counter, +1 per commit) and reports it, because
   * uploading a build to App Store Connect has to NAME it first. Empty on rows
   * from before the reporter sent it — those cannot be pushed to Apple.
   */
  build_number: string;
  /** The store identifier this build shipped under — app.json's
   * ios.bundleIdentifier on iOS, android.package on Android. */
  bundle_id: string;
  /**
   * Everything this build produced. Empty on rows written before builds shipped
   * more than one file — `pub()` synthesises those from the singular fields
   * below, so nothing downstream has to know which era a row came from.
   */
  artifacts: IAppBuildArtifact[];
  /** The primary artifact's file name, e.g. duncit-android-v1.52.30-6c8d121.apk. */
  build_name: string;
  /**
   * The download link. Empty on a FAILED build, and on a SUCCESS build whose
   * artifact could not be stored — see artifact_error.
   */
  artifact_url: string;
  /**
   * The handle the artifact can be removed by: the on-disk file name in the
   * VPS build store. Older rows hold an ImageKit fileId, from when artifacts
   * lived there.
   */
  artifact_file_id: string;
  /**
   * Why a SUCCESS build has no download. Empty whenever there IS one — this
   * exists so "it compiled but the upload failed" is a visible outcome rather
   * than a missing button.
   */
  artifact_error: string;
  /**
   * Why a FAILED build failed: the stage that broke plus whatever the runner
   * said. Empty on RUNNING and SUCCESS. Without it a red row is just a colour,
   * and the reason lives only in a GitHub log that expires.
   */
  error_message: string;
  size_mb: number | null;
  commit_sha: string;
  branch: string;
  /** The commits this build shipped (the merge's range on the push event). */
  commits: IAppBuildCommit[];
  files_changed: number | null;
  insertions: number | null;
  deletions: number | null;
  workflow_run_id: string;
  workflow_run_url: string;
  duration_seconds: number | null;
  /** Who the CI authenticated as when it reported the build. */
  reported_by: string;
  /**
   * Correlates the row the portal created at dispatch with the reports the
   * runner sends later. It travels as a workflow input, so it is the only join
   * key available BEFORE a run id exists.
   */
  dispatch_id: string;
  /** PUSH for a merge to main, PORTAL for a Create build in Tech. */
  trigger_source: AppBuildTrigger;
  /**
   * The person who started it: the portal account for PORTAL builds, the
   * GitHub actor who merged for PUSH builds. "Who ran this" is otherwise only
   * answerable from a GitHub run page that expires.
   */
  triggered_by: string;
  /** Which server + database the built app points at. */
  app_env: AppBuildEnv;
  /** Which app was built. Rows from before the CRM app existed hold the default, the member app. */
  app: AppBuildApp;
  /** SHA-256 of the certificate an Android build was signed with, as the runner read it. Empty when not reported. */
  signing_fingerprint: string;
  /**
   * What the operator asked for. Kept apart from `artifacts` (what was
   * actually produced) so an APK that was requested and never appeared is a
   * visible gap rather than an absence.
   */
  requested_artifacts: AppBuildArtifactKind[];
  /** Whether the Android AAB should go to Google Play internal testing. */
  submit_to_play_store: boolean;
  /** The stage the runner is in now — the headline while it is still running. */
  stage: string;
  /** Every stage it has entered, in order. */
  stages: IAppBuildStage[];
  /** Every push of this build's AAB to Google Play, oldest first. */
  play_releases: IAppBuildPlayRelease[];
  /** Every push of this build's IPA to TestFlight or the App Store, oldest first. */
  app_store_releases: IAppBuildAppStoreRelease[];
  /**
   * What happened to the Slack announcement. Slack is a NOTIFICATION, not the
   * store of record — the row is. An unposted build stays visible here.
   */
  slack_channel: string | null;
  slack_ts: string | null;
  slack_error: string | null;
  created_at: Date;
  updated_at: Date;
}

const appBuildCommitSchema = new Schema<IAppBuildCommit>(
  {
    hash: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    author: { type: String, default: '' },
  },
  { _id: false }
);

const appBuildArtifactSchema = new Schema<IAppBuildArtifact>(
  {
    kind: { type: String, enum: ['APK', 'AAB', 'IPA'], required: true },
    name: { type: String, default: '' },
    url: { type: String, default: '' },
    file_id: { type: String, default: '' },
    size_mb: { type: Number, default: null },
    error: { type: String, default: '' },
  },
  { _id: false }
);

const appBuildStageSchema = new Schema<IAppBuildStage>(
  {
    name: { type: String, required: true, trim: true },
    at: { type: Date, required: true },
  },
  { _id: false }
);

/** The fields of IReleaseRecord, on both stores' release entries. */
const releaseRecordFields = {
  idempotency_key: { type: String, default: '' },
  distribution: { type: String, default: '' },
  organizations: { type: [String], default: [] },
  release_notes: { type: String, default: '' },
};

const appBuildPlayReleaseSchema = new Schema<IAppBuildPlayRelease>(
  {
    ...releaseRecordFields,
    track: { type: String, enum: PLAY_STORE_TRACKS, required: true },
    status: { type: String, enum: ['PUSHING', 'RELEASED', 'FAILED'], required: true },
    version_code: { type: String, default: '' },
    rollout_pct: { type: Number, default: null },
    draft: { type: Boolean, default: false },
    error: { type: String, default: '' },
    by: { type: String, default: '' },
    log: { type: [String], default: [] },
    started_at: { type: Date, required: true },
    finished_at: { type: Date, default: null },
  },
  { _id: false }
);

const appStoreStepSchema = new Schema<IAppStoreStepState>(
  {
    key: { type: String, enum: APP_STORE_SUBMIT_STEPS, required: true },
    status: { type: String, enum: ['PENDING', 'DONE', 'FAILED'], default: 'PENDING' },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

const appBuildAppStoreReleaseSchema = new Schema<IAppBuildAppStoreRelease>(
  {
    ...releaseRecordFields,
    track: { type: String, enum: ['TESTFLIGHT', 'APP_STORE'], required: true },
    status: { type: String, enum: ['PUSHING', 'RELEASED', 'FAILED'], required: true },
    step: { type: String, enum: ['UPLOAD', 'PROCESSING', 'LISTING', 'SUBMIT', 'DONE'], default: 'UPLOAD' },
    stage: { type: String, default: '' },
    asc_app_id: { type: String, default: '' },
    build_upload_id: { type: String, default: '' },
    asc_build_id: { type: String, default: '' },
    version_id: { type: String, default: '' },
    submission_id: { type: String, default: '' },
    error: { type: String, default: '' },
    steps: { type: [appStoreStepSchema], default: [] },
    by: { type: String, default: '' },
    started_at: { type: Date, required: true },
    heartbeat_at: { type: Date, required: true },
    finished_at: { type: Date, default: null },
  },
  { _id: false }
);

const appBuildSchema = new Schema<IAppBuild>(
  {
    build_no: { type: String, required: true, unique: true, index: true },
    platform: { type: String, enum: ['ANDROID', 'IOS'], required: true, index: true },
    status: {
      type: String,
      enum: ['QUEUED', 'RUNNING', 'SUCCESS', 'FAILED'],
      default: 'SUCCESS',
      index: true,
    },
    // Empty until the runner reads app.json: a build queued from the portal is
    // a real row before anything has checked out the branch it will build.
    version: { type: String, default: '', trim: true, index: true },
    build_number: { type: String, default: '', trim: true },
    bundle_id: { type: String, default: '', trim: true },
    artifacts: { type: [appBuildArtifactSchema], default: [] },
    build_name: { type: String, default: '' },
    artifact_url: { type: String, default: '' },
    artifact_file_id: { type: String, default: '' },
    artifact_error: { type: String, default: '' },
    error_message: { type: String, default: '' },
    size_mb: { type: Number, default: null },
    commit_sha: { type: String, default: '', index: true },
    branch: { type: String, default: '' },
    commits: { type: [appBuildCommitSchema], default: [] },
    files_changed: { type: Number, default: null },
    insertions: { type: Number, default: null },
    deletions: { type: Number, default: null },
    workflow_run_id: { type: String, default: '' },
    workflow_run_url: { type: String, default: '' },
    duration_seconds: { type: Number, default: null },
    reported_by: { type: String, default: '' },
    dispatch_id: { type: String, default: '' },
    trigger_source: { type: String, enum: ['PUSH', 'PORTAL'], default: 'PUSH', index: true },
    triggered_by: { type: String, default: '' },
    app_env: { type: String, enum: ['PRODUCTION', 'STAGING'], default: 'PRODUCTION', index: true },
    app: { type: String, enum: APP_BUILD_APPS, default: 'DUNCIT', index: true },
    signing_fingerprint: { type: String, default: '', trim: true },
    requested_artifacts: { type: [String], default: [] },
    submit_to_play_store: { type: Boolean, default: false },
    stage: { type: String, default: '' },
    stages: { type: [appBuildStageSchema], default: [] },
    play_releases: { type: [appBuildPlayReleaseSchema], default: [] },
    app_store_releases: { type: [appBuildAppStoreReleaseSchema], default: [] },
    slack_channel: { type: String, default: null },
    slack_ts: { type: String, default: null },
    slack_error: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Each platform tab reads its own builds newest-first.
appBuildSchema.index({ platform: 1, created_at: -1 });

// Every workspace reads one app’s builds on one platform newest-first.
appBuildSchema.index({ app: 1, platform: 1, created_at: -1 });

// How the App Store scheduler finds the pushes it has to carry on with.
appBuildSchema.index({ 'app_store_releases.status': 1 }, { sparse: true });

// How a workflow's start-of-run and end-of-run reports find each other and
// become one row. Deliberately NOT unique: workflow_run_id is '' on a
// hand-made report and on every row written before builds reported their
// start, and a unique index would let only one of those exist.
appBuildSchema.index({ platform: 1, workflow_run_id: 1 });

// How a portal-dispatched row finds the reports of the run it started. Checked
// BEFORE workflow_run_id, because the row exists before the run does. Sparse
// and non-unique for the same reason as the index above: dispatch_id is '' on
// every push-triggered and pre-existing row.
appBuildSchema.index({ dispatch_id: 1 }, { sparse: true });

export const AppBuildModel = model<IAppBuild>('AppBuild', appBuildSchema);

// Atomic sequential counter for build ids (same pattern as FeedbackReportCounter).
interface IAppBuildCounter extends Document {
  singleton_key: string;
  seq: number;
}

const appBuildCounterSchema = new Schema<IAppBuildCounter>({
  singleton_key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export const AppBuildCounterModel = model<IAppBuildCounter>('AppBuildCounter', appBuildCounterSchema);

/** Next globally unique build id, e.g. `DUN-BLD-000001` — never reused. */
export async function nextBuildNo(): Promise<string> {
  const doc = await AppBuildCounterModel.findOneAndUpdate(
    { singleton_key: 'app_build' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return `DUN-BLD-${String(doc.seq).padStart(6, '0')}`;
}
