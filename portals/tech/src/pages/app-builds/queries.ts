import { gql, type TypedDocumentNode } from '@apollo/client';

export type AppBuildPlatform = 'ANDROID' | 'IOS';
export type AppBuildStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED';
export type AppBuildArtifactKind = 'APK' | 'AAB' | 'IPA';
export type AppBuildEnv = 'PRODUCTION' | 'STAGING';
/**
 * The member app, the internal Duncit CRM app, or one of the studio apps (Venue Studio, Host Studio,
 * Club Admin Studio, Brand Studio, Gig Jobs), each on Android and iOS.
 */
export type AppBuildApp = 'DUNCIT' | 'CRM' | 'VENUE' | 'HOST' | 'CLUB' | 'BRAND' | 'GIG';
export type AppBuildTrigger = 'PUSH' | 'PORTAL';

/** A stage the runner entered, stamped when it got there. */
export interface AppBuildStage {
  name: string;
  at: string;
}

export interface AppBuildCommit {
  hash: string;
  subject: string;
  author: string;
}

export type PlayStoreTrack = 'INTERNAL' | 'CLOSED' | 'PRODUCTION';
export type PlayReleaseStatus = 'PUSHING' | 'RELEASED' | 'FAILED';

/** One push of the build's AAB to Google Play. A build keeps every one it had. */
export interface AppBuildPlayRelease {
  track: PlayStoreTrack;
  status: PlayReleaseStatus;
  /** What Google filed the bundle under. Empty until it answered. */
  version_code: string;
  /** Why it FAILED. Empty otherwise. */
  error: string;
  by: string;
  /** What each step of the push did, in order; empty on a push made before logs were kept. */
  log?: string[];
  started_at: string;
  finished_at: string | null;
}

export type AppStoreTrack = 'TESTFLIGHT' | 'APP_STORE';
export type AppStoreReleaseStatus = 'PUSHING' | 'RELEASED' | 'FAILED';
export type AppStoreReleaseStep = 'UPLOAD' | 'PROCESSING' | 'LISTING' | 'SUBMIT' | 'DONE';

/** One push of the build's IPA to TestFlight or App Review. A build keeps every one it had. */
export type AppStoreSubmitStepKey = 'VERSION' | 'BUILD' | 'LISTING' | 'REVIEW';
export type AppStoreSubmitStepStatus = 'PENDING' | 'DONE' | 'FAILED';

/** One part of an App Review push, and Apple's words when it was refused. */
export interface AppStoreSubmitStep {
  key: AppStoreSubmitStepKey;
  status: AppStoreSubmitStepStatus;
  detail: string;
}

export interface AppBuildAppStoreRelease {
  track: AppStoreTrack;
  status: AppStoreReleaseStatus;
  step: AppStoreReleaseStep;
  /** What the push is doing right now. Empty once it is over. */
  stage: string;
  /** Apple's id for the processed build. Empty until processing finished. */
  asc_build_id: string;
  version_id: string;
  /** Why it FAILED. Empty otherwise. */
  error: string;
  /** Empty on a TestFlight push. */
  steps: AppStoreSubmitStep[];
  by: string;
  started_at: string;
  finished_at: string | null;
}

/** One file a build produced — Android makes an APK and an AAB from one compile. */
export interface AppBuildArtifact {
  kind: AppBuildArtifactKind;
  name: string;
  url: string;
  file_id: string;
  size_mb: number | null;
  /** Why this one is missing. Empty whenever there is a url. */
  error: string;
}

