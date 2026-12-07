import { getRuntimeEnvValue } from '@config/runtimeEnv';
import registry from '@modules/platform/envEntry/env-registry.json';
import {
  CATEGORY_DESCRIPTIONS,
  CATEGORY_FIELDS,
  CATEGORY_LABELS,
  type EnvFieldDef,
} from '@modules/platform/envEntry/envEntry.fields';
import type { EnvCategory } from '@modules/platform/envEntry/envEntry.model';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MOBILE_APPS } from '@modules/platform/appBuild/appRegistry';
import { mobileAppState } from './mobileApp.state';

/**
 * Every setting one app depends on, as references: what it is called, where it
 * lives and whether it is there. Never a value. The values stay where they have
 * always been — the environment store, GitHub, the app's own app.json — so an
 * app's Settings page is a view of one registry, not a second copy of it.
 */

/** What kind of setting it is, which decides who may change it and when it takes effect. */
export type MobileConfigKind =
  | 'RUNTIME'
  | 'BUILD_TIME'
  | 'CI_SECRET'
  | 'STORE_CREDENTIAL'
  | 'CODE_SIGNING'
  | 'ORGANIZATION';

/** Where the value is kept. */
export type MobileConfigSource = 'TECH_ENV' | 'GITHUB_SECRET' | 'APP_FILE' | 'WORKFLOW' | 'DISTRIBUTION';

export interface MobileConfigItem {
  key: string;
  label: string;
  description: string;
  kind: MobileConfigKind;
  source: MobileConfigSource;
  platform: AppBuildPlatform | null;
  /** Null when this server cannot know (a GitHub secret, a file in the repository). */
  configured: boolean | null;
  /** The Environment Variables section that holds it. Empty when it is not there. */
  section: string;
}

const secrets = registry.githubSecrets as unknown as Record<string, { label: string; description: string }>;

/** The environment sections each app reads while it runs, beyond its store credentials. */
const RUNTIME_SECTIONS: Record<AppBuildApp, readonly EnvCategory[]> = {
  DUNCIT: ['GOOGLE_OAUTH', 'APPLE_SIGNIN', 'TRUECALLER', 'MSG91', 'GOOGLE_MAPS', 'RAZORPAY'],
  CRM: ['TWILIO', 'EMAIL'],
  // Venue Studio ships the member app's sign-in and venue screens, minus Truecaller.
  VENUE: ['GOOGLE_OAUTH', 'APPLE_SIGNIN', 'MSG91', 'GOOGLE_MAPS', 'RAZORPAY'],
};

/** The environment sections that hold the stores' own credentials. */
const STORE_SECTIONS = ['GOOGLE_PLAY', 'APP_STORE_CONNECT'] as const;

/** Each app's own store credential fields, by environment section. */
const STORE_FIELDS: Record<AppBuildApp, Record<(typeof STORE_SECTIONS)[number], readonly string[]>> = {
  DUNCIT: {
    GOOGLE_PLAY: ['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_PACKAGE_NAME'],
    APP_STORE_CONNECT: [
      'APP_STORE_CONNECT_ISSUER_ID',
      'APP_STORE_CONNECT_KEY_ID',
      'APP_STORE_CONNECT_PRIVATE_KEY',
      'APP_STORE_CONNECT_BUNDLE_ID',
    ],
  },
  CRM: {
    GOOGLE_PLAY: [
      'GOOGLE_PLAY_CRM_SERVICE_ACCOUNT_JSON',
      'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON',
      'GOOGLE_PLAY_CRM_PACKAGE_NAME',
    ],
    APP_STORE_CONNECT: [
      'APP_STORE_CONNECT_ISSUER_ID',
      'APP_STORE_CONNECT_KEY_ID',
      'APP_STORE_CONNECT_PRIVATE_KEY',
      'APP_STORE_CONNECT_CRM_BUNDLE_ID',
    ],
  },
  VENUE: {
    GOOGLE_PLAY: [
      'GOOGLE_PLAY_VENUE_SERVICE_ACCOUNT_JSON',
      'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON',
      'GOOGLE_PLAY_VENUE_PACKAGE_NAME',
    ],
    APP_STORE_CONNECT: [
      'APP_STORE_CONNECT_ISSUER_ID',
      'APP_STORE_CONNECT_KEY_ID',
      'APP_STORE_CONNECT_PRIVATE_KEY',
      'APP_STORE_CONNECT_VENUE_BUNDLE_ID',
    ],
  },
};

