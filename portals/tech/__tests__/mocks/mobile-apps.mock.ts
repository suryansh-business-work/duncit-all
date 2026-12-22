import type {
  MobileApp,
  MobileAppPlatform,
  MobileConfigItem,
  MobileDistribution,
  MobileReleaseEntry,
  ReleasePreflight,
  TestFlightPage,
} from '../../src/pages/mobile-apps/queries';
import type { StoreChecklist } from '../../src/pages/mobile-apps/checklist/queries';

const ref = (over: Record<string, unknown> = {}) => ({
  id: 'b1',
  build_no: 'DUN-BLD-1',
  version: '1.2.0',
  build_number: '45',
  status: 'SUCCESS' as const,
  app_env: 'PRODUCTION' as const,
  created_at: '2026-01-02T10:00:00.000Z',
  ...over,
});

export const mobilePlatform = (over: Partial<MobileAppPlatform> = {}): MobileAppPlatform => ({
  platform: 'ANDROID',
  identifier: 'test.example.app',
  distribution: 'PUBLIC',
  distribution_state: 'NOT_REQUIRED',
  store_configured: true,
  shared_account: false,
  latest_build: ref(),
  latest_production_build: ref(),
  latest_release: { build_no: 'DUN-BLD-1', version: '1.1.0', build_number: '40', at: '2026-01-01T10:00:00.000Z' },
  open_issues: 0,
  release_targets: ['PLAY_INTERNAL', 'PLAY_CLOSED', 'PLAY_PRODUCTION'],
  signing: null,
  signing_fingerprint: 'AA:BB',
  signing_fingerprint_build_no: 'DUN-BLD-1',
  connection_ok: true,
  connection_message: 'Connected to test.example.app',
  connection_checked_at: '2026-01-01T10:00:00.000Z',
  connection_checked_by: 'ops@example.test',
  availability: 'INDIA',
  ...over,
});

/** The public application. */
export const memberApp = (over: Partial<MobileApp> = {}): MobileApp => ({
  app: 'DUNCIT',
  name: 'Duncit',
  audience: 'PUBLIC',
  slug: 'duncit',
  staged_rollout: true,
  supports_tablet: true,
  android: mobilePlatform(),
  ios: mobilePlatform({ platform: 'IOS', release_targets: ['TESTFLIGHT', 'APP_REVIEW'] }),
  ...over,
});

