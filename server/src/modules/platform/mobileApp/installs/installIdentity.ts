import type { Request } from 'express';
import { platformFromRequest } from '@modules/access/user/user.activity';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { configuredIdentifier, MOBILE_APP_IDS } from '@modules/platform/appBuild/appRegistry';
import { ttlCache } from '@utils/ttlCache';

/**
 * Which app, on which platform and at which version, a native request comes
 * from. The headers are @duncit/user-core's (`nativeBuildHeaders`): only store
 * builds send them, so a browser never preflights them.
 *
 * The member app and Venue Studio share one request client and one
 * `x-duncit-app` key; the store identifier the build ships under is what tells
 * them apart, matched against each app's configured identifier, never taken on
 * the client's word. A build from before that header is the CRM app when it
 * says so, and the member app otherwise — the only other app that existed.
 */

export const APP_ID_HEADER = 'x-duncit-app-id';
export const APP_VERSION_HEADER = 'x-duncit-app-version';
const APP_HEADER = 'x-duncit-app';
const CRM_APP_KEY = 'crm-app';

/** A version the stores accept: two to four whole-number parts. Anything else is not trusted as one. */
const VERSION_RE = /^\d{1,6}(\.\d{1,9}){1,3}$/;
const MAX_HEADER_LENGTH = 200;

/** The identifiers rarely change; ten minutes keeps a request from ever reading the environment store. */
const IDENTIFIERS_TTL_MS = 10 * 60_000;
const identifiers = ttlCache<Map<string, AppBuildApp>>(IDENTIFIERS_TTL_MS, 2);

export interface InstallIdentity {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  /** Empty when the build did not say. */
  version: string;
}

function header(req: Pick<Request, 'headers'>, name: string): string {
  const raw = req.headers[name];
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === 'string' ? first.trim().slice(0, MAX_HEADER_LENGTH) : '';
}

/** The version header, when it holds a version. */
export const versionOf = (raw: string): string => (VERSION_RE.test(raw) ? raw : '');

/** Every app's configured store identifier on one platform. */
function identifierMap(platform: AppBuildPlatform): Promise<Map<string, AppBuildApp>> {
  return identifiers.get(platform, async () => {
    const map = new Map<string, AppBuildApp>();
    for (const app of MOBILE_APP_IDS) {
      const identifier = await configuredIdentifier(app, platform);
      if (identifier && !map.has(identifier)) map.set(identifier, app);
    }
    return map;
  });
}

/**
 * The installed app a request comes from, or null when it is not a store build
 * of one of Duncit's apps (a browser, a console, an unknown identifier).
 */
export async function installIdentity(req: Pick<Request, 'headers'>): Promise<InstallIdentity | null> {
  const platform = platformFromRequest(req);
  if (platform !== 'ANDROID' && platform !== 'IOS') return null;
  const version = versionOf(header(req, APP_VERSION_HEADER));
  const appId = header(req, APP_ID_HEADER);
  if (appId) {
    const app = (await identifierMap(platform)).get(appId);
    return app ? { app, platform, version } : null;
  }
  return { app: header(req, APP_HEADER) === CRM_APP_KEY ? 'CRM' : 'DUNCIT', platform, version };
}