export interface AppBuildRow {
  id: string;
  build_no: string;
  platform: AppBuildPlatform;
  status: AppBuildStatus;
  version: string;
  /** CFBundleVersion / versionCode. Empty on rows from before the runner reported it. */
  build_number: string;
  bundle_id: string;
  artifacts: AppBuildArtifact[];
  build_name: string;
  artifact_url: string;
  /** Why a SUCCESS build has no download. Empty whenever there is one. */
  artifact_error: string;
  /** Why a FAILED build failed — the stage that broke. Empty otherwise. */
  error_message: string;
  size_mb: number | null;
  commit_sha: string;
  branch: string;
  commits: AppBuildCommit[];
  files_changed: number | null;
  insertions: number | null;
  deletions: number | null;
  workflow_run_url: string;
  duration_seconds: number | null;
  reported_by: string;
  trigger_source: AppBuildTrigger;
  /** Who started it — the portal account, or the GitHub actor who merged. */
  triggered_by: string;
  app_env: AppBuildEnv;
  requested_artifacts: AppBuildArtifactKind[];
  submit_to_play_store: boolean;
  /** What the runner is doing now. Empty once the build is over. */
  stage: string;
  stages: AppBuildStage[];
  /** Every push of this build's AAB to Google Play, oldest first. */
  play_releases: AppBuildPlayRelease[];
  /** Every push of this build's IPA to TestFlight or the App Store, oldest first. */
  app_store_releases: AppBuildAppStoreRelease[];
  slack_channel: string | null;
  slack_ts: string | null;
  slack_error: string | null;
  created_at: string | null;
}

/**
 * An iOS signing identity the server made through the App Store Connect API —
 * a Distribution certificate and the App Store profile built on it. Never
 * carries a key or a file; those are downloaded one at a time.
 */
export interface IosSigning {
  id: string;
  bundle_id: string;
  team_id: string;
  certificate_serial: string;
  profile_name: string;
  expires_at: string | null;
  created_by: string;
  created_at: string | null;
}

export type IosSigningFileKind = 'CERTIFICATE' | 'PROFILE' | 'P12' | 'API_KEY';

export interface IosSigningFile {
  file_name: string;
  content_base64: string;
  /** The .p12's password. Empty for every other kind. */
  password: string;
}

export interface AppBuildSettings {
  android_channel: string | null;
  ios_channel: string | null;
  /** Where staging builds are announced; null sends them to the production channel. */
  android_staging_channel: string | null;
  ios_staging_channel: string | null;
  /** Where Duncit CRM builds are announced, per environment. */
  crm_channel: string | null;
  crm_staging_channel: string | null;
  /** Where each studio app's builds are announced, per environment: one pair per app. */
  app_channels: AppBuildAppChannels[];
  last_reported_at: string | null;
  last_reported_by: string | null;
  play_store_configured: boolean;
  play_package_name: string;
  /** Whether the App Store Connect env entry holds a key and bundle ID. */
  app_store_configured: boolean;
  app_store_bundle_id: string;
  /** What the next iOS build signs with. Null until one is generated. */
  ios_signing: IosSigning | null;
}

/** One studio app's Slack channels; null sends its builds to the fallback channel. */
export interface AppBuildAppChannels {
  app: AppBuildApp;
  channel: string | null;
  staging_channel: string | null;
}

export interface AppBuildCiToken {
  token: string;
  secret_name: string;
  issued_for: string;
}

/** A push from a Builds table: the row, and the track of its store. */
export type PushToStore<T extends string> = (row: AppBuildRow, track: T) => void;
export type PushToPlay = PushToStore<PlayStoreTrack>;
export type PushToAppStore = PushToStore<AppStoreTrack>;

/** One build row, as both the member app and the Duncit CRM tables read it. */
const APP_BUILD_ROW_FIELDS = `
        id
        build_no
        platform
        status
        version
        build_number
        bundle_id
        artifacts {
          kind
          name
          url
          file_id
          size_mb
          error
        }
        build_name
        artifact_url
        artifact_error
        error_message
        size_mb
        commit_sha
        branch
        commits {
          hash
          subject
          author
        }
        files_changed
        insertions
        deletions
        workflow_run_url
        duration_seconds
        reported_by
        trigger_source
        triggered_by
        app_env
        requested_artifacts
        submit_to_play_store
        stage
        stages {
          name
          at
        }
        play_releases {
          track
          status
          version_code
          error
          by
          log
          started_at
          finished_at
        }
        app_store_releases {
          track
          status
          step
          stage
          asc_build_id
          version_id
          error
          steps {
            key
            status
            detail
          }
          by
          started_at
          finished_at
        }
        slack_channel
        slack_ts
        slack_error
        created_at
`;

