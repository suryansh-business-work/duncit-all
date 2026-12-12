import {
  SITE_BRANDING_QUERY,
  resolveSiteBranding,
  type SiteBranding,
  type SiteBrandingData,
} from '@duncit/brand/site-branding';
import { clientIdentityHeaders } from '@duncit/user-core';
import {
  GRIEVANCE_OFFICER_SDL,
  resolveVenueKitOffer,
  venueKitFallbackSolution,
  type SolutionItem,
  type VenueKitOffer,
} from '@duncit/utils';
import { urlConfigs } from '../config/url-configs';
import { getTranslator } from './i18n';

/** Build-time GraphQL helpers for the static site. Every call degrades to a
 * safe fallback so an unreachable API can never break a deploy; the site
 * renders its bundled defaults instead. */

/**
 * How long the build waits for the API before giving up on one call.
 *
 * "Unreachable" is instant: the connection is refused and the fallback renders.
 * "Slow" is not: a fetch with no signal waits forever, and a build that waits
 * forever is a CI job cancelled at its 15-minute timeout with no error to read.
 * That is what happened to the main website twice.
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
  ...clientIdentityHeaders('WEBSITE', 'main-website'),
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
  support_email: urlConfigs.emails.support,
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

/** Active policies from the Legal portal. Drives the Policy Hub everywhere. */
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

export interface SiteBlogPost {
  slug: string;
  published_at: string | null;
}

/** Published blog posts, with only what the sitemap needs to list them. */
export async function fetchBlogPosts(): Promise<SiteBlogPost[]> {
  const data = await gqlFetch<{ publicWebsiteContent: SiteBlogPost[] | null }>(`
    query WebsiteBlogSitemap {
      publicWebsiteContent(type: BLOG) {
        slug
        published_at
      }
    }
  `);
  return data?.publicWebsiteContent ?? [];
}

/**
 * The Venue Kit plan (Venues console > Venue Kit). A missing or partial answer
 * is filled from the shipped plan, so the page never prints a broken price.
 */
export async function fetchVenueKitOffer(): Promise<VenueKitOffer> {
  const data = await gqlFetch<{ venueKitOffer: Partial<VenueKitOffer> }>(`
    query WebsiteVenueKitOffer {
      venueKitOffer {
        annual_price_paise
        included_table_labels
        extra_label_price_paise
        pos_activation_months
        gift_card_count
        gift_card_value_paise
        collab_gift_card_discount_pct
        order_benefit_pct
      }
    }
  `);
  return resolveVenueKitOffer(data?.venueKitOffer);
}

/**
 * The published Solutions (Website portal > Solutions). When the API cannot be
 * reached the build lists the Venue Kit as the server seeds it; an empty list
 * from a reachable API is respected, since that is the portal unpublishing all.
 */
export async function fetchSolutions(): Promise<SolutionItem[]> {
  const data = await gqlFetch<{ publicWebsiteContent: SolutionItem[] | null }>(`
    query WebsiteSolutions {
      publicWebsiteContent(type: SOLUTIONS) {
        title
        slug
        summary
        body
        category
        category_slug
        image_url
        cta_label
        cta_url
        audience
        coming_soon
        sort_order
      }
    }
  `);
  if (data?.publicWebsiteContent) return data.publicWebsiteContent;
  const { t } = await getTranslator();
  return [
    venueKitFallbackSolution({
      title: t('venueKit.page.heading'),
      summary: t('venueKit.page.intro'),
      category: t('website.main.solutions.venueKitCategory'),
      cta_label: t('venueKit.page.planCta'),
    }),
  ];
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
    console.warn('[duncit.com] the studio apps could not be read; this build leaves their section out');
    return [];
  }
  return data.studioApps.map((app) => ({
    ...app,
    play_store_url: storePage(app.play_store_url),
    app_store_url: storePage(app.app_store_url),
  }));
}

/** The Grievance Officer the Legal portal publishes. Blank until they fill it in. */
export interface SiteGrievanceOfficer {
  name: string;
  email: string;
  phone: string;
  address: string;
}

export async function fetchGrievanceOfficer(): Promise<SiteGrievanceOfficer | null> {
  const data = await gqlFetch<{ grievanceOfficer: SiteGrievanceOfficer }>(GRIEVANCE_OFFICER_SDL);
  const officer = data?.grievanceOfficer;
  // A row exists from the first save, so the record being there is not enough:
  // "published" means the name is filled in.
  return officer?.name ? officer : null;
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

/** Website-portal-managed navigation for one site + area, grouped in order. */
export async function fetchNavGroups(
  site: 'MAIN' | 'PARTNERS' | 'ADS' | 'EARNWITH',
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
    { site }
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
