/**
 * Duncit's own social profiles — Marketing → Social Accounts → Profile Links.
 *
 * One list, set once in the Marketing portal, drawn everywhere Duncit says
 * "follow us": the websites' footers (and their `sameAs` structured data), the
 * onboarding survey pages, the mWeb and app settings screens and the portal
 * chrome. Each surface draws its own icons (MUI, @expo/vector-icons, Font
 * Awesome); which networks exist, in what order, and what counts as a valid
 * link for each, is decided here so no surface can disagree.
 *
 * The server mirrors the link rules (server/src imports no `@duncit/*`
 * package): keep `social.profileLinks.rules.ts` in step with this file.
 */

/** Display order — also the `BrandSocialPlatform` GraphQL enum, value for value. */
export const BRAND_SOCIAL_PLATFORMS = [
  'FACEBOOK',
  'INSTAGRAM',
  'YOUTUBE',
  'THREADS',
  'X',
  'SNAPCHAT',
  'LINKEDIN',
  'WHATSAPP',
  'TELEGRAM',
  'PINTEREST',
] as const;

export type BrandSocialPlatform = (typeof BRAND_SOCIAL_PLATFORMS)[number];

/**
 * The sites a network's profile pages live on. A link must be on one of them,
 * or on a subdomain of one (`m.facebook.com`, `www.instagram.com`), so an
 * Instagram slot can never point somewhere that is not Instagram.
 */
export const BRAND_SOCIAL_HOSTS: Readonly<Record<BrandSocialPlatform, readonly string[]>> = {
  FACEBOOK: ['facebook.com', 'fb.com', 'fb.me'],
  INSTAGRAM: ['instagram.com'],
  YOUTUBE: ['youtube.com', 'youtu.be'],
  THREADS: ['threads.net', 'threads.com'],
  X: ['x.com', 'twitter.com'],
  SNAPCHAT: ['snapchat.com'],
  LINKEDIN: ['linkedin.com'],
  WHATSAPP: ['whatsapp.com', 'wa.me'],
  TELEGRAM: ['t.me', 'telegram.me'],
  PINTEREST: ['pinterest.com', 'pin.it'],
};

/** The longest link and hover text a platform may hold; the form and the server use the same. */
export const BRAND_SOCIAL_LIMITS = { url: 300, tooltip: 80 } as const;

/** One profile as the public `brandSocialLinks` query gives it: switched on, with a link. */
export interface BrandSocialLink {
  platform: BrandSocialPlatform;
  url: string;
  /** The words shown on hover. Empty: the surface shows its own "Follow Duncit on …". */
  tooltip: string;
}

/** One row of the Marketing setting, switched on or off. */
export interface BrandSocialLinkSetting extends BrandSocialLink {
  enabled: boolean;
}

/** Why a link cannot be saved. A switched-off row may keep a blank link. */
export type BrandSocialUrlIssue = 'URL_REQUIRED' | 'NOT_HTTPS' | 'WRONG_SITE' | 'URL_TOO_LONG';

export const isBrandSocialPlatform = (value: unknown): value is BrandSocialPlatform =>
  typeof value === 'string' && (BRAND_SOCIAL_PLATFORMS as readonly string[]).includes(value);

/** Whether `hostname` is one of the platform's sites or a subdomain of one. */
export function isBrandSocialHost(platform: BrandSocialPlatform, hostname: string): boolean {
  const host = hostname.toLowerCase();
  return BRAND_SOCIAL_HOSTS[platform].some((site) => host === site || host.endsWith(`.${site}`));
}

function parsedUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * What is wrong with a platform's link, or null when it may be saved. A link
 * that is switched on must be a full `https://` address on the platform's own
 * site; a switched-off row may be left blank, but a link it does keep is held
 * to the same rules so switching it on later cannot publish a bad one.
 */
export function brandSocialUrlIssue(platform: BrandSocialPlatform, url: string, enabled: boolean): BrandSocialUrlIssue | null {
  const link = url.trim();
  if (link === '') return enabled ? 'URL_REQUIRED' : null;
  if (link.length > BRAND_SOCIAL_LIMITS.url) return 'URL_TOO_LONG';
  const parsed = parsedUrl(link);
  if (parsed?.protocol !== 'https:') return 'NOT_HTTPS';
  return isBrandSocialHost(platform, parsed.hostname) ? null : 'WRONG_SITE';
}

/**
 * The profiles a surface draws: known platforms only (a server ahead of this
 * client may send a network it has no icon for), each with a valid link, once
 * each, in display order.
 */
export function visibleBrandSocialLinks(links: readonly Partial<BrandSocialLink>[] | null | undefined): BrandSocialLink[] {
  const byPlatform = new Map<BrandSocialPlatform, BrandSocialLink>();
  for (const link of links ?? []) {
    const { platform } = link;
    const url = (link.url ?? '').trim();
    if (!isBrandSocialPlatform(platform) || byPlatform.has(platform)) continue;
    if (brandSocialUrlIssue(platform, url, true)) continue;
    byPlatform.set(platform, { platform, url, tooltip: (link.tooltip ?? '').trim() });
  }
  return BRAND_SOCIAL_PLATFORMS.flatMap((platform) => {
    const link = byPlatform.get(platform);
    return link ? [link] : [];
  });
}

/** The query every surface sends; plain text so a website build can post it without Apollo. */
export const BRAND_SOCIAL_LINKS_QUERY = 'query BrandSocialLinks { brandSocialLinks { platform url tooltip } }';

/** How long a website build or page waits for the server before keeping what it has. */
export const BRAND_SOCIAL_LINKS_TIMEOUT_MS = 3000;

type FetchLike = (input: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

/**
 * Ask the server for Duncit's profiles. Never throws: a timeout, an HTTP error
 * or a GraphQL error is reported with console.warn and answered with null, so
 * a website build or page keeps the links it already has instead of failing.
 */
export async function fetchBrandSocialLinks(
  graphqlUrl: string,
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<BrandSocialLink[] | null> {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  try {
    const response = await fetchImpl(graphqlUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: BRAND_SOCIAL_LINKS_QUERY }),
      signal: AbortSignal.timeout(options.timeoutMs ?? BRAND_SOCIAL_LINKS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as { data?: { brandSocialLinks?: Partial<BrandSocialLink>[] | null } };
    const links = body.data?.brandSocialLinks;
    if (!Array.isArray(links)) throw new Error('the answer carried no brandSocialLinks');
    return visibleBrandSocialLinks(links);
  } catch (error) {
    console.warn('[brand-social-links] keeping the links already shown; the server did not answer', { graphqlUrl, error: String(error) });
    return null;
  }
}
