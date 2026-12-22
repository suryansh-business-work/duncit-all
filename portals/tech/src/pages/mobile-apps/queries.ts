import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MobileApp,
  MobileAppAuditEntry,
  MobileConfigItem,
  MobileConnectionResult,
  MobileDistribution,
  MobileOwnershipReport,
  MobileReleaseEntry,
  ReleasePreflight,
  TestFlightPage,
} from '@duncit/gql-types';

export type {
  MobileApp,
  MobileAppAuditEntry,
  MobileAppPlatform,
  MobileConfigItem,
  MobileDistribution,
  MobileOwnershipReport,
  MobileReleaseEntry,
  ReleaseCheck,
  ReleasePreflight,
  TestFlightBuild,
  TestFlightGroup,
  TestFlightPage,
} from '@duncit/gql-types';

const PLATFORM_FIELDS = gql`
  fragment MobileAppPlatformFields on MobileAppPlatform {
    platform
    identifier
    distribution
    distribution_state
    store_configured
    shared_account
    latest_build { id build_no version build_number status app_env created_at }
    latest_production_build { id build_no version build_number status app_env created_at }
    latest_release { build_no version build_number at }
    open_issues
    release_targets
    signing { id bundle_id team_id certificate_serial profile_name expires_at created_by created_at }
    signing_fingerprint
    signing_fingerprint_build_no
    connection_ok
    connection_message
    connection_checked_at
    connection_checked_by
    availability
  }
`;

export const MOBILE_APPS: TypedDocumentNode<{ mobileApps: MobileApp[] }> = gql`
  query MobileApps {
    mobileApps {
      app
      name
      audience
      slug
      staged_rollout
      supports_tablet
      android { ...MobileAppPlatformFields }
      ios { ...MobileAppPlatformFields }
    }
  }
  ${PLATFORM_FIELDS}
`;

export const MOBILE_APP_CONFIG: TypedDocumentNode<{ mobileAppConfig: MobileConfigItem[] }> = gql`
  query MobileAppConfig($app: AppBuildApp!) {
    mobileAppConfig(app: $app) { key label description kind source platform configured section }
  }
`;

const DISTRIBUTION_FIELDS = gql`
  fragment MobileDistributionFields on MobileDistribution {
    app
    platform
    organizations { organization_id name description }
    enrollment_status
    distribution_status
    management_status
    state
    confirmed_at
    confirmed_by
    confirmation_note
    verification_source
    public_visibility
    public_detail
    public_checked_at
    updated_by
    updated_at
  }
`;

export const MOBILE_DISTRIBUTION: TypedDocumentNode<{ mobileDistribution: MobileDistribution }> = gql`
  query MobileDistribution($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    mobileDistribution(app: $app, platform: $platform) { ...MobileDistributionFields }
  }
  ${DISTRIBUTION_FIELDS}
`;

/** Where one application is sold on one store. Answers the whole application so every view reads the new value. */
export const SET_MOBILE_AVAILABILITY = gql`
  mutation SetMobileAvailability($app: AppBuildApp!, $platform: AppBuildPlatform!, $availability: MobileAvailability!) {
    setMobileAvailability(app: $app, platform: $platform, availability: $availability) {
      app
      android { ...MobileAppPlatformFields }
      ios { ...MobileAppPlatformFields }
    }
  }
  ${PLATFORM_FIELDS}
`;

export const UPDATE_MOBILE_DISTRIBUTION = gql`
  mutation UpdateMobileDistribution($app: AppBuildApp!, $platform: AppBuildPlatform!, $input: MobileDistributionInput!) {
    updateMobileDistribution(app: $app, platform: $platform, input: $input) { ...MobileDistributionFields }
  }
  ${DISTRIBUTION_FIELDS}
`;

export const CONFIRM_MOBILE_DISTRIBUTION = gql`
  mutation ConfirmMobileDistribution($app: AppBuildApp!, $platform: AppBuildPlatform!, $note: String) {
    confirmMobileDistribution(app: $app, platform: $platform, note: $note) { ...MobileDistributionFields }
  }
  ${DISTRIBUTION_FIELDS}
`;

export const CHECK_MOBILE_VISIBILITY = gql`
  mutation CheckMobileVisibility($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    checkMobileVisibility(app: $app, platform: $platform) { ...MobileDistributionFields }
  }
  ${DISTRIBUTION_FIELDS}
`;

export const TEST_MOBILE_CONNECTION: TypedDocumentNode<{ testMobileConnection: MobileConnectionResult }> = gql`
  mutation TestMobileConnection($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    testMobileConnection(app: $app, platform: $platform) { ok message details }
  }
`;

