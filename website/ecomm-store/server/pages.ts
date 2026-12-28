import { buildOrganizationJsonLd, buildWebSiteJsonLd } from '@duncit/brand/seo';
import type { SiteMetaInput } from '@duncit/brand/site-meta';
import { ECOMM_STORE_BUNDLE, flattenCatalogue, interpolate } from '@duncit/i18n';

import { isOpenWhileClosed, isStorePath } from '../src/app/route-paths';
import { firstFilled } from '../src/lib/text';

import { askApi } from './api';
import { siteUrl } from './config';
import {
  SEO_BLOG_POST,
  SEO_BRANDS,
  SEO_CATEGORY,
  SEO_COLLECTION,
  SEO_COMBO,
  SEO_PAGE,
  SEO_PET_TYPE,
  SEO_PRODUCT,
  SEO_SETTINGS,
  type SeoBlogPost,
  type SeoBrand,
  type SeoCombo,
  type SeoPage,
  type SeoProduct,
  type SeoSettings,
  type SeoShelf,
} from './documents';
import { blogPostLd, breadcrumbList, faqPageLd, productLd, type Crumb } from './structured';

/** What a page's head carries: the social/SEO tags, any structured data, and the favicon. */
export interface PageHead {
  meta: SiteMetaInput;
  structured: unknown[];
  /** The occasion's favicon while one is on, else the store's; '' when it has none. */
  favicon: string;
  /** No such page: an unknown address, or a product/shelf/brand/page that is gone. Served as a 404. */
  notFound?: boolean;
  /** The page's own words in full, for the text under its heading; the description when it has none. */
  summary?: string;
}

/** The storefront's own titles, read from the copy it ships so the head says what the page says. */
const COPY = flattenCatalogue(ECOMM_STORE_BUNDLE);
const copy = (key: string): string => COPY[key] ?? '';

/** Fixed pages whose title is the SPA's own heading. */
const FIXED_TITLES: Record<string, string> = {
  '/brands': 'ecommStore.menu.brands',
  '/shop': 'ecommStore.shelf.shopTitle',
  '/deals': 'ecommStore.deals.title',
  '/combos': 'ecommStore.combos.title',
  '/breeds': 'ecommStore.breeds.title',
  '/pet-pods': 'ecommStore.pods.title',
  '/search': 'ecommStore.shelf.shopTitle',
  '/contact': 'ecommStore.contact.title',
  '/legal': 'ecommStore.legal.title',
  '/how-we-order-products': 'ecommStore.ranking.title',
  '/grievance': 'ecommStore.complaint.title',
  '/blog': 'ecommStore.blog.title',
  '/track': 'ecommStore.track.title',
  '/cart': 'ecommStore.cart.title',
  '/account': 'ecommStore.account.title',
  '/autoship': 'ecommStore.autoship.title',
};

/** The four pages every store has, whose copy lives in settings rather than a page record. */
const POLICY_TITLES: Record<string, string> = {
  shipping: 'ecommStore.pages.shipping',
  returns: 'ecommStore.pages.returns',
  terms: 'ecommStore.pages.terms',
  about: 'ecommStore.pages.about',
};

const lookup = (table: Record<string, string>, key: string): string => (Object.hasOwn(table, key) ? table[key] : '');

/** Keep descriptions to what a result snippet shows. */
const clip = (text: string): string => (text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text);

/** Enough of the page's text for a crawler to tell what it is about, without the whole catalogue copy. */
const SUMMARY_MAX = 1200;

/** Authored rich text as one plain run of words. */
const plainSummary = (text: string): string => text.replaceAll(/<[^>]*>?/g, ' ').replaceAll(/\s+/g, ' ').trim().slice(0, SUMMARY_MAX);

const faviconOf = (s: SeoSettings): string => s.active_occasion?.favicon_url || s.favicon_url;

/** The store home: its head, plus who runs the store and the site itself as JSON-LD. */
function homeHead(s: SeoSettings): PageHead {
  const head = baseHead(s, '/');
  const url = `${siteUrl()}/`;
  const organization = buildOrganizationJsonLd({
    name: s.store_name,
    url,
    logoUrl: s.logo_url || null,
    email: s.support_email || null,
    phone: s.support_phone || null,
    sameAs: s.social_links.map((link) => link.url).filter(Boolean),
  });
  return { ...head, structured: [organization, buildWebSiteJsonLd({ name: s.store_name, url, organizationUrl: url })] };
}

export async function seoSettings(): Promise<SeoSettings | null> {
  const data = await askApi<{ storeSettings: SeoSettings }>(SEO_SETTINGS);
  return data?.storeSettings ?? null;
}

