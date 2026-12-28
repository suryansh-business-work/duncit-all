import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@utils/url';
import { WX_SITES, type WxPlacement, type WxSite } from './wx.types';

/**
 * The four websites: their pages, and where on each one a component may go. A
 * placement is listed only where the website's own code renders its slot
 * (`<ExperienceSlot>` in @duncit/brand); wx.sites.unit.test.ts reads those
 * files and fails when this list and the websites differ.
 */

export interface WxPageDef {
  /** An exact path, or a pattern ending in `/*`. */
  path: string;
  label: string;
  /** A pattern stands for many addresses, so a preview opens `example` instead. */
  dynamic: boolean;
}

export interface WxPlacementDef {
  placement: WxPlacement;
  /** Where the slot exists; a pattern covers every page under it. */
  pages: readonly string[];
}

export interface WxSiteDef {
  site: WxSite;
  name: string;
  pages: readonly WxPageDef[];
  placements: readonly WxPlacementDef[];
}

export const CAMPAIGN_PAGE_PREFIX = '/campaign/';
export const OCCASION_PAGE_PREFIX = '/occasion/';

const page = (path: string, label: string): WxPageDef => ({ path, label, dynamic: path.endsWith('/*') });

/** Every page of every website wears the same shell, so these exist everywhere. */
const SHELL: readonly WxPlacementDef[] = (['TOP_BAR', 'HEADER', 'FOOTER', 'FLOATING', 'POPUP', 'OVERLAY', 'STICKY_BOTTOM'] as const).map((placement) => ({
  placement,
  pages: ['/*'],
}));
const HOME_ONLY: readonly WxPlacementDef[] = (['HERO', 'INLINE_PRIMARY', 'INLINE_SECONDARY'] as const).map((placement) => ({ placement, pages: ['/'] }));
const OWN_PAGES: WxPlacementDef = { placement: 'PAGE', pages: [`${CAMPAIGN_PAGE_PREFIX}*`, `${OCCASION_PAGE_PREFIX}*`] };
const PLACEMENTS: readonly WxPlacementDef[] = [...SHELL, ...HOME_ONLY, OWN_PAGES];

const LANDING: readonly WxPageDef[] = [page(`${CAMPAIGN_PAGE_PREFIX}*`, 'Campaign pages'), page(`${OCCASION_PAGE_PREFIX}*`, 'Occasion pages')];

const SITES: Readonly<Record<WxSite, Omit<WxSiteDef, 'site'>>> = {
  MAIN: {
    name: 'Duncit Main Website',
    pages: [
      page('/', 'Home'),
      page('/about', 'About'),
      page('/blog', 'Blog'),
      page('/blog/*', 'Blog posts'),
      page('/careers', 'Careers'),
      page('/community', 'Community'),
      page('/contact', 'Contact'),
      page('/faq', 'FAQ'),
      page('/grievance', 'Grievance'),
      page('/guidelines', 'Guidelines'),
      page('/help', 'Help'),
      page('/legal', 'Legal'),
      page('/newsroom', 'Newsroom'),
      page('/policies', 'Policies'),
      page('/policy/*', 'Policy pages'),
      page('/safety/*', 'Safety pages'),
      page('/solutions', 'Solutions'),
      page('/solutions/*', 'Solution pages'),
      page('/venue-kit', 'Venue Kit'),
      page('/watch/*', 'Shared videos'),
      ...LANDING,
    ],
    placements: PLACEMENTS,
  },
  EARNWITH: { name: 'Earn With Duncit', pages: [page('/', 'Home'), ...LANDING], placements: PLACEMENTS },
  ADS: { name: 'Duncit Ads', pages: [page('/', 'Home'), ...LANDING], placements: PLACEMENTS },
  PARTNERS: { name: 'Duncit Partner', pages: [page('/', 'Home'), ...LANDING], placements: PLACEMENTS },
};

export const siteDef = (site: WxSite): WxSiteDef => ({ site, ...SITES[site] });
export const allSites = (): WxSiteDef[] => WX_SITES.map(siteDef);
export const isSite = (value: unknown): value is WxSite => typeof value === 'string' && (WX_SITES as readonly string[]).includes(value);

/** Where each website lives in this environment. */
export async function siteUrls(): Promise<Record<WxSite, string>> {
  const urls = await getUrlConfigs();
  return {
    MAIN: trimTrailingSlash(urls.websiteUrl),
    EARNWITH: trimTrailingSlash(urls.earnwithUrl),
    ADS: trimTrailingSlash(urls.adsSiteUrl),
    PARTNERS: trimTrailingSlash(urls.partnersSiteUrl),
  };
}

/** A path as it is compared: no query, no trailing slash, always starting with one. */
export function normalizePath(raw: string): string {
  let path = raw.split(/[?#]/, 1)[0].trim();
  try {
    path = decodeURIComponent(path);
  } catch {
    // A stray % is compared as it was typed.
  }
  const rooted = path.startsWith('/') ? path : `/${path}`;
  return trimTrailingSlash(rooted) || '/';
}

/** A pattern as it is stored: `/blog/*`, `/*` or an exact path. */
export function normalizePattern(raw: string): string {
  const text = raw.trim();
  if (text === '*' || text === '/*') return '/*';
  return text.endsWith('/*') ? `${normalizePath(text.slice(0, -2))}/*` : normalizePath(text);
}

/** Whether a path is covered by a pattern. `/blog/*` covers what is under it, not `/blog` itself. */
export function matchesPattern(path: string, pattern: string): boolean {
  if (pattern === '/*') return true;
  if (!pattern.endsWith('/*')) return path === pattern;
  return path.startsWith(pattern.slice(0, -1));
}

/** Whether a component with these rules shows on a path: no pages means every page, and an exclusion wins. */
export function showsOnPath(path: string, pages: readonly string[], excluded: readonly string[]): boolean {
  if (excluded.some((pattern) => matchesPattern(path, pattern))) return false;
  return pages.length === 0 || pages.some((pattern) => matchesPattern(path, pattern));
}

/** Two patterns that can both cover one address. */
export function patternsMeet(a: string, b: string): boolean {
  if (a === b || a === '/*' || b === '/*') return true;
  if (a.endsWith('/*') && b.endsWith('/*')) return a.startsWith(b.slice(0, -1)) || b.startsWith(a.slice(0, -1));
  if (a.endsWith('/*')) return matchesPattern(b, a);
  return b.endsWith('/*') && matchesPattern(a, b);
}

/** The pages of one website where a placement exists. */
export function placementPages(site: WxSite, placement: WxPlacement): readonly string[] {
  return SITES[site].placements.find((one) => one.placement === placement)?.pages ?? [];
}

/** Whether a slot exists on a path of a website. */
export const slotExists = (site: WxSite, placement: WxPlacement, path: string): boolean =>
  placementPages(site, placement).some((pattern) => matchesPattern(path, pattern));

/** The registered page a path belongs to, for the figures: an unknown address counts under OTHER. */
export function pageKeyOf(site: WxSite, path: string): string {
  const exact = SITES[site].pages.find((one) => !one.dynamic && one.path === path);
  if (exact) return exact.path;
  return SITES[site].pages.find((one) => one.dynamic && matchesPattern(path, one.path))?.path ?? 'OTHER';
}

/** The address of a landing page on its website. */
export const landingPath = (kind: 'CAMPAIGN' | 'OCCASION', slug: string): string => `${kind === 'CAMPAIGN' ? CAMPAIGN_PAGE_PREFIX : OCCASION_PAGE_PREFIX}${slug}`;
