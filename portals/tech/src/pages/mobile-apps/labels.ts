import type { MobileApp, MobileAppPlatform } from './queries';

/** Copy keys for every value the workspace shows — literal, so the localization gate can read them. */

export type ChipColor = 'default' | 'info' | 'success' | 'warning' | 'error';

export const AUDIENCE_KEY: Record<MobileApp['audience'], string> = {
  PUBLIC: 'techMobile.audiencePublic',
  ORGANIZATION: 'techMobile.audienceOrganization',
};

export const DISTRIBUTION_KEY: Record<string, string> = {
  PUBLIC: 'techMobile.distributionPublic',
  MANAGED_GOOGLE_PLAY_PRIVATE: 'techMobile.distributionPlayPrivate',
  APPLE_CUSTOM_APP: 'techMobile.distributionAppleCustom',
};

type DistributionState = MobileAppPlatform['distribution_state'];

export const DISTRIBUTION_STATE_KEY: Record<DistributionState, string> = {
  NOT_REQUIRED: 'techMobile.stateNotRequired',
  NOT_CONFIGURED: 'techMobile.stateNotConfigured',
  NEEDS_CONFIRMATION: 'techMobile.stateNeedsConfirmation',
  CONFIRMED: 'techMobile.stateConfirmed',
  PUBLICLY_VISIBLE: 'techMobile.statePubliclyVisible',
};

export const DISTRIBUTION_STATE_COLOR: Record<DistributionState, ChipColor> = {
  NOT_REQUIRED: 'default',
  NOT_CONFIGURED: 'warning',
  NEEDS_CONFIRMATION: 'warning',
  CONFIRMED: 'success',
  PUBLICLY_VISIBLE: 'error',
};

export const BUILD_STATUS_KEY: Record<string, string> = {
  QUEUED: 'tech.appBuilds.statusQueued',
  RUNNING: 'tech.appBuilds.statusRunning',
  SUCCESS: 'tech.appBuilds.statusSuccess',
  FAILED: 'tech.appBuilds.statusFailed',
};

export const BUILD_STATUS_COLOR: Record<string, ChipColor> = {
  QUEUED: 'default',
  RUNNING: 'info',
  SUCCESS: 'success',
  FAILED: 'error',
};

export const TARGET_KEY: Record<string, string> = {
  PLAY_INTERNAL: 'techMobile.targetPlayInternal',
  PLAY_CLOSED: 'techMobile.targetPlayClosed',
  PLAY_PRODUCTION: 'techMobile.targetPlayProduction',
  TESTFLIGHT: 'techMobile.targetTestFlight',
  APP_REVIEW: 'techMobile.targetAppReview',
};

/** What the same target is called for an application that only its organization may have. */
const PRIVATE_TARGET_KEY: Record<string, string> = {
  PLAY_INTERNAL: 'techMobile.targetOrganizationTesting',
  PLAY_PRODUCTION: 'techMobile.targetPrivateProduction',
  APP_REVIEW: 'techMobile.targetCustomAppReview',
};

export const targetKey = (target: string, isPrivate: boolean): string =>
  (isPrivate && PRIVATE_TARGET_KEY[target]) || TARGET_KEY[target];

export const RELEASE_STATE_KEY: Record<string, string> = {
  DRAFT: 'techMobile.releaseDraft',
  VALIDATING: 'techMobile.releaseValidating',
  UPLOADING: 'techMobile.releaseUploading',
  PROCESSING: 'techMobile.releaseProcessing',
  READY_FOR_TESTING: 'techMobile.releaseReadyForTesting',
  TESTING: 'techMobile.releaseTesting',
  READY_FOR_REVIEW: 'techMobile.releaseReadyForReview',
  SUBMITTED: 'techMobile.releaseSubmitted',
  IN_REVIEW: 'techMobile.releaseInReview',
  APPROVED: 'techMobile.releaseApproved',
  READY_FOR_RELEASE: 'techMobile.releaseReadyForRelease',
  RELEASED: 'techMobile.releaseReleased',
  REJECTED: 'techMobile.releaseRejected',
  FAILED: 'techMobile.releaseFailed',
  HALTED: 'techMobile.releaseHalted',
};

