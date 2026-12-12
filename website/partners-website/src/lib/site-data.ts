import {
  SITE_BRANDING_QUERY,
  resolveSiteBranding,
  type SiteBranding,
  type SiteBrandingData,
} from '@duncit/brand/site-branding';
import { clientIdentityHeaders } from '@duncit/user-core';
import { urlConfigs } from '../config/url-configs';

/** Build-time GraphQL helpers for the static site. Every call degrades to a
 * safe fallback so an unreachable API can never break a deploy; the site
 * renders its bundled defaults. */

/**
 * How long the build waits for the API before giving up on one call.
 *
 * "Unreachable" is instant: the connection is refused and the fallback renders.
 * "Slow" is not: a fetch with no signal waits forever, and a build that waits
 * forever is a CI job cancelled at its 15-minute timeout with no error to read.
 * The main website hit this twice.
 */
const FETCH_TIMEOUT_MS = 20_000;

/**
 * One request per distinct query for the whole build.
 *
 * Every page asks for the same branding, and a static build renders many pages,
 * so without this the same POST goes out dozens of times. Each one is another
 * chance to hit the timeout above, and none of them can return anything new:
 * a build is a single moment in time.
 */
const inFlight = new Map<string, Promise<unknown>>();

/**
 * What every request to the API carries.
 *
 * The identity pair names this site to the server, so its traffic is filed
 * under a system on the rate limiter's Systems page rather than as an
 * unidentified caller.
 */
const GQL_HEADERS = {
  'Content-Type': 'application/json',
  ...clientIdentityHeaders('WEBSITE', 'partners-website'),
};

async function gqlFetch<T>(query: string, variables?: Record<string, unknown>): Promise<T | null> {
  const key = query + JSON.stringify(variables ?? {});
  const cached = inFlight.get(key);
  if (cached !== undefined) return cached as Promise<T | null>;

  const request = (async (): Promise<T | null> => {
    try {
      const res = await fetch(urlConfigs.graphqlUrl, {
        method: 'POST',
        headers: GQL_HEADERS,
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json.errors?.length) return null;
      return json.data as T;
    } catch {
      return null;
    }
  })();

  inFlight.set(key, request);
  return request;
}

export type { SiteBranding };

const BRANDING_FALLBACK: SiteBranding = {
  app_name: 'Duncit',
  support_email: 'support@duncit.com',
  support_phone: '',
  website_header_logo_url: '',
  website_footer_logo_url: '',
  website_favicon_url: '',
  android_app_url: '',
  ios_app_url: '',
};

/** Admin-managed branding (Website Logos section), baked in at build time. */
export async function fetchBranding(): Promise<SiteBranding> {
  return resolveSiteBranding(await gqlFetch<SiteBrandingData>(SITE_BRANDING_QUERY), BRANDING_FALLBACK);
}

export interface SitePolicy {
  id: string;
  slug: string;
  title: string;
}

/** Active policies from the Legal portal; drives the Policy Hub everywhere. */
export async function fetchPolicies(): Promise<SitePolicy[]> {
  const data = await gqlFetch<{ publicPolicies: SitePolicy[] }>(`
    query WebsitePolicies {
      publicPolicies {
        id
        slug
        title
      }
    }
  `);
  return data?.publicPolicies ?? [];
}

/** One studio app (Venue Studio, Host Studio, …) as the site offers it. A store page stays null until a version is live there. */
export interface SiteStudioApp {
  studio: string;
  name: string;
  play_store_url: string | null;
  app_store_url: string | null;
}

/** A store page is always https; anything else is not put behind a link. */
const storePage = (url: string | null): string | null => (url?.startsWith('https://') ? url : null);

/**
 * The studio apps and their live store pages, from the server's public list.
 * A read that fails leaves the section out of this build rather than the build
 * failing, and says so in the build log; an empty list from a reachable API is
 * respected the same way, without the warning.
 */
export async function fetchStudioApps(): Promise<SiteStudioApp[]> {
  const data = await gqlFetch<{ studioApps: SiteStudioApp[] | null }>(`
    query WebsiteStudioApps {
      studioApps {
        studio
        name
        play_store_url
        app_store_url
      }
    }
  `);
  if (!data?.studioApps) {
    console.warn('[partners.duncit.com] the studio apps could not be read; this build leaves their section out');
    return [];
  }
  return data.studioApps.map((app) => ({
    ...app,
    play_store_url: storePage(app.play_store_url),
    app_store_url: storePage(app.app_store_url),
  }));
}

export interface SiteNavLink {
  id: string;
  area: 'HEADER' | 'FOOTER';
  group_label: string;
  label: string;
  url: string;
  sort_order: number;
}

export interface SiteNavGroup {
  label: string;
  links: SiteNavLink[];
}

/** Website-portal-managed navigation for this site + area, grouped in order. */
export async function fetchNavGroups(
  area: 'HEADER' | 'FOOTER',
  fallback: SiteNavGroup[]
): Promise<SiteNavGroup[]> {
  const data = await gqlFetch<{ publicWebsiteNav: SiteNavLink[] }>(
    `
    query WebsiteNavLinks($site: WebsiteNavSite!) {
      publicWebsiteNav(site: $site) {
        id
        area
        group_label
        label
        url
        sort_order
      }
    }
  `,
    { site: 'PARTNERS' }
  );
  const links = (data?.publicWebsiteNav ?? []).filter((l) => l.area === area);
  if (!links.length) return fallback;
  const groups = new Map<string, SiteNavLink[]>();
  for (const link of links) {
    const key = link.group_label || 'More';
    const bucket = groups.get(key);
    if (bucket) bucket.push(link);
    else groups.set(key, [link]);
  }
  return [...groups.entries()].map(([label, groupLinks]) => ({ label, links: groupLinks }));
}
