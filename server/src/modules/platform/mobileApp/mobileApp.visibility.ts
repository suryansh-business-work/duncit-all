import { describeFetchFailure, outboundFetch } from '@utils/outboundFetch';
import type { AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import type { MobilePublicVisibility } from './mobileApp.model';

/**
 * Does the public store page answer for this identifier?
 *
 * Neither store's API reports whether an app is restricted to organizations,
 * so a private app cannot be PROVEN private from here. What can be read is the
 * opposite: a private app has no public page, so a page that answers is proof
 * that something is wrong, and every private release stops on it.
 */

const TIMEOUT_MS = 20_000;
const HTTP_NOT_FOUND = 404;

export interface VisibilityAnswer {
  visible: MobilePublicVisibility;
  detail: string;
}

const PLAY_PAGE = (identifier: string) => `https://play.google.com/store/apps/details?id=${encodeURIComponent(identifier)}`;
const APPLE_LOOKUP = (identifier: string) =>
  `https://itunes.apple.com/lookup?country=in&bundleId=${encodeURIComponent(identifier)}`;

const unknown = (reason: string): VisibilityAnswer => ({ visible: 'UNKNOWN', detail: reason });

async function playVisibility(identifier: string): Promise<VisibilityAnswer> {
  const url = PLAY_PAGE(identifier);
  const res = await outboundFetch('Google Play', url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.ok) return { visible: 'YES', detail: `Google Play shows a public page: ${url}` };
  if (res.status === HTTP_NOT_FOUND) return { visible: 'NO', detail: 'Google Play has no public page for this package.' };
  return unknown(`Google Play answered HTTP ${res.status}.`);
}

async function appleVisibility(identifier: string): Promise<VisibilityAnswer> {
  const res = await outboundFetch('App Store', APPLE_LOOKUP(identifier), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return unknown(`The App Store answered HTTP ${res.status}.`);
  const data = (await res.json().catch(() => null)) as { resultCount?: unknown } | null;
  if (typeof data?.resultCount !== 'number') return unknown('The App Store answered with something unreadable.');
  return data.resultCount > 0
    ? { visible: 'YES', detail: 'The App Store lists this bundle ID publicly.' }
    : { visible: 'NO', detail: 'The App Store lists no public app with this bundle ID.' };
}

/** Never throws: a store that could not be reached answers UNKNOWN, with why. */
export async function readPublicVisibility(platform: AppBuildPlatform, identifier: string): Promise<VisibilityAnswer> {
  if (!identifier) return unknown('No identifier is set for this app.');
  try {
    return await (platform === 'ANDROID' ? playVisibility(identifier) : appleVisibility(identifier));
  } catch (err) {
    return unknown(describeFetchFailure(err) ?? (err instanceof Error ? err.message : String(err)));
  }
}
