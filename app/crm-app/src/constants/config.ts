/**
 * Runtime configuration. The API origin is baked in at build time
 * (EXPO_PUBLIC_API_URL: CI sets staging or production by branch); nothing
 * here is business data.
 */
const DEFAULT_API = 'https://staging.server.duncit.com';

const GRAPHQL_PATH = '/graphql';

/** The value without the slashes it ends in (a loop: no regex to backtrack on a long run). */
function withoutTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end -= 1;
  return value.slice(0, end);
}

/** The API origin without a trailing slash or `/graphql`. */
export function resolveApiUrl(raw: string | undefined): string {
  const trimmed = withoutTrailingSlashes((raw ?? '').trim());
  const value = trimmed.endsWith(GRAPHQL_PATH) ? trimmed.slice(0, -GRAPHQL_PATH.length) : trimmed;
  return value || DEFAULT_API;
}

/**
 * A console for the server this build talks to (staging.<console>… for the
 * staging server, <console>… otherwise) — worked out from the API origin, so
 * no extra build setting can point the two at different environments.
 */
export function portalOrigin(apiUrl: string, consoleKey = 'crm'): string {
  // Not URL().hostname: React Native's URL does not implement it on every version.
  const staging = (apiUrl.split('//')[1] ?? '').startsWith('staging.');
  return `https://${staging ? 'staging.' : ''}${consoleKey}.duncit.com`;
}

const HTTPS = 'https://';
const DUNCIT_HOST = '.duncit.com';
const HOST_CHARACTERS = new Set('abcdefghijklmnopqrstuvwxyz0123456789-.');
/** The servers that hold real data, whichever one this build talks to. */
const REAL_SERVERS: ReadonlySet<string> = new Set([DEFAULT_API, 'https://server.duncit.com']);

/**
 * The demo workspace's server from what the API or the device says it is; null
 * unless it is an https Duncit host that is not one of the real servers. A
 * person types a password there, so nothing else may be named.
 */
export function demoServer(raw: string | null | undefined): string | null {
  const url = withoutTrailingSlashes((raw ?? '').trim().toLowerCase());
  if (!url.startsWith(HTTPS)) return null;
  const host = url.slice(HTTPS.length);
  if (!host.endsWith(DUNCIT_HOST) || host === DUNCIT_HOST) return null;
  if (![...host].every((character) => HOST_CHARACTERS.has(character))) return null;
  if (REAL_SERVERS.has(url) || url === config.apiUrl) return null;
  return url;
}

export const config = {
  apiUrl: resolveApiUrl(process.env.EXPO_PUBLIC_API_URL),
  /** The CRM portal, which hosts the public survey page a lead's survey link opens. */
  portalUrl: portalOrigin(resolveApiUrl(process.env.EXPO_PUBLIC_API_URL)),
  /** The Tech portal, where Twilio (the CRM call line) is configured. */
  techUrl: portalOrigin(resolveApiUrl(process.env.EXPO_PUBLIC_API_URL), 'tech'),
  /** Per-attempt timeout for a GraphQL request. */
  requestTimeoutMs: 20_000,
  /** The console key the CRM portal signs in with: same gate, same Security Verification. */
  portalKey: 'crm',
  /** Who may use the app: the same roles the CRM portal requires. */
  allowedRoles: ['CRM_MANAGER', 'SUPER_ADMIN'] as readonly string[],
  /** The sign-in backdrop: the CRM portal's own login photo (its appConfig.loginImage), sized for a phone. */
  loginImage:
    'https://images.pexels.com/photos/7658434/pexels-photo-7658434.jpeg?auto=compress&w=1080',
} as const;
