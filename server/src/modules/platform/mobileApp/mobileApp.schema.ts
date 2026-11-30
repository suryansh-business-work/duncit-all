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

  "Where a stored artifact can be sent. Open testing is deliberately not one of them."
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

  "How far a person has got with one setting that lives in a store's console."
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

  input MobileOrganizationInput {
    organization_id: String!
    name: String
    description: String
  }

  input MobileDistributionInput {
    organizations: [MobileOrganizationInput!]!
    enrollment_status: MobileSetupStatus!
    distribution_status: MobileSetupStatus!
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
    app: AppBuildApp!
    identifier: String!
    version: String!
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

  extend type Query {
    "Both mobile applications, with each platform's latest build, release and configuration. Tech/Super admin only."
    mobileApps: [MobileApp!]!
    mobileApp(app: AppBuildApp!): MobileApp!
    "Every setting one application depends on, as references. Tech/Super admin only."
    mobileAppConfig(app: AppBuildApp!): [MobileConfigItem!]!
    "Organization access for a private application on one store. Tech/Super admin only."
    mobileDistribution(app: AppBuildApp!, platform: AppBuildPlatform!): MobileDistribution!
    "What a release would send and everything in its way. The same rules run again inside the push. Tech/Super admin only."
    releasePreflight(build_id: ID!, target: MobileReleaseTarget!): ReleasePreflight!
    "The same, for the application's newest releasable build on this store. Tech/Super admin only."
    latestReleasePreflight(app: AppBuildApp!, store: ReleaseStore!): ReleasePreflight!
    "Every push of one application on one platform, newest first. Tech/Super admin only."
    mobileReleaseHistory(app: AppBuildApp!, platform: AppBuildPlatform!): [MobileReleaseEntry!]!
    "TestFlight builds and tester groups, live from Apple. Tech/Super admin only."
    testFlight(app: AppBuildApp!): TestFlightPage!
    "One application's audit trail. Tech/Super admin only."
    mobileAppAuditTable(app: AppBuildApp!, query: TableQueryInput): MobileAppAuditPage!
    "Which old records can be shown to be the member app's. Reads only. Tech/Super admin only."
    mobileOwnershipReport: MobileOwnershipReport!
  }

  extend type Mutation {
    """
    Save a private application's organizations and setup progress on one store.
    Saving an Organization ID never counts as the store's own setting being
    done. Changing the organizations clears the confirmation. Tech/Super admin only.
    """
    updateMobileDistribution(app: AppBuildApp!, platform: AppBuildPlatform!, input: MobileDistributionInput!): MobileDistribution!
    """
    Say that the store's console was checked and the application reaches these
    organizations only. Refused while anything is missing and when the store
    shows a public page. Tech/Super admin only.
    """
    confirmMobileDistribution(app: AppBuildApp!, platform: AppBuildPlatform!, note: String): MobileDistribution!
    "Read the store's public page for the application and keep the answer. Tech/Super admin only."
    checkMobileVisibility(app: AppBuildApp!, platform: AppBuildPlatform!): MobileDistribution!
    "Ask the store whether this application's credentials reach this application's record. Tech/Super admin only."
    testMobileConnection(app: AppBuildApp!, platform: AppBuildPlatform!): MobileConnectionResult!
    "Halt, resume, widen or finish a staged Google Play rollout (member app only). Returns the version codes. Tech/Super admin only."
    changePlayRollout(app: AppBuildApp!, action: PlayRolloutAction!, rollout_pct: Int): [String!]!
    "Give a processed TestFlight build to a tester group. Tech/Super admin only."
    addTestFlightBuildToGroup(app: AppBuildApp!, build_id: ID!, group_id: ID!): TestFlightPage!
    "Turn a tester group's public invitation link off. Tech/Super admin only."
    disableTestFlightPublicLink(app: AppBuildApp!, group_id: ID!): TestFlightPage!
    "Write the member app on the old builds that can be shown to be its own. Running it again changes nothing. Tech/Super admin only."
    applyMobileOwnership: MobileOwnershipReport!
  }
`;
