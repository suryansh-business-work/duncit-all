import { PORTAL_REGISTRY, type PortalRegistryEntry } from '@modules/platform/portalMode/portalMode.registry';
import { SimulatorSettingsModel } from '../settings/simulatorSettings.model';
import { SETTINGS_KEY, clearSimulatorSettings } from '../settings/simulatorSettings.store';
import { SimulatorApplicationModel } from './simulatorApplication.model';
import { SimulatorDeviceModel, type DeviceCategory, type DeviceFrame } from './simulatorDevice.model';

/**
 * The applications and devices a new stack starts with. Addresses come from the
 * portal registry — the same list the Maintenance page uses — so nothing here
 * is invented, and a portal added there appears here on the next boot.
 *
 * Insert only: an application or device somebody has since changed, disabled or
 * renamed is never touched again.
 */

type SeedEnvironment = 'STAGING' | 'PRODUCTION';

const API_HOST: Readonly<Record<SeedEnvironment, string>> = { STAGING: 'staging.server.duncit.com', PRODUCTION: 'server.duncit.com' };
const SEED_ENVIRONMENTS: readonly SeedEnvironment[] = ['STAGING', 'PRODUCTION'];

/**
 * The member app is simulated as the native app's web build, not as mWeb, so
 * recordings and walkthroughs show the app people install. It keeps the key
 * `mweb`, so the scenarios, sessions and vault accounts already filed under it
 * carry on. The native app keeps its session under its own name (auth-token.ts).
 */
const MEMBER_APP = { key: 'mweb', name: 'Duncit App (native.duncit.com)', host: 'native.duncit.com', storage_key: 'duncit.auth.token' } as const;

const isMemberApp = (entry: PortalRegistryEntry): boolean => entry.key === MEMBER_APP.key;

const hostOf = (entry: PortalRegistryEntry, environment: SeedEnvironment): string => {
  const host = isMemberApp(entry) ? MEMBER_APP.host : new URL(entry.url).hostname;
  return environment === 'STAGING' ? `staging.${host}` : host;
};

/** The partner app keeps its session under `token`; every console under its own name. */
const storageKeyOf = (entry: PortalRegistryEntry): string => {
  if (entry.kind === 'WEBSITE') return '';
  if (isMemberApp(entry)) return MEMBER_APP.storage_key;
  return entry.key === 'partners' ? 'token' : `${entry.key.replaceAll('-', '_')}_token`;
};

const loginPathOf = (entry: PortalRegistryEntry): string => {
  if (entry.kind === 'WEBSITE') return '';
  return isMemberApp(entry) ? '/login/with-password' : '/login';
};

const authTypesOf = (entry: PortalRegistryEntry): string[] => {
  if (entry.kind === 'WEBSITE') return ['GUEST'];
  return isMemberApp(entry) ? ['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED'] : ['EMAIL_PASSWORD', 'HUMAN_ASSISTED'];
};

export function applicationSeeds() {
  return PORTAL_REGISTRY.flatMap((entry) =>
    SEED_ENVIRONMENTS.map((environment) => {
      const host = hostOf(entry, environment);
      return {
        key: entry.key,
        name: isMemberApp(entry) ? MEMBER_APP.name : entry.name,
        kind: entry.kind,
        environment,
        base_url: `https://${host}`,
        login_path: loginPathOf(entry),
        storage_key: storageKeyOf(entry),
        graphql_url: `https://${API_HOST[environment]}/graphql`,
        auth_types: authTypesOf(entry),
        navigation_hosts: [host],
        resource_hosts: [API_HOST[environment]],
        // Production is available too: its sessions open read-only, behind confirm_production and its own permission.
        enabled: true,
      };
    })
  );
}

/** What the portal registry decides about a seeded application: kept in step until a person edits that application. */
const SYNCED_FIELDS = ['name', 'kind', 'base_url', 'login_path', 'storage_key', 'graphql_url', 'auth_types', 'navigation_hosts', 'resource_hosts'] as const;

const syncedOf = (seed: ReturnType<typeof applicationSeeds>[number]) => Object.fromEntries(SYNCED_FIELDS.map((field) => [field, seed[field]]));

/**
 * Production was switched off everywhere until 2026-12. It is opened once, on the
 * first boot that knows this, together with the seeded production applications
 * nobody has edited. Whatever a person switches off afterwards stays off.
 */
export async function openProductionOnce(): Promise<boolean> {
  const settings = await SimulatorSettingsModel.findOne({ key: SETTINGS_KEY }).select('production_opened_at').lean();
  if (settings?.production_opened_at) return false;
  const opened = { 'production.enabled': true, production_opened_at: new Date() };
  await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: opened }, { upsert: true });
  await SimulatorApplicationModel.updateMany({ environment: 'PRODUCTION', updated_by_id: '' }, { $set: { enabled: true } });
  clearSimulatorSettings();
  return true;
}

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 15; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const ANDROID_TABLET_UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

type Row = readonly [key: string, name: string, width: number, height: number, scale: number, frame: DeviceFrame, top?: number, bottom?: number];

interface Family {
  vendor: string;
  category: DeviceCategory;
  user_agent: string;
  handheld: boolean;
  rows: readonly Row[];
}

