/**
 * The studio apps (Venue Studio, Host Studio, …) as the websites offer them,
 * from the server's public `studioApps` query.
 *
 * Each site sends the query through its own GraphQL fetch (its timeout,
 * headers and build cache); this module owns the query and what its answer
 * becomes, so duncit.com and the partner site read it the same way.
 */

/** One studio app as a site offers it. A store page stays null until a version is live there. */
export interface SiteStudioApp {
  studio: string;
  name: string;
  play_store_url: string | null;
  app_store_url: string | null;
}

export const WEBSITE_STUDIO_APPS_QUERY = 'query WebsiteStudioApps { studioApps { studio name play_store_url app_store_url } }';

/** A store page is always https; anything else is not put behind a link. */
const storePage = (url: string | null): string | null => (url?.startsWith('https://') ? url : null);

/**
 * The apps a site shows. A read that failed (no list at all) leaves them out of
 * this build rather than failing it, and says so in the build log under the
 * site's name; an empty list from a reachable API is respected the same way,
 * without the warning.
 */
export function siteStudioApps(apps: readonly SiteStudioApp[] | null | undefined, site: string): SiteStudioApp[] {
  if (!apps) {
    // A build-log line for whoever reads the deploy log, not copy on the page.
    console.warn('[' + site + '] the studio apps could not be read; this build leaves their section out');
    return [];
  }
  return apps.map((app) => ({
    ...app,
    play_store_url: storePage(app.play_store_url),
    app_store_url: storePage(app.app_store_url),
  }));
}
