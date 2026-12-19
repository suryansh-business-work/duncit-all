/**
 * What the partner site's HTML server (server/main.ts) answers, address by
 * address. It replaces the nginx runner (deploy/nginx/static-site.conf) for
 * one reason: the Venue Smart lines on the home page follow the Tech portal's
 * flags as the page is served (@duncit/brand/venue-smart-live), so a flag
 * flip shows within about a minute, with no rebuild.
 *
 * Everything else keeps static-site.conf's answers: a built file or a
 * directory's index.html; one built page for every /campaign/<slug> and
 * /occasion/<slug>; the site's own 404 page with a real 404; a preview of a
 * campaign framed only by the Marketing console. Pages are never kept without
 * asking again (`no-cache`); hashed bundles are kept for good.
 */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isExperiencePreview, previewFrameAncestors } from '@duncit/brand/experience-preview';
import { resolveDistFile, sendFile, sendPage, setSecurityHeaders } from '@duncit/brand/site-server/static-files';
import { markedPageReader, type VenueSmartLive } from '@duncit/brand/venue-smart-live';

type ServerEnv = Readonly<Record<string, string | undefined>>;

export interface SiteServerConfig {
  port: number;
  /** A production image: no local console may frame a preview. */
  production: boolean;
}

/** The port and mode from the environment the Docker runner sets (PORT 8080, NODE_ENV production). */
export const siteServerConfig = (env: ServerEnv): SiteServerConfig => ({
  port: Number.parseInt(env.PORT ?? '8080', 10),
  production: env.NODE_ENV === 'production',
});

export interface SiteHandlerOptions extends Pick<SiteServerConfig, 'production'> {
  /** The built site (dist/). */
  distDir: string;
  venueSmart: Pick<VenueSmartLive, 'filter'>;
}

/** The two folders whose every address is drawn by the one page built for it. */
const SHELL_FOLDER = /^\/(campaign|occasion)\//;

/** The address without its query, decoded; null when it cannot be decoded. */
function pathOf(req: IncomingMessage): { path: string; search: string } | null {
  const url = new URL(req.url ?? '/', 'https://internal');
  try {
    return { path: decodeURIComponent(url.pathname), search: url.search };
  } catch {
    return null;
  }
}

export function createSiteHandler({ distDir, production, venueSmart }: SiteHandlerOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const framing = previewFrameAncestors(production);
  const markedPage = markedPageReader((filePath) => readFileSync(filePath, 'utf8'));

  const notFound = (req: IncomingMessage, res: ServerResponse): void => {
    const page = resolveDistFile(distDir, '/404.html');
    res.setHeader('Content-Type', page ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8');
    res.writeHead(404);
    if (req.method === 'HEAD') res.end();
    else res.end(page ? readFileSync(page, 'utf8') : 'Not found');
  };

  const fileFor = (path: string): string | null => {
    const built = resolveDistFile(distDir, path);
    if (built) return built;
    const folder = SHELL_FOLDER.exec(path)?.[1];
    return folder ? resolveDistFile(distDir, `/${folder}/`) : null;
  };

  return (req, res) => {
    const address = pathOf(req);
    setSecurityHeaders(res, address && isExperiencePreview(address.search) ? framing : null);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    const filePath = address ? fileFor(address.path) : null;
    if (!address || !filePath) {
      notFound(req, res);
      return;
    }
    const marked = markedPage(filePath);
    if (marked === null) sendFile(req, res, filePath, address.path);
    // A page with Venue Smart lines leaves with only the ones switched on right now.
    else sendPage(req, res, venueSmart.filter(marked));
  };
}