const FAMILIES: readonly Family[] = [
  {
    vendor: 'Apple',
    category: 'PHONE',
    user_agent: IPHONE_UA,
    handheld: true,
    rows: [
      ['iphone-se', 'iPhone SE', 375, 667, 2, 'PHONE_CLASSIC', 20],
      ['iphone-13', 'iPhone 13', 390, 844, 3, 'PHONE_NOTCH', 47, 34],
      ['iphone-14', 'iPhone 14', 390, 844, 3, 'PHONE_NOTCH', 47, 34],
      ['iphone-15', 'iPhone 15', 393, 852, 3, 'PHONE_ISLAND', 59, 34],
      ['iphone-15-pro-max', 'iPhone 15 Pro Max', 430, 932, 3, 'PHONE_ISLAND', 59, 34],
      ['iphone-16', 'iPhone 16', 393, 852, 3, 'PHONE_ISLAND', 59, 34],
      ['iphone-16-pro', 'iPhone 16 Pro', 402, 874, 3, 'PHONE_ISLAND', 62, 34],
      ['iphone-16-pro-max', 'iPhone 16 Pro Max', 440, 956, 3, 'PHONE_ISLAND', 62, 34],
    ],
  },
  {
    vendor: 'Android',
    category: 'PHONE',
    user_agent: ANDROID_UA,
    handheld: true,
    rows: [
      ['pixel-8', 'Google Pixel 8', 412, 915, 2.625, 'PHONE_PUNCH', 24, 24],
      ['pixel-9-pro', 'Google Pixel 9 Pro', 410, 914, 3.125, 'PHONE_PUNCH', 24, 24],
      ['galaxy-s24', 'Samsung Galaxy S24', 360, 780, 3, 'PHONE_PUNCH', 24, 24],
      ['galaxy-s24-ultra', 'Samsung Galaxy S24 Ultra', 384, 824, 3.75, 'PHONE_PUNCH', 24, 24],
      ['galaxy-a55', 'Samsung Galaxy A55', 384, 832, 2.8125, 'PHONE_PUNCH', 24, 24],
      ['oneplus-12', 'OnePlus 12', 412, 915, 3.5, 'PHONE_PUNCH', 24, 24],
      ['android-generic', 'Generic Android', 360, 800, 3, 'PHONE_PUNCH', 24, 24],
      ['android-budget', 'Budget Android', 360, 640, 2, 'PHONE_CLASSIC', 24],
    ],
  },
  {
    vendor: 'Samsung',
    category: 'FOLDABLE',
    user_agent: ANDROID_UA,
    handheld: true,
    rows: [
      ['galaxy-z-fold-outer', 'Galaxy Z Fold (outer display)', 344, 882, 2.625, 'PHONE_PUNCH', 24, 24],
      ['galaxy-z-fold-inner', 'Galaxy Z Fold (inner display)', 690, 829, 2.625, 'FOLDABLE', 24, 24],
      ['galaxy-z-flip', 'Galaxy Z Flip', 360, 880, 3, 'PHONE_PUNCH', 24, 24],
      ['foldable-outer', 'Generic foldable (outer display)', 360, 800, 3, 'PHONE_PUNCH', 24, 24],
      ['foldable-inner', 'Generic foldable (inner display)', 768, 884, 2, 'FOLDABLE', 24, 24],
    ],
  },
  {
    vendor: 'Apple',
    category: 'TABLET',
    user_agent: IPAD_UA,
    handheld: true,
    rows: [
      ['ipad', 'iPad', 820, 1180, 2, 'TABLET', 24, 20],
      ['ipad-mini', 'iPad Mini', 744, 1133, 2, 'TABLET', 24, 20],
      ['ipad-air', 'iPad Air', 820, 1180, 2, 'TABLET', 24, 20],
      ['ipad-pro', 'iPad Pro', 1024, 1366, 2, 'TABLET', 24, 20],
    ],
  },
  { vendor: 'Android', category: 'TABLET', user_agent: ANDROID_TABLET_UA, handheld: true, rows: [['android-tablet', 'Android tablet', 800, 1280, 2, 'TABLET', 24]] },
  {
    vendor: 'Desktop',
    category: 'DESKTOP',
    user_agent: '',
    handheld: false,
    rows: [
      ['windows-laptop', 'Windows laptop', 1366, 768, 1, 'LAPTOP'],
      ['macos-desktop', 'macOS desktop', 1440, 900, 2, 'MONITOR'],
      ['linux-desktop', 'Linux desktop', 1600, 900, 1, 'MONITOR'],
      ['desktop-fhd', 'Full HD desktop', 1920, 1080, 1, 'MONITOR'],
      ['desktop-qhd', 'QHD desktop', 2560, 1440, 1, 'MONITOR'],
      ['desktop-4k', '4K desktop', 3840, 2160, 1, 'MONITOR'],
      ['desktop-custom', 'Responsive viewport', 1280, 800, 1, 'NONE'],
    ],
  },
];

export function deviceSeeds() {
  return FAMILIES.flatMap(({ vendor, category, user_agent, handheld, rows }) =>
    rows.map(([key, name, width, height, scale, frame, safe_area_top = 0, safe_area_bottom = 0]) => ({
      key,
      name,
      vendor,
      category,
      width,
      height,
      scale,
      frame,
      safe_area_top,
      safe_area_bottom,
      user_agent,
      touch: handheld,
      mobile: handheld,
      is_system: true,
    }))
  );
}

export async function seedSimulatorRegistry(): Promise<void> {
  await Promise.all(
    applicationSeeds().map(async (seed) => {
      const where = { key: seed.key, environment: seed.environment };
      await SimulatorApplicationModel.updateOne(where, { $setOnInsert: seed }, { upsert: true });
      // A portal whose address changed in the registry moves here too, unless a person has made the application their own.
      await SimulatorApplicationModel.updateOne({ ...where, updated_by_id: '' }, { $set: syncedOf(seed) });
    })
  );
  await openProductionOnce();
  await Promise.all(deviceSeeds().map((seed) => SimulatorDeviceModel.updateOne({ key: seed.key }, { $setOnInsert: seed }, { upsert: true })));
}
