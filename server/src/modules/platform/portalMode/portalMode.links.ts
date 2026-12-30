import { getStatusEnvironment } from '@observability/statusServices';
import { PORTAL_REGISTRY } from './portalMode.registry';

/** A registered address on this environment's host: as it is in production, `staging.<host>` on staging. */
export function environmentUrl(registered: string): string {
  const url = new URL(registered);
  if (getStatusEnvironment() === 'staging') url.hostname = `staging.${url.hostname}`;
  return url.toString();
}

/**
 * A page of another console on this environment's host. Null when the console
 * is not registered, so a caller can leave the link out instead of guessing.
 */
export function consoleUrl(key: string, pathname: string): string | null {
  const registered = PORTAL_REGISTRY.find((portal) => portal.key === key)?.url;
  if (!registered) return null;
  const url = new URL(environmentUrl(registered));
  url.pathname = pathname;
  return url.toString();
}
