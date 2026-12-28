import { askApi } from './api';
import { siteUrl } from './config';
import { SEO_SITEMAP, type SitemapKind } from './documents';
import { seoSettings } from './pages';

const XML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** Text made safe for an XML or HTML attribute or text node. */
export const escapeXml = (value: string): string => value.replaceAll(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);

const PREFIX: Record<SitemapKind, string> = {
  PRODUCT: '/p/',
  CATEGORY: '/c/',
  COLLECTION: '/collections/',
  PET_TYPE: '/pet/',
  BRAND: '/brand/',
  PAGE: '/pages/',
  BLOG: '/blog/',
  COMBO: '/combos/',
};

/** The fixed pages worth indexing; everything else comes from the catalogue. */
const FIXED_PATHS = ['/', '/shop', '/deals', '/combos', '/breeds', '/pet-pods', '/brands', '/blog', '/pages/about', '/pages/shipping', '/pages/returns', '/pages/terms', '/contact', '/legal', '/how-we-order-products', '/grievance'];

const entry = (loc: string, lastmod?: string | null): string => {
  const modified = lastmod ? `<lastmod>${escapeXml(lastmod.slice(0, 10))}</lastmod>` : '';
  return `<url><loc>${escapeXml(loc)}</loc>${modified}</url>`;
};

/** Every shelf, brand, page and product the API lists, after the fixed pages. */
async function storeEntries(): Promise<string[]> {
  const data = await askApi<{ storeSitemap: { kind: SitemapKind; slug: string; updated_at: string | null }[] }>(SEO_SITEMAP);
  const fixed = FIXED_PATHS.map((path) => entry(`${siteUrl()}${path}`));
  const catalogue = (data?.storeSitemap ?? []).map((row) =>
    entry(`${siteUrl()}${PREFIX[row.kind]}${encodeURIComponent(row.slug)}`, row.updated_at),
  );
  return [...fixed, ...catalogue];
}

/** /sitemap.xml: the store's pages as absolute URLs; none while it is switched off, when each one is a noindex "opening soon". */
export async function sitemapXml(): Promise<string> {
  const settings = await seoSettings();
  const entries = settings?.store_enabled === false ? [] : await storeEntries();
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
  ].join('\n');
}

/** /robots.txt: crawl the shop but not the private pages, and find the sitemap here. */
export function robotsTxt(): string {
  const sitemap = ['Sitemap:', `${siteUrl()}/sitemap.xml`].join(' ');
  return ['User-agent: *', 'Allow: /', 'Disallow: /account', 'Disallow: /checkout', 'Disallow: /cart', 'Disallow: /track', sitemap, ''].join('\n');
}