function baseHead(s: SeoSettings, path: string, title = ''): PageHead {
  return {
    meta: {
      title: firstFilled(title, s.seo_title, s.store_name),
      description: clip(firstFilled(s.seo_description, s.tagline)),
      url: `${siteUrl()}${path}`,
      siteName: s.store_name,
      imageUrl: s.og_image_url || null,
    },
    structured: [],
    favicon: faviconOf(s),
  };
}

async function productHead(s: SeoSettings, slug: string, path: string): Promise<PageHead | null> {
  const data = await askApi<{ storeProduct: SeoProduct | null }>(SEO_PRODUCT, { slug });
  const product = data?.storeProduct;
  if (!product) return null;
  const url = `${siteUrl()}${path}`;
  const description = clip(firstFilled(product.seo_description, product.short_description, product.description, s.seo_description));
  const crumbs: Crumb[] = [
    { name: s.store_name, url: `${siteUrl()}/` },
    ...product.breadcrumbs.map((b) => ({ name: b.name, url: `${siteUrl()}/c/${encodeURIComponent(b.slug)}` })),
    { name: product.title, url },
  ];
  const structured: unknown[] = [productLd(product, url, description), breadcrumbList(crumbs)];
  if (product.faqs.length > 0) structured.push(faqPageLd(product.faqs));
  return {
    meta: { title: firstFilled(product.seo_title, product.title), description, url, siteName: s.store_name, imageUrl: product.image_url || null, largeImage: Boolean(product.image_url) },
    structured,
    favicon: faviconOf(s),
    summary: plainSummary(firstFilled(product.description, product.short_description)),
  };
}

type ShelfKind = 'category' | 'collection' | 'pet';

const SHELF_QUERIES: Record<ShelfKind, { query: string; field: string }> = {
  category: { query: SEO_CATEGORY, field: 'storeCategory' },
  collection: { query: SEO_COLLECTION, field: 'storeCollection' },
  pet: { query: SEO_PET_TYPE, field: 'storePetType' },
};

async function shelfHead(s: SeoSettings, kind: ShelfKind, slug: string, path: string): Promise<PageHead | null> {
  const { query, field } = SHELF_QUERIES[kind];
  const data = await askApi<Record<string, SeoShelf | null>>(query, { slug });
  const shelf = data?.[field];
  if (!shelf) return null;
  const url = `${siteUrl()}${path}`;
  const image = firstFilled(shelf.banner_url, shelf.image_url);
  const crumbs: Crumb[] = [{ name: s.store_name, url: `${siteUrl()}/` }];
  if (shelf.parent) crumbs.push({ name: shelf.parent.name, url: `${siteUrl()}/c/${encodeURIComponent(shelf.parent.slug)}` });
  crumbs.push({ name: shelf.name, url });
  return {
    meta: {
      title: firstFilled(shelf.seo_title, shelf.name),
      description: clip(firstFilled(shelf.seo_description, shelf.description, s.seo_description)),
      url,
      siteName: s.store_name,
      imageUrl: image || null,
      largeImage: Boolean(image),
    },
    structured: [breadcrumbList(crumbs)],
    favicon: faviconOf(s),
    summary: plainSummary(shelf.description),
  };
}

async function brandHead(s: SeoSettings, slug: string, path: string): Promise<PageHead | null> {
  const data = await askApi<{ storeBrands: SeoBrand[] }>(SEO_BRANDS);
  const brand = data?.storeBrands.find((b) => b.slug === slug);
  if (!brand) return null;
  const url = `${siteUrl()}${path}`;
  const crumbs: Crumb[] = [
    { name: s.store_name, url: `${siteUrl()}/` },
    { name: copy('ecommStore.menu.brands'), url: `${siteUrl()}/brands` },
    { name: brand.name, url },
  ];
  return {
    meta: { title: brand.name, description: clip(firstFilled(brand.tagline, s.seo_description)), url, siteName: s.store_name, imageUrl: brand.logo_url || null },
    structured: [breadcrumbList(crumbs)],
    favicon: faviconOf(s),
  };
}

async function pageHead(s: SeoSettings, slug: string, path: string): Promise<PageHead | null> {
  const policyKey = lookup(POLICY_TITLES, slug);
  if (policyKey) return baseHead(s, path, copy(policyKey));
  const data = await askApi<{ storePage: SeoPage | null }>(SEO_PAGE, { slug });
  const page = data?.storePage;
  if (!page) return null;
  return {
    meta: {
      title: firstFilled(page.seo_title, page.title),
      description: clip(firstFilled(page.seo_description, s.seo_description)),
      url: `${siteUrl()}${path}`,
      siteName: s.store_name,
      imageUrl: s.og_image_url || null,
    },
    structured: [],
    favicon: faviconOf(s),
  };
}

