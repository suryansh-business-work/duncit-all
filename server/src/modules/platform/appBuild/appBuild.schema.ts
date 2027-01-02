import gql from 'graphql-tag';

export const appBuildTypeDefs = gql`
  "ANDROID is Google Play (an APK and an AAB). IOS is Apple: TestFlight and the App Store (an IPA)."
  enum AppBuildPlatform {
    ANDROID
    IOS
  }

  """
  RUNNING is written when the workflow STARTS and replaced in place when it
  finishes, so a build is visible while it is being made rather than only after.
  A row can sit RUNNING forever if the runner is cancelled or killed mid-job —
  nothing is left to report it — so treat an old RUNNING row as unknown, not live.

  QUEUED belongs to builds started from the Tech portal. Dispatching a workflow
  answers with no run id, so the row is written first and the runner claims it
  by dispatch_id. A QUEUED row that never becomes RUNNING means GitHub accepted
  the dispatch and never scheduled it.
  """
  enum AppBuildStatus {
    QUEUED
    RUNNING
    SUCCESS
    FAILED
  }

  "DUNCIT is the public member app. CRM is Duncit CRM, private to its organizations. VENUE, HOST, CLUB, BRAND and GIG are the five public studio apps, all built from app/studio-app. Builds from before the CRM app existed are DUNCIT."
  enum AppBuildApp {
    "The member app (app/mobile-app)."
    DUNCIT
    "The internal Duncit CRM app (app/crm-app)."
    CRM
    "Venue Studio by Duncit, the public app for venue owners (app/studio-app, studio venue)."
    VENUE
    "Host Studio, the public app for hosts (app/studio-app, studio host)."
    HOST
    "Club Admin Studio, the public app for club admins (app/studio-app, studio club)."
    CLUB
    "Brand Studio, the public app for partner brand managers (app/studio-app, studio brand)."
    BRAND
    "Gig Jobs, the public app for gig workers and the people who post gigs (app/studio-app, studio gig)."
    GIG
  }

  "Which server and database the built app talks to."
  enum AppBuildEnv {
    PRODUCTION
    STAGING
  }

  "What started a build."
  enum AppBuildTrigger {
    "A merge to main."
    PUSH
    "Someone pressed Create build in the Tech portal."
    PORTAL
  }

  """
  A stage the runner entered, stamped when it got there. Reported as the build
  goes, so a running build can say what it is doing rather than only how long it
  has been doing it.
  """
  type AppBuildStage {
    name: String!
    at: String!
  }

  type AppBuildCommit {
    hash: String!
    subject: String!
    author: String!
  }

  "INTERNAL reaches the internal testers, CLOSED the closed testing track, PRODUCTION everyone the app's distribution reaches (every user of the member app; the named organizations of Duncit CRM)."
  enum PlayStoreTrack {
    "Only the testers listed on the app's internal testing track can install it."
    INTERNAL
    "Only the testers of the app's closed testing track."
    CLOSED
    "Everyone the app's distribution reaches: every user for the member app, the named organizations for Duncit CRM."
    PRODUCTION
  }

  """
  PUSHING while the server is uploading and committing with Google — that takes
  longer than a request should, so the mutation answers at once and the row
  reports the outcome. Then RELEASED or FAILED.
  """
  enum PlayReleaseStatus {
    PUSHING
    RELEASED
    FAILED
  }

  """
  One push of a build's AAB to Google Play. A build keeps every push it has had,
  oldest first: a failed one followed by a good one is two facts, and internal
  testing followed by production is two releases.
  """
  type AppBuildPlayRelease {
    track: PlayStoreTrack!
    status: PlayReleaseStatus!
    "The version code Google filed the bundle under. Empty until it answered."
    version_code: String!
    "The share of users a staged rollout started at. Null when everyone got it."
    rollout_pct: Int
    "Made as a draft: the Play Console rolls it out (a private app's first production release)."
    draft: Boolean!
    "PUBLIC, MANAGED_GOOGLE_PLAY_PRIVATE or APPLE_CUSTOM_APP. Empty on a push from before it was kept."
    distribution: String!
    "The organization IDs a private release was for."
    organizations: [String!]!
    release_notes: String!
    release_state: MobileReleaseState!
    "Why it FAILED. Empty otherwise."
    error: String!
    "Who pressed the button."
    by: String!
    "What each step of the push did, in order, each line stamped with its time. Empty on a push made before logs were kept."
    log: [String!]!
    started_at: String!
    finished_at: String
  }

  "TESTFLIGHT uploads the IPA and waits for Apple to process it. APP_STORE also applies the store listing and submits the version to App Review."
  enum AppStoreTrack {
    "Uploaded to App Store Connect and processed for TestFlight testers."
    TESTFLIGHT
    "Uploaded, the store listing applied from Store Listing, and submitted to App Review."
    APP_STORE
  }

  """
  PUSHING for the whole journey — upload, Apple's processing (minutes to half an
  hour), listing, submission — then RELEASED or FAILED. Unlike a Play push there
  is no stale timeout: the server's scheduler carries a PUSHING entry on across
  restarts, and gives up only after three hours.
  """
  enum AppStoreReleaseStatus {
    PUSHING
    RELEASED
    FAILED
  }

  "Which part of an App Store push is next."
  enum AppStoreReleaseStep {
    UPLOAD
    PROCESSING
    LISTING
    SUBMIT
    DONE
  }

  "The parts of an App Review push that are reported one by one, in the order they run."
  enum AppStoreSubmitStepKey {
    VERSION
    BUILD
    LISTING
    REVIEW
  }

  enum AppStoreSubmitStepStatus {
    PENDING
    DONE
    FAILED
  }

  type AppStoreSubmitStep {
    key: AppStoreSubmitStepKey!
    status: AppStoreSubmitStepStatus!
    "App Store Connect's own words when the step FAILED. Empty otherwise."
    detail: String!
  }

  """
  One push of a build's IPA to TestFlight or App Review. A build keeps every one,
  oldest first. RELEASED on the TESTFLIGHT track means Apple finished processing
  the build; on APP_STORE it means the version was submitted for review — the
  review's outcome is Apple's to report, in App Store Connect.
  """
  type AppBuildAppStoreRelease {
    track: AppStoreTrack!
    status: AppStoreReleaseStatus!
    step: AppStoreReleaseStep!
    "What the push is doing right now."
    stage: String!
    "Apple's id for the processed build. Empty until processing finished."
    asc_build_id: String!
    "Apple's id for the App Store version this build was attached to. APP_STORE track only."
    version_id: String!
    "PUBLIC, MANAGED_GOOGLE_PLAY_PRIVATE or APPLE_CUSTOM_APP. Empty on a push from before it was kept."
    distribution: String!
    "The organization IDs a private release was for."
    organizations: [String!]!
    release_notes: String!
    release_state: MobileReleaseState!
    "Why it FAILED. Empty otherwise."
    error: String!
    "What the App Review push has done so far. Empty on a TestFlight push and on one from before steps were kept."
    steps: [AppStoreSubmitStep!]!
    by: String!
    started_at: String!
    finished_at: String
  }

  """
  What one build produced. Android emits two — an APK to sideload and an AAB to
  upload to Play — and they are ONE build, so they share a row rather than
  racing each other for the newest-first sort.
  """
  enum AppBuildArtifactKind {
    APK
    AAB
    IPA
  }

  type AppBuildArtifact {
    kind: AppBuildArtifactKind!
    "The artifact's file name."
    name: String!
    "The download link, served from the VPS build store. Empty if it never stored."
    url: String!
    "The handle it is removed by — its file name in the build store."
    file_id: String!
    size_mb: Float
    "Why this one is missing. Empty whenever there is a url."
    error: String!
  }

  """
  One CI build of the mobile app — made by the android-build / ios-build
  GitHub Actions workflows on every merge to main, uploaded to ImageKit and
  announced on Slack. The row is the store of record; Slack is a notification.
  """
  type AppBuild {
    id: ID!
    "Permanent human-readable id (DUN-BLD-000001)."
    build_no: String!
    platform: AppBuildPlatform!
    status: AppBuildStatus!
    version: String!
    """
    The store's build identifier — CFBundleVersion on iOS, versionCode on
    Android — minted by the runner. Empty on builds reported before it was sent;
    those cannot be pushed to App Store Connect, which needs it up front.
    """
    build_number: String!
    "The store identifier this build shipped under (iOS bundleIdentifier / Android package)."
    bundle_id: String!
    """
    Everything this build produced: an APK and an AAB on Android, an IPA on iOS.
    Empty on a FAILED build. Rows written before builds shipped two artifacts
    report their single one here too, so this is always the whole answer.
    """
    artifacts: [AppBuildArtifact!]!
    "The primary artifact's file name (the APK on Android, the IPA on iOS)."
    build_name: String!
    """
    The primary artifact's download link, served from the VPS build store. Empty
    on a FAILED build, and on a SUCCESS build whose artifact could not be stored.
    Prefer the artifacts list — this names only the first of them.
    """
    artifact_url: String!
    "The handle the primary artifact is removed by — its file name in the build store."
    artifact_file_id: String!
    """
    Why a SUCCESS build has no download. Empty whenever there is one. A build
    that compiled but could not be stored is still reported and announced, so
    this is what tells the two apart.
    """
    artifact_error: String!
    """
    Why a FAILED build failed — the workflow stage that broke, and the runner's
    own message where there is one. Empty on every other status. A red row that
    cannot say what went wrong sends you to the GitHub log for a fact the row
    should already have.
    """
    error_message: String!
    size_mb: Float
    commit_sha: String!
    branch: String!
    "The commits this build shipped."
    commits: [AppBuildCommit!]!
    files_changed: Int
    insertions: Int
    deletions: Int
    workflow_run_id: String!
    workflow_run_url: String!
    duration_seconds: Int
    "Who the CI authenticated as when it reported the build."
    reported_by: String!
    """
    Correlates the row the portal wrote at dispatch with the reports the runner
    sends afterwards. Empty on push-triggered builds, which have a run id from
    their first report and need no other join key.
    """
    dispatch_id: String!
    trigger_source: AppBuildTrigger!
    """
    Who started it — the portal account that pressed Create build, or the GitHub
    actor whose merge triggered it.
    """
    triggered_by: String!
    "Which server and database this build's app points at."
    app_env: AppBuildEnv!
    "Which app was built."
    app: AppBuildApp!
    "SHA-256 of the certificate an Android build was signed with. Empty when not reported."
    signing_fingerprint: String!
    """
    What was asked for, as opposed to the artifacts list, which is what was
    actually produced.
    An APK that was requested and never appeared is a gap you can see.
    """
    requested_artifacts: [AppBuildArtifactKind!]!
    "Whether this build was requested for Google Play internal testing."
    submit_to_play_store: Boolean!
    "What the runner is doing now. Empty once the build is over."
    stage: String!
    "Every stage this run has entered, in order."
    stages: [AppBuildStage!]!
    "Every push of this build's AAB to Google Play, oldest first."
    play_releases: [AppBuildPlayRelease!]!
    "Every push of this build's IPA to TestFlight or the App Store, oldest first."
    app_store_releases: [AppBuildAppStoreRelease!]!
    slack_channel: String
    slack_ts: String
    "Why the Slack post did not happen, when it did not."
    slack_error: String
    created_at: String
  }

  type AppBuildTablePage {
    rows: [AppBuild!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  """
  A one-shot pass that lets CI hand a build artifact to the server, which then
  puts it on ImageKit. This used to be an ImageKit client-upload signature, so CI
  could post straight to ImageKit and skip the server body cap. A signature needs
  the public and private keys to be a matched pair from one account, and when they
  are not, ImageKit rejects the upload as an invalid signature parameter and says
  nothing about which key is wrong. The server uploads on the private key alone
  now, so there is no signature and no public key to mismatch.
  """
  type AppBuildUploadAuth {
    "POST the artifact here as multipart form-data, with the ticket in the query string."
    upload_url: String!
    "Single-use and short-lived. Spent by the upload, so it is worthless in a log."
    ticket: String!
    "The ImageKit folder build artifacts land in."
    folder: String!
  }

  "One app's own build channels: production and staging, both platforms."
  type AppBuildAppChannels {
    app: AppBuildApp!
    "Where its production builds and store releases are announced. Null sends them to the member app's builds channel of the platform."
    channel: String
    "Where its staging builds are announced. Null sends them to its production channel."
    staging_channel: String
  }

  "Which Slack channels build announcements post to (stored on the SLACK env entry)."
  type AppBuildSettings {
    "Where production Android builds are announced."
    android_channel: String
    "Where production iOS builds are announced."
    ios_channel: String
    "Where staging Android builds are announced. Null sends them to the production channel."
    android_staging_channel: String
    "Where staging iOS builds are announced. Null sends them to the production channel."
    ios_staging_channel: String
    "Where production Duncit CRM builds are announced. Null sends them to the Android builds channel."
    crm_channel: String
    "Where staging Duncit CRM builds are announced. Null sends them to the CRM production channel."
    crm_staging_channel: String
    "Where production Venue Studio builds are announced. Null sends them to the member app's builds channel."
    venue_channel: String @deprecated(reason: "Read the VENUE entry of app_channels.")
    "Where staging Venue Studio builds are announced. Null sends them to the Venue Studio production channel."
    venue_staging_channel: String @deprecated(reason: "Read the VENUE entry of app_channels.")
    "Where each app with channels of its own (every app but the member app) is announced, in the registry's order. Duncit CRM's and Venue Studio's entries are crm_channel and venue_channel."
    app_channels: [AppBuildAppChannels!]!
    "When CI last reported any build. Null means the workflows have never reached us."
    last_reported_at: String
    "Which account the last report authenticated as."
    last_reported_by: String
    """
    Whether a Google Play service account and package name are configured
    (Environment Variables → Google Play). The push buttons stay visible without
    it, and the reason is what they say when pressed.
    """
    play_store_configured: Boolean!
    "The package name releases go to. Empty when not configured."
    play_package_name: String!
    """
    Whether an App Store Connect API key and bundle ID are configured
    (Environment Variables → App Store Connect). Generating iOS signing files
    needs it.
    """
    app_store_configured: Boolean!
    "The bundle ID iOS signing files are made for. Empty when not configured."
    app_store_bundle_id: String!
    "The newest iOS signing identity — what the next iOS build signs with. Null until one is generated."
    ios_signing: IosSigning
  }

  """
  An iOS signing identity the server made through the App Store Connect API: an
  Apple Distribution certificate for a key pair generated on the server, and the
  App Store provisioning profile built on it. Identities are kept, never
  replaced, so an older build's files stay downloadable.
  """
  type IosSigning {
    id: ID!
    bundle_id: String!
    team_id: String!
    certificate_serial: String!
    profile_name: String!
    "When the certificate, and the profile built on it, stop signing."
    expires_at: String
    "Who generated it."
    created_by: String!
    created_at: String
  }

  "The files an iOS signing identity can be downloaded as."
  enum IosSigningFileKind {
    "The Apple Distribution certificate (.cer) — public, no key."
    CERTIFICATE
    "The App Store provisioning profile (.mobileprovision)."
    PROFILE
    "The certificate with its private key (.p12), under a password made for this download."
    P12
    "The App Store Connect API key (.p8) the identity was made with."
    API_KEY
  }

  type IosSigningFile {
    file_name: String!
    content_base64: String!
    "The .p12's password. Empty for every other kind."
    password: String!
  }

  """
  Everything the ios-build workflow signs and uploads with. CI only — it carries
  private keys, and every read is logged.
  """
  type IosSigningBundle {
    team_id: String!
    bundle_id: String!
    profile_uuid: String!
    profile_name: String!
    profile_base64: String!
    p12_base64: String!
    p12_password: String!
    asc_key_id: String!
    asc_issuer_id: String!
    "The .p8 as PEM."
    asc_private_key: String!
  }

  """
  A credential for the build workflows, shown once and never stored.

  CI cannot read this database without already being authenticated, so one secret
  has to live in GitHub — that part is unavoidable. What is avoidable is
  hand-crafting the JWT: this mints one for the signed-in admin, with exactly
  their roles, so the Tech portal is where the credential comes from even though
  GitHub is where it is kept.
  """
  type AppBuildCiToken {
    token: String!
    "The GitHub Actions repo secret this belongs in."
    secret_name: String!
    "The account the token authenticates as."
    issued_for: String!
  }

  input AppBuildCommitInput {
    hash: String!
    subject: String!
    author: String
  }

  input AppBuildArtifactInput {
    kind: AppBuildArtifactKind!
    name: String!
    url: String
    file_id: String
    size_mb: Float
    "Why this one is missing — the build still counts as a success without it."
    error: String
  }

  input ReportAppBuildInput {
    platform: AppBuildPlatform!
    "Which app was built. Left out, the member app (every reporter from before the CRM app)."
    app: AppBuildApp
    "Which server the built app talks to. Left out, a new build from the staging branch is STAGING and any other PRODUCTION."
    app_env: AppBuildEnv
    "Defaults to SUCCESS. FAILED rows carry no artifact."
    status: AppBuildStatus
    version: String!
    "CFBundleVersion / versionCode the runner built with. Needed to upload the build to Apple."
    build_number: String
    bundle_id: String
    "SHA-256 of the Android upload certificate the runner signed with."
    signing_fingerprint: String
    """
    The dispatch this run is fulfilling, when the portal started it. Claims the
    QUEUED row the portal already wrote instead of creating a second one, and
    carries the operator's env and artifact choices onto the reports.
    """
    dispatch_id: String
    """
    What the runner is doing right now, e.g. "Compiling with Gradle". Sent with
    a RUNNING report as the build moves through its stages; each distinct value
    is appended to the build's stage list.
    """
    stage: String
    "The GitHub actor whose merge triggered a push build."
    triggered_by: String
    """
    Everything the build produced. When present this is the whole truth and the
    singular artifact_* fields below are ignored; those remain only so a reporter
    talking to a server that predates this list still lands its primary artifact.
    """
    artifacts: [AppBuildArtifactInput!]
    build_name: String
    artifact_url: String
    artifact_file_id: String
    """
    Why the artifact is missing on an otherwise successful build. Send this
    instead of failing the report: a build that compiled still deserves its row
    and its Slack post, and this is the line that explains the absent download.
    """
    artifact_error: String
    "Why the build failed. Ignored unless status is FAILED."
    error_message: String
    size_mb: Float
    commit_sha: String
    branch: String
    commits: [AppBuildCommitInput!]
    files_changed: Int
    insertions: Int
    deletions: Int
    workflow_run_id: String
    workflow_run_url: String
    duration_seconds: Int
  }

  """
  A build asked for from the Tech portal, rather than one that happened because
  something was merged.
  """
  input TriggerAppBuildInput {
    platform: AppBuildPlatform!
    "Which app to build. Left out, the member app. CRM builds an APK and/or AAB on Android and an IPA on iOS; Play submission is ignored for it."
    app: AppBuildApp
    """
    Which server and database the built app talks to. This is baked into the
    binary at compile time and cannot be changed afterwards, which is the whole
    reason the choice is here.
    """
    app_env: AppBuildEnv!
    """
    Which artifacts to produce. Android accepts APK, AAB or both; iOS accepts
    only IPA. Asking for fewer is faster — an APK-only Android build skips the
    bundle task entirely.
    """
    artifacts: [AppBuildArtifactKind!]!
    "Submit an Android AAB to Google Play internal testing after it builds."
    submit_to_play_store: Boolean = false
    "Branch or tag to build. Defaults to main for PRODUCTION, staging for STAGING."
    ref: String
  }

  "Where a dispatched build can be watched while the runner picks it up."
  type TriggerAppBuildResult {
    build: AppBuild!
    """
    The workflow's run list on GitHub, filtered to this branch. A dispatch
    answers before a run exists, so this is the only link available until the
    runner sends its first report and the row gains a real run url.
    """
    actions_url: String!
  }

  input UpdateAppBuildSettingsInput {
    "Slack channel ID (e.g. C0123ABCD) Android builds announce to. Empty clears it."
    android_channel: String
    "Slack channel ID iOS builds announce to. Empty clears it."
    ios_channel: String
    "Slack channel ID staging Android builds announce to. Empty sends them to the production channel."
    android_staging_channel: String
    "Slack channel ID staging iOS builds announce to. Empty sends them to the production channel."
    ios_staging_channel: String
    "Slack channel ID production Duncit CRM builds announce to. Empty falls back to the Android builds channel."
    crm_channel: String
    "Slack channel ID staging Duncit CRM builds announce to. Empty falls back to the CRM production channel."
    crm_staging_channel: String
    "Slack channel ID production Venue Studio builds announce to. Empty falls back to the member app's builds channel."
    venue_channel: String @deprecated(reason: "Send app_channel with app VENUE.")
    "Slack channel ID staging Venue Studio builds announce to. Empty falls back to the Venue Studio production channel."
    venue_staging_channel: String @deprecated(reason: "Send app_channel with app VENUE.")
    "One app's own channels (any app but DUNCIT). Saved after the fields above, so it wins over crm_channel or venue_channel naming the same app."
    app_channel: AppBuildAppChannelsInput
  }

  "One app's own build channels. A side left out stays as it is; an empty one clears it."
  input AppBuildAppChannelsInput {
    "Any app but DUNCIT, which announces per platform (android_channel, ios_channel)."
    app: AppBuildApp!
    "Slack channel ID its production builds and store releases announce to. Empty falls back to the member app's builds channel."
    channel: String
    "Slack channel ID its staging builds announce to. Empty falls back to its production channel."
    staging_channel: String
  }

  "Whether the portal can start builds, and what it would build from."
  type AppBuildTriggerConfig {
    """
    False when no GitHub token is configured. The Create build button is
    disabled rather than hidden, so the reason is discoverable.
    """
    configured: Boolean!
    "owner/repo builds are dispatched against. Empty when not configured."
    repository: String!
    "Default branch for a PRODUCTION build."
    production_ref: String!
    "Default branch for a STAGING build."
    staging_ref: String!
    """
    Where a dispatched build reports back to — this server. A build always
    records itself in the portal it was started from, whichever stack its app
    is pointed at.
    """
    reports_to: String!
  }

  "One downloadable Duncit CRM build: an APK and an AAB on Android, an IPA on iOS."
  type CrmAppDownloadBuild {
    build_no: String!
    version: String!
    build_number: String
    "Which platform this build is for."
    platform: AppBuildPlatform!
    apk_url: String! @deprecated(reason: "Read artifacts: it lists the APK, the AAB and the IPA. Empty on iOS.")
    "The size of the file a phone installs: the APK on Android, the IPA on iOS."
    size_mb: Float
    "Every file this build stored, each with its own download link."
    artifacts: [AppBuildArtifact!]!
    app_env: AppBuildEnv!
    created_at: String
  }

  "A Slack channel CRM staff can pick for their app's build announcements."
  type CrmSlackChannel {
    id: ID!
    name: String!
    is_private: Boolean!
    "Whether the Duncit bot is in it — it must be, to post."
    is_member: Boolean!
  }

  "Where each environment's Duncit CRM APK is announced on Slack."
  type CrmAppBuildSettings {
    slack_configured: Boolean!
    production_channel: String
    staging_channel: String
    channels: [CrmSlackChannel!]!
    "Why the channel list could not be read, when it could not."
    channels_error: String
  }

  input UpdateCrmAppBuildSettingsInput {
    "Slack channel ID for production builds; empty falls back to the Android builds channel."
    production_channel: String
    "Slack channel ID for staging builds; empty falls back to the production channel."
    staging_channel: String
  }

  "The newest successful Duncit CRM build of each platform and environment; null where none has been built yet."
  type CrmAppDownload {
    "The newest production Android build (APK and AAB)."
    production: CrmAppDownloadBuild
    "The newest staging Android build (APK and AAB)."
    staging: CrmAppDownloadBuild
    "The newest production iOS build (IPA)."
    ios_production: CrmAppDownloadBuild
    "The newest staging iOS build (IPA)."
    ios_staging: CrmAppDownloadBuild
  }

  extend type Query {
    """
    CI builds of one application on one platform, newest first, with every artifact, stage and store push of each
    (Tech portal Builds tables). A row's id is what the pushes and releasePreflight take.
    """
    appBuildsTable(
      platform: AppBuildPlatform!
      "Searches build number, version, file name, commit, branch, commit subject and who triggered it. Sorts by created_at (newest first), version, status, build_name, size_mb, duration_seconds, branch, app_env, triggered_by or reported_by. Filters on status, version, branch, app_env, created_at, build_name, commit_sha, size_mb, duration_seconds, triggered_by or reported_by."
      query: TableQueryInput
      "Only builds that talk to this server. Left out, both."
      app_env: AppBuildEnv
      "Whose builds: any AppBuildApp. Left out, DUNCIT."
      app: AppBuildApp
    ): AppBuildTablePage!
    "The newest downloadable Duncit CRM Android and iOS builds per environment, for the CRM portal's Download app page. CRM staff only."
    crmAppDownload: CrmAppDownload!
    "Which Slack channels Duncit CRM builds announce to, with the channels the bot can see. CRM staff only."
    crmAppBuildSettings: CrmAppBuildSettings!
    "Where builds are announced, when CI last reported one, whether each store is connected and what the next iOS build signs with. Tech/Super admin only."
    appBuildSettings(
      "Narrows the last report and the store status to one application (any AppBuildApp). Left out, the newest report of any and the member app's stores."
      app: AppBuildApp
    ): AppBuildSettings!
    "Whether builds can be started from here (GitHub is connected), the repository, and the branch each environment builds from. Tech/Super admin only."
    appBuildTriggerConfig: AppBuildTriggerConfig!
    "The iOS signing identity a build was signed with. Null on Android and on builds from before one existed."
    iosSigningForBuild(
      "The build's id, as appBuildsTable lists it. Not its DUN-BLD number."
      id: ID!
    ): IosSigning
    "The newest iOS signing identity with its files and the upload key, for the ios-build workflow."
    iosSigningBundle: IosSigningBundle!
  }

  "The signing of one app's countdown widget (its iOS Live Activity extension). CI only."
  type IosWidgetSigning {
    "The widget's own App ID: the app's bundle ID plus .countdown."
    bundle_id: String!
    profile_uuid: String!
    profile_name: String!
    profile_base64: String!
  }

  extend type Mutation {
    "Choose the Slack channels Duncit CRM builds announce to (each must be one the bot can see, or empty). CRM staff only."
    updateCrmAppBuildSettings(
      "The channels to announce on. A field left out stays as it is."
      input: UpdateCrmAppBuildSettingsInput!
    ): CrmAppBuildSettings!
    """
    Record a CI build (and, once it finishes, announce it on the platform's
    Slack channel, best-effort). Tech/Super admin only — the workflow
    authenticates with a TECH_MANAGER JWT, the same way release-notify does.

    Reports are keyed on workflow_run_id, so the RUNNING report a workflow sends
    at its start and the SUCCESS/FAILED report it sends at its end are the SAME
    row, not two. Slack hears only about the finished one — a channel that
    announced every build twice would be ignored within a week.
    """
    reportAppBuild(input: ReportAppBuildInput!): AppBuild!
    """
    Start a build of one application on GitHub Actions. Tech/Super admin only.

    Writes a QUEUED row, then dispatches the platform's workflow; the row is
    deleted again if GitHub refuses, so a row always has a run. The run reports
    back to THIS server whichever server its app talks to, so a staging portal
    needs its own CI token in the repo secrets. With submit_to_play_store it
    also sends the finished AAB to Google Play internal testing.
    """
    triggerAppBuild(
      "What to build."
      input: TriggerAppBuildInput!
    ): TriggerAppBuildResult!
    "Authorise one build-artifact upload through the server. Tech/Super admin only."
    appBuildUploadAuth: AppBuildUploadAuth!
    """
    Mint a CI credential for the caller, to paste into the GitHub repo secret.
    Grants nothing the caller does not already hold — it re-signs their own
    identity — but it is audited, because a copyable long-lived token is worth
    knowing the origin of. Tech/Super admin only.
    """
    issueAppBuildCiToken: AppBuildCiToken!
    "Choose the Slack channels builds of every application are announced on. A field left out stays as it is. Needs a default Slack entry in Environment Variables. Tech/Super admin only."
    updateAppBuildSettings(
      "The channels to change."
      input: UpdateAppBuildSettingsInput!
    ): AppBuildSettings!
    """
    Delete a build and the artifact it points at. Tech/Super admin only.

    The stored file goes with the row — leaving it would fill the disk with
    artifacts nothing links to. An artifact that is already gone is not an
    error: the row must always be removable.
    """
    deleteAppBuild(
      "The build's id, as appBuildsTable lists it. Not its DUN-BLD number."
      id: ID!
    ): Boolean!
    """
    Release a build's stored AAB to a Google Play track of its own app. Answers as soon as the push is recorded as
    PUSHING; the build's row says how it ended. PRODUCTION needs confirm, exactly as releasePreflight gave it. A Duncit
    CRM build goes to production only as a private app (its organizations confirmed, no public Play page), and its first
    one is a draft that someone rolls out in the Play Console. Any production build with a stored AAB qualifies; Google
    refuses a version code lower than the track has, and the row says so. Tech/Super admin only.
    """
    pushAppBuildToPlayStore(
      "The Android build's id, as appBuildsTable lists it. Not its DUN-BLD number."
      id: ID!
      track: PlayStoreTrack!
      "Start a staged rollout at this whole percentage of users, 1 to 100. PRODUCTION of the member app only. Left out or 100, everyone."
      rollout_pct: Int
      "Required for PRODUCTION. Left out for INTERNAL and CLOSED."
      confirm: ReleaseConfirmationInput
    ): AppBuild!
    """
    Upload a build's stored IPA to App Store Connect from this server. Answers as soon as the push is recorded as
    PUSHING; the build's row says which step it is on and how it ended. TESTFLIGHT ends once Apple has processed the
    build. APP_STORE then applies the store listing and submits the version to App Review; it needs confirm, exactly as
    releasePreflight gave it. A Duncit CRM build goes to review only as a custom app, and after approval it waits in App
    Store Connect for someone to release it. Tech/Super admin only.
    """
    pushAppBuildToAppStore(
      "The iOS build's id, as appBuildsTable lists it. Not its DUN-BLD number."
      id: ID!
      track: AppStoreTrack!
      "Required for APP_STORE. Left out for TESTFLIGHT."
      confirm: ReleaseConfirmationInput
    ): AppBuild!
    """
    Make a new iOS signing identity at Apple with the App Store Connect key:
    registers the bundle ID and its capabilities if missing, then creates an
    Apple Distribution certificate and an App Store profile. The previous
    identity is kept and not revoked. For Duncit CRM and the studio apps it makes
    a profile for that app's bundle ID on the current certificate. app left out,
    the member app. Tech/Super admin only.
    """
    generateIosSigning(
      "Whose signing files: any AppBuildApp. Left out, DUNCIT."
      app: AppBuildApp
    ): IosSigning!
    """
    Everything the crm-ios-build workflow signs and uploads with, for the
    Duncit CRM bundle ID on the APP_STORE_CONNECT env entry. The CRM app signs
    with the member app's current Apple Distribution certificate; the first call
    after that certificate changes registers the CRM bundle ID if Apple has not
    seen it and makes an App Store profile for it, which is why this is a
    mutation. Tech/Super admin only.
    """
    crmIosSigningBundle: IosSigningBundle!
    """
    Everything an app's own iOS workflow (crm-ios-build, studio-ios-build) signs
    and uploads with, for that app's bundle ID on the APP_STORE_CONNECT env
    entry. These apps sign with the member app's current Apple Distribution
    certificate; the first call after that certificate changes registers the
    bundle ID if Apple has not seen it and makes an App Store profile for it,
    which is why this is a mutation. Refused for DUNCIT, whose workflow reads
    iosSigningBundle. Tech/Super admin only.
    """
    appIosSigningBundle(
      "Whose signing files: CRM or a studio app (VENUE, HOST, CLUB, BRAND, GIG)."
      app: AppBuildApp!
    ): IosSigningBundle!
    """
    The App Store profile of an app's countdown widget, on the member app's
    current certificate. The first call registers the widget's App ID and makes
    the profile, which is why this is a mutation. DUNCIT or a studio app.
    Tech/Super admin only.
    """
    iosWidgetSigning(app: AppBuildApp!): IosWidgetSigning!
    """
    One file of an iOS signing identity, for download. A mutation rather than a
    query so private keys never sit in a client cache; every call is logged.
    Tech/Super admin only.
    """
    downloadIosSigningFile(id: ID!, kind: IosSigningFileKind!): IosSigningFile!
  }
`;