/** The organization-only application. */
export const crmApp = (over: Partial<MobileApp> = {}): MobileApp => ({
  app: 'CRM',
  name: 'Duncit CRM',
  audience: 'ORGANIZATION',
  slug: 'duncit-crm',
  staged_rollout: false,
  supports_tablet: false,
  android: mobilePlatform({ identifier: 'test.example.crm', distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE', distribution_state: 'CONFIRMED', shared_account: true }),
  ios: mobilePlatform({ platform: 'IOS', identifier: 'test.example.crm', distribution: 'APPLE_CUSTOM_APP', distribution_state: 'CONFIRMED', shared_account: true }),
  ...over,
});

export const preflight = (over: Partial<ReleasePreflight> = {}): ReleasePreflight => ({
  build_id: 'b1',
  target: 'PLAY_INTERNAL',
  app: 'DUNCIT',
  app_name: 'Duncit',
  identifier: 'test.example.app',
  store: 'GOOGLE_PLAY',
  build_no: 'DUN-BLD-1',
  version: '1.2.0',
  build_number: '45',
  app_env: 'PRODUCTION',
  distribution: 'PUBLIC',
  organizations: [],
  signing_identity: 'AA:BB',
  release_notes: 'Fixes',
  production: false,
  staged_rollout: false,
  checks: [
    { key: 'build', status: 'PASS', detail: '' },
    { key: 'testing', status: 'WARN', detail: 'This build has not been to testers.' },
  ],
  can_release: true,
  ...over,
});

export const distribution = (over: Partial<MobileDistribution> = {}): MobileDistribution => ({
  app: 'CRM',
  platform: 'ANDROID',
  organizations: [{ organization_id: 'LC0123abcd', name: 'Duncit', description: 'Head office' }],
  enrollment_status: 'CONFIRMED',
  distribution_status: 'CONFIRMED',
  management_status: 'NOT_STARTED',
  state: 'CONFIRMED',
  confirmed_at: '2026-01-02T10:00:00.000Z',
  confirmed_by: 'ops@example.test',
  confirmation_note: '',
  verification_source: 'OPERATOR',
  public_visibility: 'NO',
  public_detail: 'No public page.',
  public_checked_at: '2026-01-02T10:00:00.000Z',
  updated_by: 'ops@example.test',
  updated_at: '2026-01-02T10:00:00.000Z',
  ...over,
});

export const configItem = (over: Partial<MobileConfigItem> = {}): MobileConfigItem => ({
  key: 'GOOGLE_PLAY_PACKAGE_NAME',
  label: 'Package Name',
  description: 'App id on Google Play.',
  kind: 'STORE_CREDENTIAL',
  source: 'TECH_ENV',
  platform: 'ANDROID',
  configured: true,
  section: 'GOOGLE_PLAY',
  ...over,
});

export const historyEntry = (over: Partial<MobileReleaseEntry> = {}): MobileReleaseEntry => ({
  id: 'h1',
  build_id: 'b1',
  build_no: 'DUN-BLD-1',
  version: '1.2.0',
  build_number: '45',
  target: 'PLAY_PRODUCTION',
  state: 'SUBMITTED',
  distribution: 'PUBLIC',
  organizations: [],
  release_notes: 'Fixes',
  provider_id: '45',
  rollout_pct: 20,
  error: '',
  by: 'ops@example.test',
  started_at: '2026-01-02T10:00:00.000Z',
  finished_at: '2026-01-02T10:05:00.000Z',
  ...over,
});

export const testFlightPage = (over: Partial<TestFlightPage> = {}): TestFlightPage => ({
  app: 'DUNCIT',
  configured: true,
  error: '',
  fetched_at: '2026-01-02T10:00:00.000Z',
  builds: [
    { id: 'tb0', version: '', build_number: '', processing_state: 'PROCESSING', internal_state: '', external_state: '', expired: false, uploaded_at: null, expires_at: null },
    { id: 'tb1', version: '1.2.0', build_number: '45', processing_state: 'VALID', internal_state: 'IN_BETA_TESTING', external_state: 'READY', expired: false, uploaded_at: '2026-01-02T10:00:00.000Z', expires_at: '2026-04-02T10:00:00.000Z' },
    { id: 'tb2', version: '1.1.0', build_number: '40', processing_state: 'VALID', internal_state: 'EXPIRED', external_state: 'EXPIRED', expired: true, uploaded_at: '2025-01-02T10:00:00.000Z', expires_at: '2025-04-02T10:00:00.000Z' },
  ],
  groups: [
    { id: 'g1', name: 'Staff', internal: true, public_link_enabled: false, allowed: true },
    { id: 'g2', name: 'Friends', internal: false, public_link_enabled: true, allowed: false },
  ],
  ...over,
});

/** The venue owners' public application: iPhone only, released like the member app. */
export const venueApp = (over: Partial<MobileApp> = {}): MobileApp => ({
  app: 'VENUE',
  name: 'Venue Studio by Duncit',
  audience: 'PUBLIC',
  slug: 'venue-studio',
  staged_rollout: true,
  supports_tablet: false,
  android: mobilePlatform({ identifier: 'test.example.venue' }),
  ios: mobilePlatform({ platform: 'IOS', identifier: 'test.example.venue', release_targets: ['TESTFLIGHT', 'APP_REVIEW'] }),
  ...over,
});

/**
 * Another studio app (Host Studio, Club Admin Studio, Brand Studio, Gig Jobs): public and built like
 * Venue Studio, under its own name and address.
 */
export const studioApp = (app: string, slug: string, name: string, over: Partial<MobileApp> = {}): MobileApp =>
  venueApp({ app: app as MobileApp['app'], slug, name, ...over });

export const storeChecklist = (over: Partial<StoreChecklist> = {}): StoreChecklist => ({
  app: 'CRM',
  platform: 'ANDROID',
  build_no: 'DUN-BLD-9',
  version: '2.1.0',
  can_submit: false,
  items: [
    { key: 'android_text', status: 'PASS', detail: '', fix: '' },
    { key: 'android_content_rating', status: 'BLOCK', detail: 'The content rating has not been confirmed.', fix: 'Finish App content in Google Play Console.' },
    { key: 'android_data_safety', status: 'PASS', detail: 'Marked done on 2026-12-20.', fix: '' },
    { key: 'android_ad_id', status: 'WARN', detail: 'The Advertising ID answer was not recorded here.', fix: 'Record Yes or No.' },
    { key: 'android_16kb', status: 'BLOCK', detail: 'Not aligned to 16 KB: base/lib/arm64-v8a/libjsiudp.so.', fix: 'Link with max-page-size=16384.' },
  ],
  declarations: { content_rating_at: null, data_safety_at: '2026-12-20T10:00:00.000Z', ad_id: 'UNSET' },
  ...over,
});