async function blogHead(s: SeoSettings, slug: string, path: string): Promise<PageHead | null> {
  const data = await askApi<{ storeBlogPost: SeoBlogPost | null }>(SEO_BLOG_POST, { slug });
  const post = data?.storeBlogPost;
  if (!post) return null;
  const url = `${siteUrl()}${path}`;
  const description = clip(firstFilled(post.seo_description, post.excerpt, s.seo_description));
  const crumbs: Crumb[] = [
    { name: s.store_name, url: `${siteUrl()}/` },
    { name: copy('ecommStore.blog.title'), url: `${siteUrl()}/blog` },
    { name: post.title, url },
  ];
  return {
    meta: { title: firstFilled(post.seo_title, post.title), description, url, siteName: s.store_name, imageUrl: post.image_url || s.og_image_url || null, largeImage: Boolean(post.image_url) },
    structured: [blogPostLd(post, url, description, s.store_name), breadcrumbList(crumbs)],
    favicon: faviconOf(s),
  };
}

async function comboHead(s: SeoSettings, slug: string, path: string): Promise<PageHead | null> {
  const data = await askApi<{ storeCombo: SeoCombo | null }>(SEO_COMBO, { slug });
  const combo = data?.storeCombo;
  if (!combo) return null;
  const url = `${siteUrl()}${path}`;
  const crumbs: Crumb[] = [
    { name: s.store_name, url: `${siteUrl()}/` },
    { name: copy('ecommStore.combos.title'), url: `${siteUrl()}/combos` },
    { name: combo.name, url },
  ];
  const image = firstFilled(combo.image_url, combo.items[0]?.image_url, s.og_image_url);
  return {
    meta: { title: combo.name, description: clip(firstFilled(combo.description, s.seo_description)), url, siteName: s.store_name, imageUrl: image || null },
    structured: [breadcrumbList(crumbs)],
    favicon: faviconOf(s),
  };
}

type RouteKind = ShelfKind | 'product' | 'brand' | 'page' | 'blog' | 'combo';

const ROUTES: Array<{ pattern: RegExp; kind: RouteKind }> = [
  { pattern: /^\/p\/([^/]+)\/?$/, kind: 'product' },
  { pattern: /^\/c\/([^/]+)\/?$/, kind: 'category' },
  { pattern: /^\/collections\/([^/]+)\/?$/, kind: 'collection' },
  { pattern: /^\/pet\/([^/]+)\/?$/, kind: 'pet' },
  { pattern: /^\/brand\/([^/]+)\/?$/, kind: 'brand' },
  { pattern: /^\/pages\/([^/]+)\/?$/, kind: 'page' },
  { pattern: /^\/blog\/([^/]+)\/?$/, kind: 'blog' },
  { pattern: /^\/combos\/([^/]+)\/?$/, kind: 'combo' },
];

function routedHead(s: SeoSettings, kind: RouteKind, slug: string, path: string): Promise<PageHead | null> {
  if (kind === 'product') return productHead(s, slug, path);
  if (kind === 'brand') return brandHead(s, slug, path);
  if (kind === 'page') return pageHead(s, slug, path);
  if (kind === 'blog') return blogHead(s, slug, path);
  if (kind === 'combo') return comboHead(s, slug, path);
  return shelfHead(s, kind, slug, path);
}

const withoutTrailingSlash = (path: string): string => (path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path);

/** The store's own head, marked as no page: kept out of search and answered with a 404. */
function notFoundHead(s: SeoSettings, path: string): PageHead {
  const head = baseHead(s, path, copy('ecommStore.notFound.title'));
  return { ...head, meta: { ...head.meta, noindex: true }, notFound: true };
}

/**
 * A switched-off store draws its "opening soon" page on every route, so the
 * head says that rather than the product or shelf behind it, and keeps the
 * page out of search until the store opens.
 */
function closedHead(s: SeoSettings, path: string): PageHead {
  const head = baseHead(s, path, copy('ecommStore.closed.title'));
  const description = clip(interpolate(copy('ecommStore.closed.body'), { name: s.store_name }));
  return { ...head, meta: { ...head.meta, description, noindex: true } };
}

/** The head for a path, or null when the API could not be asked (serve the plain page). */
export async function headFor(path: string): Promise<PageHead | null> {
  const s = await seoSettings();
  if (!s) return null;
  if (!s.store_enabled && !isOpenWhileClosed(path)) return closedHead(s, path);
  if (path === '/') return homeHead(s);
  const fixedKey = lookup(FIXED_TITLES, withoutTrailingSlash(path));
  if (fixedKey) return baseHead(s, path, copy(fixedKey));
  for (const route of ROUTES) {
    const match = route.pattern.exec(path);
    if (!match) continue;
    const slug = decodeURIComponent(match[1] ?? '');
    return (await routedHead(s, route.kind, slug, path)) ?? notFoundHead(s, path);
  }
  return isStorePath(path) ? baseHead(s, path) : notFoundHead(s, path);
}
