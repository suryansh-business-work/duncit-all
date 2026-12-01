import { requestIdentity, type RequestIdentity } from '@observability/requestIdentity';
import { deviceLabel } from '@utils/device-label';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { CRM_APP, MCP_APP, SYSTEM_APP, type AiChannel } from './aiLimits.types';

/**
 * Who a call counts against, and where it came from.
 *
 * Read from the request identity every request already runs inside, so no AI
 * call site has to pass it along and none can forget to. The person is the
 * verified account; the app and the device are what the client declared, which
 * can be forged — a forged one only moves a call between budgets, never off the
 * person's own.
 */

export interface AiAttribution {
  user_id: string;
  channel: AiChannel;
  /** `crm`, `mweb`, `native`, `mcp` …; `other` when the client named none we know. */
  app: string;
  /** ANDROID, IOS, WEB, or '' when nobody's device made the call. */
  platform: string;
  /** "Chrome on Windows", "Duncit app on Android". '' for background work. */
  device: string;
  /** The device's own id (`x-duid`), '' when it sent none. */
  device_id: string;
}

const OTHER_APP = 'other';
/** The label the MCP engine runs its operations under (microservices/mcp/execute/pipeline). */
const MCP_CLIENT_APP = 'mcp-tools';
const PORTAL_KEYS: ReadonlySet<string> = new Set(
  PORTAL_REGISTRY.filter((portal) => portal.kind === 'PORTAL').map((portal) => portal.key),
);
const PORTAL_NAMES = new Map(PORTAL_REGISTRY.map((portal) => [portal.key, portal.name]));

/** Names for the apps that are not consoles in the registry. */
const APP_NAMES: Readonly<Record<string, string>> = {
  mweb: 'mWeb',
  native: 'Native app',
  [CRM_APP]: 'CRM app',
  [MCP_APP]: 'Connected AI apps (MCP)',
  [SYSTEM_APP]: 'Background work',
  [OTHER_APP]: 'Other',
};

const CHANNEL_NAMES: Readonly<Record<AiChannel, string>> = {
  MWEB: 'mWeb',
  NATIVE: 'Native app',
  PORTAL: 'Portals',
  SYSTEM: 'Background work',
  OTHER: 'Other',
};

const isChannel = (key: string): key is AiChannel => Object.hasOwn(CHANNEL_NAMES, key);

/** The name a person knows an app by. */
export const appName = (key: string): string => APP_NAMES[key] ?? PORTAL_NAMES.get(key) ?? key;

/** The name a person knows a channel by. */
export const channelName = (key: string): string => (isChannel(key) ? CHANNEL_NAMES[key] : key);

/** Every app a limit can be set for, portals first by name. */
export const limitableApps = (): Array<{ key: string; name: string }> => [
  ...[...PORTAL_KEYS].map((key) => ({ key, name: appName(key) })).sort((a, b) => a.name.localeCompare(b.name)),
  { key: CRM_APP, name: appName(CRM_APP) },
  { key: MCP_APP, name: appName(MCP_APP) },
];

export const isLimitableApp = (key: string): boolean => PORTAL_KEYS.has(key) || key === CRM_APP || key === MCP_APP;

/** A console's key when it is one we run; anything else is one shared bucket, so a made-up header cannot mint counters. */
const portalKey = (app: string | undefined): string => {
  const key = (app ?? '').trim().toLowerCase();
  return PORTAL_KEYS.has(key) ? key : OTHER_APP;
};

type Place = Pick<AiAttribution, 'channel' | 'app'>;

function placeOf(identity: RequestIdentity): Place {
  const surface = (identity.surface ?? '').toUpperCase();
  if (surface === 'MWEB') return { channel: 'MWEB', app: 'mweb' };
  if (surface === 'NATIVE') {
    // The CRM app is a native build too, but it is the CRM portal on a phone.
    return identity.app === CRM_APP ? { channel: 'PORTAL', app: CRM_APP } : { channel: 'NATIVE', app: 'native' };
  }
  if (surface === 'PORTAL' || surface === 'ADMIN_PORTAL') {
    return { channel: 'PORTAL', app: surface === 'ADMIN_PORTAL' ? 'admin' : portalKey(identity.app) };
  }
  // A person's own AI client declares no surface; the MCP engine names itself.
  if (identity.client?.app === MCP_CLIENT_APP) return { channel: 'PORTAL', app: MCP_APP };
  // Nobody signed in and no client named itself: a webhook, or a server-to-server call.
  if (!surface && !identity.user) return { channel: 'SYSTEM', app: SYSTEM_APP };
  return { channel: 'OTHER', app: OTHER_APP };
}

/** The platform of the device that asked, in the words the Users console uses. */
function platformOf(identity: RequestIdentity, place: Place): string {
  if (place.channel === 'SYSTEM' || place.app === MCP_APP) return '';
  if ((identity.surface ?? '').toUpperCase() !== 'NATIVE') return 'WEB';
  const declared = (identity.platform ?? '').toUpperCase();
  if (declared === 'ANDROID' || declared === 'IOS') return declared;
  return /okhttp|android/i.test(identity.user_agent ?? '') ? 'ANDROID' : 'IOS';
}

const NATIVE_DEVICE: Readonly<Record<string, string>> = { ANDROID: 'Duncit app on Android', IOS: 'Duncit app on iPhone' };

function deviceOf(identity: RequestIdentity, place: Place, platform: string): string {
  if (place.channel === 'SYSTEM') return '';
  if (place.app === MCP_APP) return appName(MCP_APP);
  const native = NATIVE_DEVICE[platform];
  if (native) return place.app === CRM_APP ? native.replace('Duncit app', 'CRM app') : native;
  return identity.user_agent ? deviceLabel(identity.user_agent) : '';
}

/** Who and where the call in flight is from. `userId` is the one the call site names, which wins. */
export function attributionNow(userId?: string | null): AiAttribution {
  const identity = requestIdentity.current() ?? {};
  const place = placeOf(identity);
  const platform = platformOf(identity, place);
  return {
    user_id: userId || identity.user?.id || '',
    ...place,
    platform,
    device: deviceOf(identity, place, platform),
    device_id: identity.duid ?? '',
  };
}
