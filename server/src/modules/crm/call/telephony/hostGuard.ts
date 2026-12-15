/**
 * Which environment a webhook URL belongs to, so a carrier is never pointed
 * at the wrong server: production refuses a staging, local, tunnel or plain
 * http address, and staging refuses the production address. The environment
 * is read from this server's own public base URL, never from the request.
 */

export type ServerEnv = 'production' | 'staging' | 'local';

const TUNNEL_HOSTS = ['ngrok', 'ngrok-free', 'trycloudflare', 'loca.lt', 'localtunnel'];
const PRIVATE_V4 = /^(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.)/;

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

const isLocalHost = (host: string): boolean =>
  host === 'localhost' || host.endsWith('.localhost') || host === '::1' || host === '[::1]' || PRIVATE_V4.test(host) || host.endsWith('.local');

const isTunnel = (host: string): boolean => TUNNEL_HOSTS.some((name) => host.includes(name));

const isStagingHost = (host: string): boolean => host.split('.').some((label) => label === 'staging' || label.startsWith('staging-'));

/** The environment a base URL (this server's own) is. */
export function serverEnvOf(baseUrl: string): ServerEnv {
  const host = hostOf(baseUrl);
  if (!host || isLocalHost(host) || isTunnel(host)) return 'local';
  return isStagingHost(host) ? 'staging' : 'production';
}

/** Production's host as staging sees it: its own host without the `staging.` label. */
export const productionHostFor = (stagingHost: string): string =>
  stagingHost
    .split('.')
    .filter((label) => label !== 'staging')
    .join('.');

/**
 * Why `url` may not be handed to the carrier from this server, or null when it
 * may. A local server accepts anything: it is where tunnels are tested.
 */
export function hostProblem(url: string, baseUrl: string): string | null {
  const env = serverEnvOf(baseUrl);
  if (env === 'local') return null;
  const host = hostOf(url);
  if (!host) return `${url || 'An empty URL'} is not a valid URL`;
  if (env === 'production') {
    if (!url.toLowerCase().startsWith('https://')) return 'Production only sends Vobiz https URLs';
    if (isLocalHost(host) || isTunnel(host)) return `Production cannot send Vobiz a local or tunnel address (${host})`;
    if (isStagingHost(host)) return `Production cannot send Vobiz a staging address (${host})`;
    return null;
  }
  const own = hostOf(baseUrl) as string;
  if (host === productionHostFor(own)) return `Staging cannot send Vobiz the production address (${host})`;
  return null;
}