export const APP_BUILDS_TABLE = gql`
  query AppBuildsTable($platform: AppBuildPlatform!, $query: TableQueryInput, $app_env: AppBuildEnv) {
    appBuildsTable(platform: $platform, query: $query, app_env: $app_env) {
      total
      rows { ${APP_BUILD_ROW_FIELDS} }
    }
  }
`;

/**
 * The Duncit CRM app's builds. A document of its own rather than an `app`
 * variable on the one above: the member app's page keeps sending exactly the
 * query it always has, whatever server version answers it.
 */
export const APP_BUILDS_TABLE_CRM = gql`
  query CrmAppBuildsTable($platform: AppBuildPlatform!, $query: TableQueryInput, $app_env: AppBuildEnv) {
    appBuildsTable(platform: $platform, query: $query, app_env: $app_env, app: CRM) {
      total
      rows { ${APP_BUILD_ROW_FIELDS} }
    }
  }
`;

/**
 * Every studio app's builds: one document, the application named in its variables. The member
 * app's and Duncit CRM's keep the documents they have always sent.
 */
export const APP_BUILDS_TABLE_STUDIO = gql`
  query StudioAppBuildsTable($platform: AppBuildPlatform!, $query: TableQueryInput, $app_env: AppBuildEnv, $app: AppBuildApp) {
    appBuildsTable(platform: $platform, query: $query, app_env: $app_env, app: $app) {
      total
      rows { ${APP_BUILD_ROW_FIELDS} }
    }
  }
`;

/** An application's builds document, and the variables that name the application in it. */
export const appBuildsTableOf = (app: AppBuildApp): { document: typeof APP_BUILDS_TABLE; variables: { app?: AppBuildApp } } => {
  if (app === 'DUNCIT') return { document: APP_BUILDS_TABLE, variables: {} };
  if (app === 'CRM') return { document: APP_BUILDS_TABLE_CRM, variables: {} };
  return { document: APP_BUILDS_TABLE_STUDIO, variables: { app } };
};

/** Only the member app's workflows submit to Google Play; the others build the same artifacts for the portal to release. */
export const submitsToPlayStore = (app: AppBuildApp): boolean => app === 'DUNCIT';

export const APP_BUILD_SETTINGS = gql`
  query AppBuildSettings($app: AppBuildApp) {
    appBuildSettings(app: $app) {
      android_channel
      ios_channel
      android_staging_channel
      ios_staging_channel
      crm_channel
      crm_staging_channel
      app_channels { app channel staging_channel }
      last_reported_at
      last_reported_by
      play_store_configured
      play_package_name
      app_store_configured
      app_store_bundle_id
      ios_signing {
        id
        bundle_id
        team_id
        certificate_serial
        profile_name
        expires_at
        created_by
        created_at
      }
    }
  }
`;

export const UPDATE_APP_BUILD_SETTINGS = gql`
  mutation UpdateAppBuildSettings($input: UpdateAppBuildSettingsInput!) {
    updateAppBuildSettings(input: $input) {
      android_channel
      ios_channel
      android_staging_channel
      ios_staging_channel
      crm_channel
      crm_staging_channel
      app_channels { app channel staging_channel }
      last_reported_at
      last_reported_by
      play_store_configured
      play_package_name
      app_store_configured
      app_store_bundle_id
      ios_signing {
        id
        bundle_id
        team_id
        certificate_serial
        profile_name
        expires_at
        created_by
        created_at
      }
    }
  }
`;

export const GENERATE_IOS_SIGNING: TypedDocumentNode<
  { generateIosSigning: Pick<IosSigning, 'id' | 'certificate_serial' | 'profile_name' | 'expires_at'> },
  { app: AppBuildApp }
> = gql`
  mutation GenerateIosSigning($app: AppBuildApp) {
    generateIosSigning(app: $app) {
      id
      certificate_serial
      profile_name
      expires_at
    }
  }
`;

export const IOS_SIGNING_FOR_BUILD: TypedDocumentNode<
  { iosSigningForBuild: IosSigning | null },
  { id: string }
> = gql`
  query IosSigningForBuild($id: ID!) {
    iosSigningForBuild(id: $id) {
      id
      bundle_id
      team_id
      certificate_serial
      profile_name
      expires_at
      created_by
      created_at
    }
  }
`;