const PREFLIGHT_FIELDS = gql`
  fragment ReleasePreflightFields on ReleasePreflight {
    build_id
    target
    app
    app_name
    identifier
    store
    build_no
    version
    build_number
    app_env
    distribution
    organizations
    signing_identity
    release_notes
    production
    staged_rollout
    checks { key status detail fix }
    can_release
  }
`;

export const RELEASE_PREFLIGHT: TypedDocumentNode<{ releasePreflight: ReleasePreflight }> = gql`
  query ReleasePreflight($build_id: ID!, $target: MobileReleaseTarget!) {
    releasePreflight(build_id: $build_id, target: $target) { ...ReleasePreflightFields }
  }
  ${PREFLIGHT_FIELDS}
`;

export const LATEST_RELEASE_PREFLIGHT: TypedDocumentNode<{ latestReleasePreflight: ReleasePreflight }> = gql`
  query LatestReleasePreflight($app: AppBuildApp!, $store: ReleaseStore!) {
    latestReleasePreflight(app: $app, store: $store) { ...ReleasePreflightFields }
  }
  ${PREFLIGHT_FIELDS}
`;

export const MOBILE_RELEASE_HISTORY: TypedDocumentNode<{ mobileReleaseHistory: MobileReleaseEntry[] }> = gql`
  query MobileReleaseHistory($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    mobileReleaseHistory(app: $app, platform: $platform) {
      id
      build_id
      build_no
      version
      build_number
      target
      state
      distribution
      organizations
      release_notes
      provider_id
      rollout_pct
      error
      by
      started_at
      finished_at
    }
  }
`;

export const CHANGE_PLAY_ROLLOUT = gql`
  mutation ChangePlayRollout($app: AppBuildApp!, $action: PlayRolloutAction!, $rollout_pct: Int) {
    changePlayRollout(app: $app, action: $action, rollout_pct: $rollout_pct)
  }
`;

const TESTFLIGHT_FIELDS = gql`
  fragment TestFlightFields on TestFlightPage {
    app
    configured
    error
    fetched_at
    builds { id version build_number processing_state internal_state external_state expired uploaded_at expires_at }
    groups { id name internal public_link_enabled allowed }
  }
`;

export const TEST_FLIGHT: TypedDocumentNode<{ testFlight: TestFlightPage }> = gql`
  query TestFlight($app: AppBuildApp!) {
    testFlight(app: $app) { ...TestFlightFields }
  }
  ${TESTFLIGHT_FIELDS}
`;

export const ADD_TESTFLIGHT_BUILD = gql`
  mutation AddTestFlightBuildToGroup($app: AppBuildApp!, $build_id: ID!, $group_id: ID!) {
    addTestFlightBuildToGroup(app: $app, build_id: $build_id, group_id: $group_id) { ...TestFlightFields }
  }
  ${TESTFLIGHT_FIELDS}
`;

export const DISABLE_TESTFLIGHT_LINK = gql`
  mutation DisableTestFlightPublicLink($app: AppBuildApp!, $group_id: ID!) {
    disableTestFlightPublicLink(app: $app, group_id: $group_id) { ...TestFlightFields }
  }
  ${TESTFLIGHT_FIELDS}
`;

export const MOBILE_APP_AUDIT: TypedDocumentNode<{
  mobileAppAuditTable: { total: number; rows: MobileAppAuditEntry[] };
}> = gql`
  query MobileAppAudit($app: AppBuildApp!, $query: TableQueryInput) {
    mobileAppAuditTable(app: $app, query: $query) {
      total
      rows { id app platform action summary actor created_at }
    }
  }
`;

const OWNERSHIP_FIELDS = gql`
  fragment MobileOwnershipFields on MobileOwnershipReport {
    provable_builds
    ambiguous_builds
    mismatched_builds
    unowned_issues
    unowned_signing
    needs_review { id label reason }
  }
`;

export const MOBILE_OWNERSHIP: TypedDocumentNode<{ mobileOwnershipReport: MobileOwnershipReport }> = gql`
  query MobileOwnership {
    mobileOwnershipReport { ...MobileOwnershipFields }
  }
  ${OWNERSHIP_FIELDS}
`;

export const APPLY_MOBILE_OWNERSHIP = gql`
  mutation ApplyMobileOwnership {
    applyMobileOwnership { ...MobileOwnershipFields }
  }
  ${OWNERSHIP_FIELDS}
`;
