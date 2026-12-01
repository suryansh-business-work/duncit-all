import { inSequence } from '@utils/in-sequence';
import { metaTags, parseOpenGraph } from '@utils/open-graph';
import { accountLinks, asWebUrl } from '../competitor.links';
import { noRead, readOf, type ReadItem, type ReadOptions, type SourceReader } from '../competitor.types';
import { fetchPage, jsonLd, ratingOf, readableText, readPolitely, type PageText } from '../competitor.web';
import { dateOf, postItem } from './reader.posts';

/**
 * A website: its pages (sitemap first, the home page's own links otherwise),
 * what each says, and the checks that make a site easy to find and to act on.
 * Only public pages are read, one after another, and never past robots.txt.
 */
const PAGE_TEXT = 1500;
const MAX_SITEMAP_LINKS = 400;
/** What an address ends in when it is a file; a page ends in none, or in one of these. */
const FILE_ENDING = /\.([a-z][a-z\d]{1,11})$/i;
const PAGE_ENDINGS = new Set(['html', 'htm', 'xhtml', 'php', 'asp', 'aspx', 'jsp']);
/** The pages that say most about a business, read before the rest. */
const TELLING = ['pricing', 'price', 'plan', 'about', 'feature', 'product', 'service', 'event', 'blog', 'offer', 'partner', 'host', 'venue', 'faq', 'contact'];

export type SiteChecks = Record<string, boolean>;

/** The words of an address's path, one for each side of every dash, slash and dot. */
const pathWords = (url: string): string[] => (asWebUrl(url)?.pathname ?? '').toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** Whether the path says one of these words, alone or with an s: /plans is one, /explanation is not. */
const pathSays = (url: string, wanted: readonly string[]): boolean => pathWords(url).some((word) => wanted.includes(word) || (word.endsWith('s') && wanted.includes(word.slice(0, -1))));

/** The part of a page its own tags are in. */
const HEAD_CHARS = 200_000;