/** A mutation, not a query: the .p12 and .p8 carry private keys and must not sit in the cache. */
export const DOWNLOAD_IOS_SIGNING_FILE: TypedDocumentNode<
  { downloadIosSigningFile: IosSigningFile },
  { id: string; kind: IosSigningFileKind }
> = gql`
  mutation DownloadIosSigningFile($id: ID!, $kind: IosSigningFileKind!) {
    downloadIosSigningFile(id: $id, kind: $kind) {
      file_name
      content_base64
      password
    }
  }
`;

export const DELETE_APP_BUILD = gql`
  mutation DeleteAppBuild($id: ID!) {
    deleteAppBuild(id: $id)
  }
`;

export const PUSH_APP_BUILD_TO_PLAY_STORE = gql`
  mutation PushAppBuildToPlayStore($id: ID!, $track: PlayStoreTrack!, $rollout_pct: Int, $confirm: ReleaseConfirmationInput) {
    pushAppBuildToPlayStore(id: $id, track: $track, rollout_pct: $rollout_pct, confirm: $confirm) {
      id
      build_no
      play_releases {
        track
        status
        version_code
        error
        by
        log
        started_at
        finished_at
      }
    }
  }
`;

export const PUSH_APP_BUILD_TO_APP_STORE = gql`
  mutation PushAppBuildToAppStore($id: ID!, $track: AppStoreTrack!, $confirm: ReleaseConfirmationInput) {
    pushAppBuildToAppStore(id: $id, track: $track, confirm: $confirm) {
      id
      build_no
      app_store_releases {
        track
        status
        step
        stage
        error
        steps {
          key
          status
          detail
        }
        finished_at
      }
    }
  }
`;

export interface AppBuildTriggerConfig {
  configured: boolean;
  repository: string;
  production_ref: string;
  staging_ref: string;
  reports_to: string;
}

export const APP_BUILD_TRIGGER_CONFIG = gql`
  query AppBuildTriggerConfig {
    appBuildTriggerConfig {
      configured
      repository
      production_ref
      staging_ref
      reports_to
    }
  }
`;

export const TRIGGER_APP_BUILD = gql`
  mutation TriggerAppBuild($input: TriggerAppBuildInput!) {
    triggerAppBuild(input: $input) {
      actions_url
      build {
        id
        build_no
        status
      }
    }
  }
`;

export const ISSUE_APP_BUILD_CI_TOKEN = gql`
  mutation IssueAppBuildCiToken {
    issueAppBuildCiToken {
      token
      secret_name
      issued_for
    }
  }
`;

/**
 * The longest a build workflow can run — the larger `timeout-minutes` of the
 * two, plus slack.
 *
 * A RUNNING row older than this cannot still be running: the runner was
 * cancelled or killed, so nothing was left to report the outcome. Spinning
 * forever claims a build is alive when it is not; saying so is honest.
 */
const MAX_BUILD_MINUTES = 130;

/** Statuses that mean "something is still expected to happen to this row". */
const LIVE_STATUSES = new Set<AppBuildStatus>(['QUEUED', 'RUNNING']);

export const isLive = (row: AppBuildRow): boolean => LIVE_STATUSES.has(row.status);

/**
 * A live row nothing is coming back for.
 *
 * RUNNING means the runner died mid-job; QUEUED means GitHub accepted the
 * dispatch and never scheduled a runner for it. One threshold covers both —
 * past the longest a build can legally take, neither can still be true.
 */
export const isStaleRunning = (row: AppBuildRow): boolean => {
  if (!isLive(row) || !row.created_at) return false;
  return Date.now() - new Date(row.created_at).getTime() > MAX_BUILD_MINUTES * 60_000;
};

/**
 * Whole minutes a live build has been going.
 *
 * Derived on the client from created_at, so it advances on its own between
 * polls — unlike anything the runner could report, which would be as old as
 * the last report that carried it.
 */
export const runningMinutes = (row: AppBuildRow): number => {
  if (!row.created_at) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(row.created_at).getTime()) / 60_000));
};

