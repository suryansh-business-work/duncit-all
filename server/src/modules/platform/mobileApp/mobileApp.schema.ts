import gql from 'graphql-tag';

export const mobileAppTypeDefs = gql`
  "Who an application is for."
  enum MobileAppAudience {
    "Anyone may install it."
    PUBLIC
    "Only named organizations and their people."
    ORGANIZATION
  }

  "How a store hands an application out. A production build does not mean a public one."
  enum MobileDistributionMode {
    PUBLIC
    MANAGED_GOOGLE_PLAY_PRIVATE
    APPLE_CUSTOM_APP
  }

  "Where a stored artifact can be sent. Testing: PLAY_INTERNAL, PLAY_CLOSED and TESTFLIGHT. Production: PLAY_PRODUCTION and APP_REVIEW. Open testing is deliberately not one of them."
  enum MobileReleaseTarget {
    PLAY_INTERNAL
    PLAY_CLOSED
    PLAY_PRODUCTION
    TESTFLIGHT
    APP_REVIEW
  }

  """
  One vocabulary for a release, whichever store it is on. RELEASED is said only
  when the store itself says the version is out.
  """
  enum MobileReleaseState {
    DRAFT
    VALIDATING
    UPLOADING
    PROCESSING
    READY_FOR_TESTING
    TESTING
    READY_FOR_REVIEW
    SUBMITTED
    IN_REVIEW
    APPROVED
    READY_FOR_RELEASE
    RELEASED
    REJECTED
    FAILED
    HALTED
  }

  "How far a person has got with one setting that lives in a store's console. CONFIRMED is that person's word, after looking."
  enum MobileSetupStatus {
    NOT_STARTED
    IN_PROGRESS
    CONFIRMED
  }

  """
  Where a private application's distribution stands. CONFIRMED is a person's
  word: no store API reports the setting. PUBLICLY_VISIBLE is the store's: it
  shows a public page for an application that must not have one.
  """
  enum MobileDistributionState {
    NOT_REQUIRED
    NOT_CONFIGURED
    NEEDS_CONFIRMATION
    CONFIRMED
    PUBLICLY_VISIBLE
  }

  type MobileBuildRef {
    id: ID!
    build_no: String!
    version: String!
    build_number: String!
    status: AppBuildStatus!
    app_env: AppBuildEnv!
    created_at: String!
  }

  "The newest production push that reached a store. Whether it is out is on the Releases table."
  type MobileReleaseRef {
    build_no: String!
    version: String!
    build_number: String!
    at: String
  }

  type MobileAppPlatform {
    platform: AppBuildPlatform!
    "The package name or bundle ID set for this application. Empty when it is not set."
    identifier: String!
    distribution: MobileDistributionMode!
    distribution_state: MobileDistributionState!
    "Whether a key and an identifier are set. Not whether the store accepts them: test the connection for that."
    store_configured: Boolean!
    "Whether it is released with the same provider account as the other application."
    shared_account: Boolean!
    latest_build: MobileBuildRef
    latest_production_build: MobileBuildRef
    latest_release: MobileReleaseRef
    "Rejections and approved versions still waiting on a person."
    open_issues: Int!
    release_targets: [MobileReleaseTarget!]!
    "What the next iOS build signs with. Null on Android, and until there is one."
    signing: IosSigning
    "SHA-256 of the upload certificate the newest Android build reported. Empty until one does."
    signing_fingerprint: String!
    signing_fingerprint_build_no: String!
    "What the last connection test answered. Null when none was made."
    connection_ok: Boolean
    connection_message: String!
    connection_checked_at: String
    connection_checked_by: String!
    "Where this application is sold. The App Store is set to it on every release; Google Play's countries are only compared."
    availability: MobileAvailability!
  }

  "One of the two mobile applications."
  type MobileApp {
    app: AppBuildApp!
    name: String!
    audience: MobileAppAudience!
    "Its address in the Tech portal: /mobile-apps/<slug>."
    slug: String!
    staged_rollout: Boolean!
    supports_tablet: Boolean!
    android: MobileAppPlatform!
    ios: MobileAppPlatform!
  }

  "One setting an application depends on: what it is, where it lives, whether it is there. Never its value."
  type MobileConfigItem {
    key: String!
    label: String!
    description: String!
    "RUNTIME, BUILD_TIME, CI_SECRET, STORE_CREDENTIAL, CODE_SIGNING or ORGANIZATION."
    kind: String!
    "TECH_ENV, GITHUB_SECRET, APP_FILE, WORKFLOW or DISTRIBUTION."
    source: String!
    platform: AppBuildPlatform
    "Null when this server cannot know (a GitHub secret, a file in the repository)."
    configured: Boolean
    "The Environment Variables section that holds it. Empty when it is not there."
    section: String!
  }

  type MobileOrganization {
    organization_id: String!
    name: String!
    description: String!
  }

  "Who a private application may be installed by on one store, and what a person has confirmed about it."
  type MobileDistribution {
    app: AppBuildApp!
    platform: AppBuildPlatform!
    organizations: [MobileOrganization!]!
    "Android Enterprise enrollment, or the Apple Business account's verification."
    enrollment_status: MobileSetupStatus!
    "The Managed Google Play restriction, or Apple's Private distribution method."
    distribution_status: MobileSetupStatus!
    "Managed testing on Google, device management on Apple."
    management_status: MobileSetupStatus!
    state: MobileDistributionState!
    confirmed_at: String
    confirmed_by: String!
    confirmation_note: String!
    "OPERATOR when a person confirmed it, NONE otherwise. Never the store: no store API reports it."
    verification_source: String!
    "Whether the store shows a public page: YES, NO or UNKNOWN."
    public_visibility: String!
    public_detail: String!
    public_checked_at: String
    updated_by: String!
    updated_at: String
  }

  "One organization that may install the private application."
  input MobileOrganizationInput {
    "Android: the Managed Google Play Organization ID, a capital letter then 5 to 19 letters or digits (LC0123abcd). iOS: the Apple Business Organization ID, 4 to 20 letters or digits. Never a package name, bundle ID, Team ID, Key ID or Issuer ID."
    organization_id: String!
    "What the organization is called, up to 200 characters."
    name: String
    "What it is for, up to 200 characters."
    description: String
  }

  "Replaces what was saved: read it first with mobileDistribution and send every field back."
  input MobileDistributionInput {
    "Every organization that may install it, up to 1000. Changing them clears the confirmation."
    organizations: [MobileOrganizationInput!]!
    "Android: the organization's Managed Google Play account. iOS: its Apple Business account."
    enrollment_status: MobileSetupStatus!
    "Android: the app restricted to these organizations in the Play Console. iOS: the Private distribution method in App Store Connect."
    distribution_status: MobileSetupStatus!
    "Android: managed testing. iOS: device management. Optional for a release."
    management_status: MobileSetupStatus!
  }

  type MobileConnectionResult {
    ok: Boolean!
    message: String!
    details: [String!]!
  }

  enum ReleaseCheckStatus {
    PASS
    WARN
    "The server refuses the release while this stands."
    BLOCK
  }

  type ReleaseCheck {
    "build, environment, identity, distribution, artifact, version, credentials, signing, listing, notes, testing or conflict."
    key: String!
    status: ReleaseCheckStatus!
    detail: String!
    "What to do about it, exactly. Empty when there is nothing to do."
    fix: String!
  }

  "Where an application is sold: India only (the default) or everywhere its store allows."
  enum MobileAvailability {
    INDIA
    GLOBAL
  }

  enum AdIdAnswer {
    "Nobody recorded the Advertising ID answer yet."
    UNSET
    USES
    NONE
  }

  enum StoreDeclarationKey {
    CONTENT_RATING
    DATA_SAFETY
    AD_ID
  }

  "What a person recorded from Google Play's App content page. Play has no API for any of it."
  type StoreDeclarations {
    content_rating_at: String
    data_safety_at: String
    ad_id: AdIdAnswer!
  }

  """
  The pre-flight check of one application on one store: every item the store wants before a release, pass / warn / block, each
  with its exact fix. Checks the newest releasable build's binary (16 KB alignment, Advertising ID, icon) when there is one.
  """
  type StoreChecklist {
    app: AppBuildApp!
    platform: AppBuildPlatform!
    build_no: String!
    version: String!
    items: [ReleaseCheck!]!
    "False while any item blocks. The release button stays off until it is true."
    can_submit: Boolean!
    "Android only."
    declarations: StoreDeclarations
  }

  """
  One line of the Status table: an application on one store, with what the store says about it and what the pre-flight check would stop a
  release on. A store or a check that could not be read puts the reason in the error field.
  """
  type StoreStatusRow {
    app: AppBuildApp!
    app_name: String!
    platform: AppBuildPlatform!
    store: ReleaseStore!
    configured: Boolean!
    "The release the row is about: one in flight first, then the live one. Empty when the store lists none."
    version: String!
    build_number: String!
    state: MobileReleaseState
    "The store's own word for the state."
    store_state: String!
    rollout_pct: Int
    "The newest version everyone can update to. Empty when none is known."
    live_version: String!
    last_submit_at: String
    availability: String!
    "The pre-flight items that block a release."
    blockers: [ReleaseCheck!]!
    warning_count: Int!
    error: String!
    fetched_at: String!
  }

  "Exactly what a release would send, where, and everything in its way."
  type ReleasePreflight {
    build_id: ID!
    target: MobileReleaseTarget!
    app: AppBuildApp!
    app_name: String!
    identifier: String!
    store: ReleaseStore!
    build_no: String!
    version: String!
    build_number: String!
    app_env: AppBuildEnv!
    distribution: MobileDistributionMode!
    organizations: [String!]!
    signing_identity: String!
    release_notes: String!
    "A production release needs confirm on the push."
    production: Boolean!
    staged_rollout: Boolean!
    checks: [ReleaseCheck!]!
    can_release: Boolean!
  }

  """
  What a person read and agreed to before a production release, sent back with
  the press. It must match the build exactly; a repeat of the same
  idempotency_key never releases twice.
  """
  input ReleaseConfirmationInput {
    "The application, exactly as the preflight gave it."
    app: AppBuildApp!
    "The package name or bundle ID, exactly as the preflight gave it."
    identifier: String!
    "The version, exactly as the preflight gave it."
    version: String!
    "A new unique value for this release, up to 100 characters. The same one again is the same release, never a second."
    idempotency_key: String!
  }

  "One push this server made, with what it was for and how it ended."
  type MobileReleaseEntry {
    id: ID!
    build_id: ID!
    build_no: String!
    version: String!
    build_number: String!
    target: MobileReleaseTarget!
    state: MobileReleaseState!
    distribution: String!
    organizations: [String!]!
    release_notes: String!
    "What the store filed it under. Empty until it answered."
    provider_id: String!
    rollout_pct: Int
    error: String!
    by: String!
    started_at: String!
    finished_at: String
  }

  "HALT stops offering the staged release to more users, RESUME carries on, SET offers it to another share (rollout_pct), COMPLETE offers it to everyone."
  enum PlayRolloutAction {
    "Stop offering the staged release to more users."
    HALT
    "Carry on with a halted one."
    RESUME
    "Offer it to a different share of users."
    SET
    "Offer it to everyone."
    COMPLETE
  }

  type TestFlightBuild {
    id: ID!
    version: String!
    build_number: String!
    "PROCESSING, FAILED, INVALID or VALID."
    processing_state: String!
    internal_state: String!
    external_state: String!
    expired: Boolean!
    uploaded_at: String
    expires_at: String
  }

  type TestFlightGroup {
    id: ID!
    name: String!
    internal: Boolean!
    public_link_enabled: Boolean!
    "Whether this application may give builds to the group. An external group never may for Duncit CRM."
    allowed: Boolean!
  }

  "TestFlight as App Store Connect shows it now. An application Apple could not be asked about still answers, with why."
  type TestFlightPage {
    app: AppBuildApp!
    configured: Boolean!
    builds: [TestFlightBuild!]!
    groups: [TestFlightGroup!]!
    error: String!
    fetched_at: String!
  }

  type MobileAppAuditEntry {
    id: ID!
    app: AppBuildApp!
    platform: AppBuildPlatform
    action: String!
    summary: String!
    actor: String!
    created_at: String!
  }

  type MobileAppAuditPage {
    rows: [MobileAppAuditEntry!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type MobileOwnershipRecord {
    id: ID!
    label: String!
    "OTHER_IDENTIFIER or NO_IDENTIFIER."
    reason: String!
  }

  "A dry run: which old records can be shown to be the member app's, and which a person has to look at."
  type MobileOwnershipReport {
    provable_builds: Int!
    ambiguous_builds: Int!
    mismatched_builds: Int!
    unowned_issues: Int!
    unowned_signing: Int!
    needs_review: [MobileOwnershipRecord!]!
  }

  "One of the five public studio apps built from app/studio-app, as the apps and websites offer it."
  type StudioApp {
    app: AppBuildApp!
    "The studio it is built as: venue, host, club, brand or gig."
    studio: String!
    "Its name on the stores."
    name: String!
    "The studio screen it opens on: VENUE, HOST, CLUB or ECOMM. Null for Gig Jobs, which opens on none."
    mode: String
    "Its Google Play page. Null until its package is set and a version is live on Google Play production."
    play_store_url: String
    "Its App Store page. Null until a version is live on the App Store."
    app_store_url: String
  }

  extend type Query {
    "The five studio apps in the registry's order, each with its store pages once it is live there. Public: no sign-in needed."
    studioApps: [StudioApp!]!
    """
    Every mobile application. For each platform: its identifier, distribution, whether the store is set up and what the
    last connection test answered, the latest build and release, open rejections and signing. Tech/Super admin only.
    """
    mobileApps: [MobileApp!]!
    "One mobile application, as mobileApps shows it. Tech/Super admin only."
    mobileApp(
      "Which application: any AppBuildApp."
      app: AppBuildApp!
    ): MobileApp!
    """
    Every setting one application depends on: store credentials, signing, CI secrets, build-time values, organizations
    and runtime sections. Names, where each lives and whether it is set. Never a value. Tech/Super admin only.
    """
    mobileAppConfig(
      "Whose settings: any AppBuildApp."
      app: AppBuildApp!
    ): [MobileConfigItem!]!
    """
    Organization access for a private application on one store: the organizations, how far the setup has got, what a
    person confirmed and whether the store shows a public page. NOT_REQUIRED for the public app. Tech/Super admin only.
    """
    mobileDistribution(
      "Whose access: CRM. Every other app is public and has none."
      app: AppBuildApp!
      platform: AppBuildPlatform!
    ): MobileDistribution!
    """
    Exactly what a release would send (application, identifier, version, organizations, release notes, signing) and
    every check on it. BLOCK stops the release, WARN does not; the push runs the same rules again. Tech/Super admin only.
    """
    releasePreflight(
      "The build's id, as appBuildsTable lists it. Not its DUN-BLD number."
      build_id: ID!
      "PLAY_* takes an Android build; TESTFLIGHT and APP_REVIEW take an iOS one."
      target: MobileReleaseTarget!
    ): ReleasePreflight!
    """
    The pre-flight check of one application on one store: store listing, App Review details, age rating, build and icon,
    16 KB alignment and Advertising ID of the Android bundle. Reads only. Tech/Super admin only.
    """
    storeChecklist(app: AppBuildApp!, platform: AppBuildPlatform!): StoreChecklist!
    """
    Every application on Android and iOS in one list: version, what the store says (in review, waiting for review, live), when it was
    last sent, and the pre-flight items that block. Read from Google Play and App Store Connect; refresh reads the live versions again.
    Reads only. Tech/Super admin only.
    """
    storeStatusTable(
      "True reads the live versions from the stores again instead of the five-minute copy."
      refresh: Boolean = false
    ): [StoreStatusRow!]!
    "The production preflight of an application's newest releasable build on one store: what submitLatestBuildToStore would send. Tech/Super admin only."
    latestReleasePreflight(
      "Whose build: any AppBuildApp."
      app: AppBuildApp!
      store: ReleaseStore!
    ): ReleasePreflight!
    "Every push this server made of one application on one platform, newest first: what was sent, for whom, by whom and how it ended. Tech/Super admin only."
    mobileReleaseHistory(
      "Whose pushes: any AppBuildApp."
      app: AppBuildApp!
      platform: AppBuildPlatform!
    ): [MobileReleaseEntry!]!
    "An application's TestFlight builds and tester groups, live from Apple, and which groups it may use. Tech/Super admin only."
    testFlight(
      "Whose TestFlight: any AppBuildApp."
      app: AppBuildApp!
    ): TestFlightPage!
    "One application's audit trail, newest first: builds, releases, rollouts, testing, listings, distribution, connections, signing and settings. Tech/Super admin only."
    mobileAppAuditTable(
      "Whose trail: any AppBuildApp."
      app: AppBuildApp!
      "Searches the summary, the person and the action. Sorts by created_at (newest first), action, actor, platform or summary. Filters on action, platform, actor, summary or created_at."
      query: TableQueryInput
    ): MobileAppAuditPage!
    "A dry run: which old builds can be shown to be the member app's, and which a person has to look at. Reads only. Tech/Super admin only."
    mobileOwnershipReport: MobileOwnershipReport!
  }

  extend type Mutation {
    """
    Choose where an application is sold: India only or Global. The App Store is
    set to it on the next release; Google Play's API cannot change a live app's
    countries, so there it is only checked. Tech/Super admin only.
    """
    setMobileAvailability(
      app: AppBuildApp!
      platform: AppBuildPlatform!
      availability: MobileAvailability!
    ): MobileApp!
    """
    Record that a person made one of Google Play's App content declarations (content rating, data safety, Advertising ID)
    in the Play Console, or take that back. Play has no API for them, so the server only keeps the person's word.
    Human only: never an assistant. Tech/Super admin only.
    """
    recordStoreDeclaration(
      app: AppBuildApp!
      key: StoreDeclarationKey!
      "False takes a recorded declaration back."
      done: Boolean! = true
      "With AD_ID when done: USES or NONE, as the Play Console shows it."
      ad_id: AdIdAnswer
    ): StoreChecklist!
    """
    Save a private application's organizations and setup progress on one store.
    Saving an Organization ID never counts as the store's own setting being
    done. Changing the organizations clears the confirmation. Tech/Super admin only.
    """
    updateMobileDistribution(
      "Whose access: CRM. Refused for every other app, which is public."
      app: AppBuildApp!
      platform: AppBuildPlatform!
      input: MobileDistributionInput!
    ): MobileDistribution!
    """
    Say that the store's console was checked and the application reaches these
    organizations only. Refused while anything is missing and when the store
    shows a public page. Tech/Super admin only.
    """
    confirmMobileDistribution(
      "Whose access: CRM."
      app: AppBuildApp!
      platform: AppBuildPlatform!
      "What was checked, up to 500 characters."
      note: String
    ): MobileDistribution!
    "Read the store's public page for the application and keep the answer: YES is proof that it is public, NO is not proof that it is private. Tech/Super admin only."
    checkMobileVisibility(
      "Which application: any AppBuildApp."
      app: AppBuildApp!
      platform: AppBuildPlatform!
    ): MobileDistribution!
    "Ask the store whether this application's credentials reach this application's record, and keep the answer. Releases nothing. Tech/Super admin only."
    testMobileConnection(
      "Whose credentials: any AppBuildApp."
      app: AppBuildApp!
      platform: AppBuildPlatform!
    ): MobileConnectionResult!
    "Halt, resume, widen or finish a staged Google Play rollout (member app only). Returns the version codes. Tech/Super admin only."
    changePlayRollout(
      "Any app but CRM. Refused for CRM, which has no staged rollout."
      app: AppBuildApp!
      action: PlayRolloutAction!
      "The new share of users for SET, a whole percentage from 1 to 99. Left out for the others."
      rollout_pct: Int
    ): [String!]!
    "Give a processed TestFlight build to a tester group: its testers can install it from then on. An external group is refused for Duncit CRM. Tech/Super admin only."
    addTestFlightBuildToGroup(
      "Whose TestFlight: any AppBuildApp."
      app: AppBuildApp!
      "Apple's build id, from testFlight builds. Not a DUN-BLD build."
      build_id: ID!
      "Apple's group id, from testFlight groups whose allowed is true."
      group_id: ID!
    ): TestFlightPage!
    "Turn a tester group's public invitation link off: nobody can join by it any more. Tech/Super admin only."
    disableTestFlightPublicLink(
      "Whose TestFlight: any AppBuildApp."
      app: AppBuildApp!
      "Apple's group id, from testFlight groups."
      group_id: ID!
    ): TestFlightPage!
    "Write the member app on the old builds that can be shown to be its own. Running it again changes nothing. Tech/Super admin only."
    applyMobileOwnership: MobileOwnershipReport!
  }
`;