/** The GitHub secrets an Android build is signed with on the runner. Every app uses the same upload key. */
const ANDROID_SIGNING_SECRETS = [
  'ANDROID_UPLOAD_KEYSTORE_BASE64',
  'ANDROID_UPLOAD_STORE_PASSWORD',
  'ANDROID_UPLOAD_KEY_ALIAS',
  'ANDROID_UPLOAD_KEY_PASSWORD',
];

const CI_SECRETS = ['DUNCIT_RELEASE_TOKEN', 'DUNCIT_RELEASE_TOKEN_STAGING'];

const isSet = async (key: string): Promise<boolean> => (await getRuntimeEnvValue(key)).trim() !== '';

/**
 * A section's fields that the server reads by an env key. Not every field has
 * one: a sender name, or a package used only by Test connection, is read from
 * its entry and says nothing about whether the section is configured.
 */
const keyedFields = (section: EnvCategory): Array<EnvFieldDef & { envKey: string }> =>
  CATEGORY_FIELDS[section].flatMap((field) => (field.envKey ? [{ ...field, envKey: field.envKey }] : []));

async function storeItems(app: AppBuildApp): Promise<MobileConfigItem[]> {
  const items = STORE_SECTIONS.flatMap((section) =>
    keyedFields(section)
      .filter((field) => STORE_FIELDS[app][section].includes(field.envKey))
      .map((field) => ({ section, field }))
  );
  return Promise.all(
    items.map(async ({ section, field }) => ({
      key: field.envKey,
      label: field.label,
      description: field.description,
      kind: 'STORE_CREDENTIAL' as const,
      source: 'TECH_ENV' as const,
      platform: section === 'GOOGLE_PLAY' ? ('ANDROID' as const) : ('IOS' as const),
      configured: await isSet(field.envKey),
      section,
    }))
  );
}

async function runtimeItems(app: AppBuildApp): Promise<MobileConfigItem[]> {
  return Promise.all(
    RUNTIME_SECTIONS[app].map(async (section) => ({
      key: section,
      label: CATEGORY_LABELS[section],
      description: CATEGORY_DESCRIPTIONS[section],
      kind: 'RUNTIME' as const,
      source: 'TECH_ENV' as const,
      platform: null,
      configured: (await Promise.all(keyedFields(section).map((field) => isSet(field.envKey)))).some(Boolean),
      section,
    }))
  );
}

const secretItems = (keys: readonly string[], kind: 'CI_SECRET' | 'CODE_SIGNING'): MobileConfigItem[] =>
  keys.map((key) => ({
    key,
    label: secrets[key].label,
    description: secrets[key].description,
    kind,
    source: 'GITHUB_SECRET' as const,
    platform: kind === 'CODE_SIGNING' ? ('ANDROID' as const) : null,
    configured: null,
    section: '',
  }));

/** Compiled into the binary by the workflow: changing it needs a new build. */
const buildItems = (): MobileConfigItem[] => [
  {
    key: 'EXPO_PUBLIC_API_URL',
    label: 'Backend URL',
    description: 'The server the app talks to. Chosen when the build is created (staging or production), and independent of how the store distributes it.',
    kind: 'BUILD_TIME',
    source: 'WORKFLOW',
    platform: null,
    configured: null,
    section: '',
  },
  {
    key: 'app.json',
    label: 'Application identity',
    description: 'Package name, bundle ID, version and permissions, from the application’s own app.json.',
    kind: 'BUILD_TIME',
    source: 'APP_FILE',
    platform: null,
    configured: null,
    section: '',
  },
];

async function organizationItems(app: AppBuildApp): Promise<MobileConfigItem[]> {
  if (MOBILE_APPS[app].audience === 'PUBLIC') return [];
  const platforms: AppBuildPlatform[] = ['ANDROID', 'IOS'];
  return Promise.all(
    platforms.map(async (platform) => ({
      key: `ORGANIZATION_${platform}`,
      label: platform === 'ANDROID' ? 'Google Organization ID' : 'Apple Organization ID',
      description: 'Who may install the private application. Kept under Distribution.',
      kind: 'ORGANIZATION' as const,
      source: 'DISTRIBUTION' as const,
      platform,
      configured: (await mobileAppState(app, platform)).organizations.length > 0,
      section: '',
    }))
  );
}

export async function mobileAppConfig(app: AppBuildApp): Promise<MobileConfigItem[]> {
  const [runtime, store, organizations] = await Promise.all([runtimeItems(app), storeItems(app), organizationItems(app)]);
  return [
    ...runtime,
    ...buildItems(),
    ...store,
    ...organizations,
    ...secretItems(ANDROID_SIGNING_SECRETS, 'CODE_SIGNING'),
    ...secretItems(CI_SECRETS, 'CI_SECRET'),
  ];
}