/**
 * A PUSHING release older than this belongs to a server that died mid-push —
 * nothing is coming back to finish it, so the button is offered again. Mirrors
 * the server's own staleness rule.
 */
const MAX_PUSH_MINUTES = 15;

export const PLAY_TRACKS: readonly PlayStoreTrack[] = ['INTERNAL', 'PRODUCTION'];

/** The push still being waited on, if any. */
export const isPushInFlight = (r: AppBuildPlayRelease): boolean =>
  r.status === 'PUSHING' && Date.now() - new Date(r.started_at).getTime() < MAX_PUSH_MINUTES * 60_000;

export const hasPushInFlight = (row: AppBuildRow): boolean => row.play_releases.some(isPushInFlight);

/** The newest push to one track — the one that says where that track stands. */
export const latestPlayRelease = (row: AppBuildRow, track: PlayStoreTrack): AppBuildPlayRelease | null => {
  for (let i = row.play_releases.length - 1; i >= 0; i -= 1) {
    const r = row.play_releases[i];
    if (r?.track === track) return r;
  }
  return null;
};

/**
 * Whether the push buttons do anything on this row. The server enforces the
 * same list; this only keeps a button from promising what it cannot do.
 */
export const canPushToPlay = (row: AppBuildRow): boolean =>
  row.platform === 'ANDROID' &&
  row.status === 'SUCCESS' &&
  row.app_env === 'PRODUCTION' &&
  row.artifacts.some((a) => a.kind === 'AAB' && a.url) &&
  !hasPushInFlight(row);

export const APP_STORE_TRACKS: readonly AppStoreTrack[] = ['TESTFLIGHT', 'APP_STORE'];

/**
 * No time rule here, unlike a Play push: the server's scheduler carries a
 * PUSHING entry on across restarts and gives up on its own after three hours,
 * so PUSHING always means something is still happening to it.
 */
export const isAppStorePushInFlight = (r: AppBuildAppStoreRelease): boolean => r.status === 'PUSHING';

export const hasAppStorePushInFlight = (row: AppBuildRow): boolean =>
  row.app_store_releases.some(isAppStorePushInFlight);

/** The newest push to one App Store track — the one that says where that track stands. */
export const latestAppStoreRelease = (row: AppBuildRow, track: AppStoreTrack): AppBuildAppStoreRelease | null => {
  for (let i = row.app_store_releases.length - 1; i >= 0; i -= 1) {
    const r = row.app_store_releases[i];
    if (r?.track === track) return r;
  }
  return null;
};

/**
 * Whether the App Store buttons do anything on this row. The server enforces
 * the same list; this only keeps a button from promising what it cannot do. A
 * build number is on the list because Apple wants it before the first byte.
 */
export const canPushToAppStore = (row: AppBuildRow): boolean =>
  row.platform === 'IOS' &&
  row.status === 'SUCCESS' &&
  row.app_env === 'PRODUCTION' &&
  row.build_number !== '' &&
  row.artifacts.some((a) => a.kind === 'IPA' && a.url) &&
  !hasAppStorePushInFlight(row);

/** `62.4 MB` for one file; `APK 62.4 MB · AAB 48.1 MB` when a build made several. */
export const sizeLabel = (row: AppBuildRow): string => {
  const sized = row.artifacts.flatMap((a) => (a.size_mb == null ? [] : [{ kind: a.kind, mb: a.size_mb.toFixed(1) }]));
  if (sized.length === 0) return '—';
  if (sized.length === 1) return `${sized[0].mb} MB`;
  return sized.map((a) => `${a.kind} ${a.mb} MB`).join(' · ');
};

/** `+12 / -34 (5 files)` — or an em-dash when the range was unknown. */
export const changesLabel = (row: AppBuildRow): string => {
  if (row.files_changed == null) return '—';
  return `+${row.insertions ?? 0} / -${row.deletions ?? 0} (${row.files_changed} files)`;
};

/** `4m 32s` from seconds. */
export const durationLabel = (row: AppBuildRow): string => {
  if (row.duration_seconds == null) return '—';
  const minutes = Math.floor(row.duration_seconds / 60);
  const seconds = row.duration_seconds % 60;
  return `${minutes}m ${seconds}s`;
};