/** What a visitor and a search engine need from a home page. */
export function siteChecks(page: PageText, hasSitemap: boolean, pageUrls: readonly string[]): SiteChecks {
  const { body } = page;
  const lower = body.toLowerCase();
  const og = parseOpenGraph(body, page.url);
  const tags = metaTags(body);
  const anyPath = (words: readonly string[]) => pageUrls.some((url) => pathSays(url, words));
  return {
    https: page.url.protocol === 'https:',
    title: Boolean(og.title),
    description: Boolean(og.description),
    share_card: Boolean(og.image),
    mobile: tags.has('viewport'),
    canonical: /<link\b[^>]{0,300}rel=["']canonical["']/i.test(body.slice(0, HEAD_CHARS)),
    structured_data: jsonLd(body).length > 0,
    sitemap: hasSitemap,
    app_links: lower.includes('play.google.com/store') || lower.includes('apps.apple.com'),
    call_to_action: /\b(?:book|buy|get started|sign up|join|download|register|order|contact us|try)\b/i.test(readableText(body, 20_000)),
    pricing: anyPath(['pricing', 'price', 'plan']),
    blog: anyPath(['blog', 'article', 'news', 'story', 'stories']),
  };
}

/** 0-100: the share of the checks that passed. */
export const webScore = (checks: SiteChecks): number => {
  const results = Object.values(checks);
  return Math.round((results.filter(Boolean).length / Math.max(1, results.length)) * 100);
};

const locations = (xml: string): string[] => [...xml.matchAll(/<loc>([^<]{1,500})<\/loc>/gi)].map((match) => (match[1] ?? '').trim());

async function sitemapUrls(origin: string): Promise<string[]> {
  const root = await fetchPage(`${origin}/sitemap.xml`);
  if (root?.status !== 200) return [];
  const listed = locations(root.body);
  const nested = listed.filter((loc) => /\.xml(?:\?|$)/i.test(loc) && asWebUrl(loc)?.origin === origin).slice(0, 2);
  const deeper = await inSequence(nested, async (loc) => locations((await fetchPage(loc))?.body ?? ''));
  return [...listed, ...deeper.flat()].slice(0, MAX_SITEMAP_LINKS);
}

function homeLinks(home: PageText): string[] {
  const found = new Set<string>();
  for (const match of home.body.matchAll(/\bhref=["']([^"'#\s]{1,500})["']/gi)) {
    const url = resolved(match[1] ?? '', home.url);
    if (url) found.add(url);
    if (found.size >= MAX_SITEMAP_LINKS) break;
  }
  return [...found];
}

function resolved(href: string, base: URL): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

const tellingRank = (url: string): number => {
  const at = TELLING.findIndex((word) => pathSays(url, [word]));
  return at === -1 ? TELLING.length : at;
};

function isFile(url: URL): boolean {
  const ending = FILE_ENDING.exec(url.pathname)?.[1];
  return ending !== undefined && !PAGE_ENDINGS.has(ending.toLowerCase());
}

/** This site's own pages, each once: no files, no other sites, no mail or phone links. */
export function ownPages(urls: readonly string[], origin: string): string[] {
  const own = new Map<string, string>();
  for (const raw of urls) {
    const url = asWebUrl(raw);
    if (url?.origin !== origin || isFile(url)) continue;
    // /a and /a/ are one page; it is asked for as it was found first.
    const key = `${url.pathname.replace(/\/$/, '')}${url.search}`;
    if (!own.has(key)) own.set(key, `${url.origin}${url.pathname}${url.search}`);
  }
  return [...own.values()];
}

/** The pages to read besides the home page, the telling ones first. */
export function pickPages(urls: readonly string[], origin: string, limit: number): string[] {
  return ownPages(urls, origin)
    .filter((url) => new URL(url).pathname !== '/')
    .sort((a, b) => tellingRank(a) - tellingRank(b) || a.length - b.length)
    .slice(0, limit);
}

export function pageItem(page: PageText): ReadItem {
  const og = parseOpenGraph(page.body, page.url);
  return postItem({
    external_id: `${page.url.pathname}${page.url.search}`,
    kind: 'PAGE',
    title: og.title ?? page.url.pathname,
    text: [og.description ?? '', readableText(page.body, PAGE_TEXT)].filter(Boolean).join(' '),
    url: page.url.toString(),
    media_type: 'PAGE',
    published_at: dateOf(null),
    hashtags: [],
  });
}

const isHtml = (page: PageText | null): page is PageText => page !== null && page.status < 400 && (page.contentType.includes('html') || page.contentType === '');

/** Why a page could not be used, in words. */
const whyNot = (page: PageText | null): string => (page ? `The address answered ${page.status} and is not a readable page.` : 'The address could not be reached.');

async function readPages(urls: readonly string[]): Promise<ReadItem[]> {
  const pages = await inSequence(urls, async (url) => (await readPolitely(url)).page);
  return pages.filter(isHtml).map(pageItem);
}

export const readWebsite: SourceReader = async (source, options: ReadOptions) => {
  const { page: home, refused } = await readPolitely(source.url);
  if (refused) return noRead('UNREADABLE', 'PUBLIC_PAGE', 'The site’s robots.txt does not let its pages be read.');
  if (!isHtml(home)) return noRead('FAILED', 'PUBLIC_PAGE', whyNot(home));
  const { origin } = home.url;
  const mapped = await sitemapUrls(origin);
  const urls = ownPages([`${origin}/`, ...(mapped.length > 0 ? mapped : homeLinks(home))], origin);
  const pages = await readPages(pickPages(urls, origin, options.pages - 1));
  const checks = siteChecks(home, mapped.length > 0, urls);
  const og = parseOpenGraph(home.body, home.url);
  const { rating, rating_count } = ratingOf(jsonLd(home.body));
  return readOf('PUBLIC_PAGE', {
    profile: { name: og.site_name ?? og.title ?? home.url.hostname, bio: og.description ?? '', picture_url: og.image ?? '', website: `${origin}/` },
    metrics: { pages: urls.length, web_score: webScore(checks), rating, rating_count },
    items: [pageItem(home), ...pages],
    links: accountLinks(home.body, home.url.toString()).map((link) => link.url),
    facts: checks,
  });
};

/** A reference link: one page, read for what it says. */
export const readReference: SourceReader = async (source) => {
  const { page, refused } = await readPolitely(source.url);
  if (refused) return noRead('UNREADABLE', 'PUBLIC_PAGE', 'The site’s robots.txt does not let this page be read.');
  if (!isHtml(page)) return noRead('FAILED', 'PUBLIC_PAGE', whyNot(page));
  const item = pageItem(page);
  const { rating, rating_count } = ratingOf(jsonLd(page.body));
  return readOf('PUBLIC_PAGE', { profile: { name: item.title }, metrics: { rating, rating_count }, items: [item] });
};