export const RELEASE_STATE_COLOR: Record<string, ChipColor> = {
  UPLOADING: 'info',
  PROCESSING: 'info',
  READY_FOR_TESTING: 'info',
  TESTING: 'info',
  SUBMITTED: 'info',
  IN_REVIEW: 'info',
  APPROVED: 'success',
  READY_FOR_RELEASE: 'warning',
  RELEASED: 'success',
  REJECTED: 'error',
  FAILED: 'error',
  HALTED: 'warning',
};

export const CHECK_KEY: Record<string, string> = {
  build: 'techMobile.checkBuild',
  environment: 'techMobile.checkEnvironment',
  identity: 'techMobile.checkIdentity',
  distribution: 'techMobile.checkDistribution',
  artifact: 'techMobile.checkArtifact',
  version: 'techMobile.checkVersion',
  credentials: 'techMobile.checkCredentials',
  signing: 'techMobile.checkSigning',
  listing: 'techMobile.checkListing',
  notes: 'techMobile.checkNotes',
  testing: 'techMobile.checkTesting',
  conflict: 'techMobile.checkConflict',
  ios_build: 'techMobile.checkIosBuild',
  ios_text: 'techMobile.checkIosText',
  ios_promo: 'techMobile.checkIosPromo',
  ios_marketing_url: 'techMobile.checkIosMarketingUrl',
  ios_icon: 'techMobile.checkIosIcon',
  ios_screens: 'techMobile.checkIosScreens',
  ios_privacy: 'techMobile.checkIosPrivacy',
  ios_age_rating: 'techMobile.checkIosAgeRating',
  ios_review_contact: 'techMobile.checkIosReviewContact',
  ios_review_login: 'techMobile.checkIosReviewLogin',
  ios_custom_app: 'techMobile.checkIosCustomApp',
  android_language: 'techMobile.checkAndroidLanguage',
  android_text: 'techMobile.checkAndroidText',
  android_icon: 'techMobile.checkAndroidIcon',
  android_feature_graphic: 'techMobile.checkAndroidFeatureGraphic',
  android_screens: 'techMobile.checkAndroidScreens',
  android_privacy: 'techMobile.checkAndroidPrivacy',
  android_content_rating: 'techMobile.checkAndroidContentRating',
  android_data_safety: 'techMobile.checkAndroidDataSafety',
  android_ad_id: 'techMobile.checkAndroidAdId',
  android_16kb: 'techMobile.checkAndroid16kb',
  ios_countries: 'techMobile.checkIosCountries',
  android_countries: 'techMobile.checkAndroidCountries',
};

export const CONFIG_KIND_KEY: Record<string, string> = {
  RUNTIME: 'techMobile.kindRuntime',
  BUILD_TIME: 'techMobile.kindBuildTime',
  STORE_CREDENTIAL: 'techMobile.kindStoreCredential',
  ORGANIZATION: 'techMobile.kindOrganization',
  CODE_SIGNING: 'techMobile.kindCodeSigning',
  CI_SECRET: 'techMobile.kindCiSecret',
};

export const CONFIG_SOURCE_KEY: Record<string, string> = {
  TECH_ENV: 'techMobile.sourceTechEnv',
  GITHUB_SECRET: 'techMobile.sourceGithubSecret',
  APP_FILE: 'techMobile.sourceAppFile',
  WORKFLOW: 'techMobile.sourceWorkflow',
  DISTRIBUTION: 'techMobile.sourceDistribution',
};

export const SETUP_STATUS_KEY: Record<string, string> = {
  NOT_STARTED: 'techMobile.setupNotStarted',
  IN_PROGRESS: 'techMobile.setupInProgress',
  CONFIRMED: 'techMobile.setupConfirmed',
};
