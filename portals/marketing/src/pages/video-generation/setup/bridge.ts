/**
 * How the GPU bridge is started. The bridge is a package this portal serves
 * itself (packages/gpu-bridge, packed into /gpu-bridge by the build), so the
 * command needs no account and no registry: `npx` runs it from this address.
 */

/** The version packed with this build; a test holds it equal to the package's own. */
export const BRIDGE_VERSION = '1.0.0';

export const COMFY_DOWNLOAD_URL = 'https://www.comfy.org/download';
export const NODE_DOWNLOAD_URL = 'https://nodejs.org/en/download';

/** The API the bridge talks to: the GraphQL address without its path. */
export const apiOrigin = (graphqlUrl: string): string => new URL(graphqlUrl).origin;

/** The command that starts it: with a code the first time, without one afterwards. */
export function bridgeCommand(portalOrigin: string, graphqlUrl: string, code = ''): string {
  const start = ['npx', '--yes', `${portalOrigin}/gpu-bridge/duncit-gpu-bridge-${BRIDGE_VERSION}.tgz`, 'start'];
  const pairing = code ? ['--code', code, '--server', apiOrigin(graphqlUrl)] : [];
  return [...start, ...pairing].join(' ');
}
