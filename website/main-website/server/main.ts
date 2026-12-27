/**
 * duncit.com's HTML server (Node, not nginx).
 *
 * It exists for the links that are a REDIRECT rather than a page. A short
 * link, duncit.com/aB3xY9Zq, used to be resolved by an inline script on the
 * home page: the apex answers every unknown path with index.html, so the code
 * landed there and JavaScript sent it on. That works for a person and not at
 * all for a crawler, which reads the head and leaves, so every pod, club and
 * profile anyone shared unfurled as the Duncit home page.
 *
 * Here the hop is a real 302 before any HTML is written, which the unfurlers
 * follow to the API resolver and its card (server/src/modules/crm/marketing/
 * shortLink.crawler.ts). Everything else is the built Astro site, served with
 * spa.conf's cache rules, plus a fresh meta block for the pages whose card is
 * only knowable per request.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { injectSiteMeta } from '@duncit/brand/site-meta';
import { SHORT_CODE_PATTERN, customLinkPath, trimSlashes } from '../src/lib/short-link';
import { cachedGql, cachedGqlOutcome } from '@duncit/brand/site-server/graphql-client';
import { POLICY_PAGE_PATTERN, POLICY_READER_PATH, policyPagePath } from '../src/lib/policy-page';
import { BLOG_POST_SHELL, blogPostPath, blogSlugFromPath, isBlogPostShell } from '../src/lib/blog-path';
import { WATCH_SHELL, isWatchShell, watchPath, watchSlugFromPath } from '../src/lib/watch-path';
import { previewFrameAncestors } from '@duncit/brand/experience-preview';
import { isPreviewRequest } from '../src/lib/experience-path';
import { currentSiteUrl, keepSiteUrlFresh } from '../src/lib/site-url';
import { SURVEY_SHELL, isSurveyArea } from '../src/lib/survey-path';
import { careersAnswer } from '../src/lib/careers/route';
import { searchHandler } from '../src/lib/search-route';
import { appsAnswer } from '../src/lib/apps-route';
import { JOB_LIST_QUERY } from '../src/lib/careers/queries';
import { withJobUrls } from '../src/lib/careers/sitemap';
import type { JobListData } from '../src/lib/careers/queries';
import { createVenueSmartLive, markedPageReader, type VenueSmartFlagsData } from '@duncit/brand/venue-smart-live';
import { experienceAnswer } from './experience-page';
import { surveyAnswer } from './survey-page';
import { blogPostMeta, fetchLivePolicy, policyMeta, siteBranding, watchMeta } from './page-meta';
import { resolveDistFile, sendFile, sendPage, setSecurityHeaders } from '@duncit/brand/site-server/static-files';

const PORT = Number.parseInt(process.env.PORT ?? '8080', 10);
const DIST_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

/** Baked in by the Dockerfile from the same values the Astro bundle was built
 * with, so a staging image resolves against staging. The site's own address is
 * the Tech portal's, read per request (src/lib/site-url.ts). */
const SERVER_URL = (process.env.SERVER_URL || 'https://server.duncit.com').replace(/\/+$/, '');
const PREVIEW_FRAMING = previewFrameAncestors(process.env.NODE_ENV === 'production');

const redirect = (res: ServerResponse, status: number, location: string): void => {
  res.writeHead(status, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
};

/**
 * A short code, handed to the API resolver as a redirect.
 *
 * The visitor's ORIGINAL referrer rides along as `dr`: after this hop the next
 * one would see duncit.com, and every click would be recorded as having come
 * from our own site instead of from Instagram, a post or a chat.
 */
function hopToResolver(req: IncomingMessage, res: ServerResponse, code: string, search: string): void {
  const params = new URLSearchParams(search);
  const referrer = req.headers.referer;
  if (referrer && !params.has('dr')) params.set('dr', referrer);
  const query = params.toString();
  const suffix = query ? `?${query}` : '';
  redirect(res, 302, `${SERVER_URL}/r/${code}${suffix}`);
}

function handleShortLink(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  search: string
): boolean {
  const code = trimSlashes(path);
  if (!SHORT_CODE_PATTERN.test(code)) return false;
  hopToResolver(req, res, code, search);
  return true;
}

/** Short, because a link a marketer has just made must not 404 for long. */
const LINK_LIVE_TTL = 15 * 1000;

const LINK_LIVE_QUERY = /* GraphQL */ `
  query SiteServerShortLinkLive($code: String!) {
    shortLinkLive(code: $code)
  }
`;

/**
 * A marketer's own path, duncit.com/diwali-sale, asked only after no page of
 * the site answered. It hops only when the API says a live link has the path,
 * so a mistyped page still gets the branded 404. When the API cannot be asked
 * it hops anyway: the resolver is the authority on links, and a printed link
 * must not 404 because one lookup was slow.
 */
async function handleCustomLink(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  search: string
): Promise<boolean> {
  const code = customLinkPath(path);
  if (!code) return false;
  const answer = await cachedGql<{ shortLinkLive: boolean }>(LINK_LIVE_QUERY, LINK_LIVE_TTL, { code });
  if (answer && !answer.shortLinkLive) return false;
  hopToResolver(req, res, code, search);
  return true;
}

/**
 * `/policy?slug=...` is the address policies used to live at, kept so that every
 * link already printed in an email or a receipt still lands. It was a page
 * whose script rewrote the location, which meant it unfurled as "Redirecting...".
 * A permanent move should be answered as one.
 */
function handlePolicyAlias(res: ServerResponse, path: string, search: string): boolean {
  if (path !== '/policy') return false;
  const slug = new URLSearchParams(search).get('slug');
  redirect(res, 301, slug ? `/policy/${encodeURIComponent(slug)}` : '/policies');
  return true;
}

/**
 * /policy/<slug>, answered against the LIVE policy rather than the build.
 *
 * The build only knows the policies that existed when it ran, so on its own a
 * policy published afterwards 404s until the next deploy, a retired one keeps
 * serving a page that says "not found" with a 200, and a renamed one leaves
 * every link already sent out pointing nowhere. Here each of those gets the
 * real answer: the reader page, a 404, and a redirect to the new slug.
 *
 * An unreachable API degrades to the built page (or the reader), whose script
 * loads the text itself, so the site keeps serving policies with the API slow.
 */
async function handlePolicyPage(
  req: IncomingMessage,
  res: ServerResponse,
  path: string
): Promise<boolean> {
  if (`/${trimSlashes(path)}` === POLICY_READER_PATH) {
    notFound(req, res);
    return true;
  }
  const slug = POLICY_PAGE_PATTERN.exec(path)?.[1];
  if (!slug) return false;

  const live = await fetchLivePolicy(slug);
  const policy = live?.policyBySlug;
  if (live && !policy?.is_active) {
    notFound(req, res);
    return true;
  }
  if (policy && policy.slug !== slug) {
    // 302, not 301: a slug can be renamed again, and a browser keeps a 301 for good.
    redirect(res, 302, policyPagePath(policy.slug));
    return true;
  }

  const filePath =
    resolveDistFile(DIST_DIR, path) ?? resolveDistFile(DIST_DIR, POLICY_READER_PATH);
  if (!filePath) {
    notFound(req, res);
    return true;
  }
  const html = readFileSync(filePath, 'utf8');
  const pageUrl = `${currentSiteUrl()}${policyPagePath(slug)}`;
  const block = policy ? await policyMeta(policy, pageUrl, builtDescription(html)) : null;
  sendHtml(req, res, block ? injectSiteMeta(html, block) : html);
  return true;
}

/** The description the page was BUILT with. It is already localized, and the
 * right thing to fall back on when a post carries no summary of its own. */
function builtDescription(html: string): string {
  const match = /<meta name="description" content="([^"]*)"/.exec(html);
  return match?.[1] ?? '';
}

/**
 * The live Venue Smart flags (@duncit/brand/venue-smart-live). TTL 0: each
 * background refresh asks the API; the flag list in memory is the cache.
 */
const venueSmart = createVenueSmartLive({
  ask: (query) => cachedGqlOutcome<VenueSmartFlagsData>(query, 0, {}),
  warn: (message, details) => console.warn(message, details),
});

/** The built pages that carry Venue Smart lines; every other file is streamed as built. */
const markedPage = markedPageReader((filePath) => readFileSync(filePath, 'utf8'));

/** A page put together here; one with Venue Smart lines leaves with only the ones switched on right now. */
function sendHtml(req: IncomingMessage, res: ServerResponse, html: string, contentType?: string): void {
  sendPage(req, res, venueSmart.filter(html), contentType);
}

/**
 * A blog post at its own address, /blog/<slug>: the one built post page with
 * that post's card, and a 404 once the API says there is no such post. The old
 * /blog/post?slug=... address answers with a permanent redirect; the bare shell
 * is served as built (its script sends the visitor to /blog).
 */
async function handleBlogPost(
  req: IncomingMessage,
  res: ServerResponse,
  rawPath: string,
  search: string
): Promise<boolean> {
  if (isBlogPostShell(rawPath)) {
    const legacySlug = new URLSearchParams(search).get('slug');
    if (!legacySlug) return false;
    redirect(res, 301, blogPostPath(legacySlug));
    return true;
  }
  const slug = blogSlugFromPath(rawPath);
  if (!slug) return false;
  const shell = resolveDistFile(DIST_DIR, BLOG_POST_SHELL);
  if (!shell) {
    notFound(req, res);
    return true;
  }
  const html = readFileSync(shell, 'utf8');
  const block = await blogPostMeta(slug, `${currentSiteUrl()}${blogPostPath(slug)}`, builtDescription(html)).catch(() => null);
  if (block === 'missing') notFound(req, res);
  else sendHtml(req, res, block ? injectSiteMeta(html, block) : html);
  return true;
}

/**
 * A shared video at its own address, /watch/<slug>: the one built watch page
 * with that video's card, and a 404 once the API says it is not public. The
 * bare page is nobody's video.
 */
async function handleWatch(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  if (isWatchShell(path)) {
    notFound(req, res);
    return true;
  }
  const slug = watchSlugFromPath(path);
  if (!slug) return false;
  const shell = resolveDistFile(DIST_DIR, WATCH_SHELL);
  const html = shell ? readFileSync(shell, 'utf8') : '';
  const block = html ? await watchMeta(slug, `${currentSiteUrl()}${watchPath(slug)}`, builtDescription(html)).catch(() => null) : 'missing';
  if (block === 'missing') notFound(req, res);
  else sendHtml(req, res, block ? injectSiteMeta(html, block) : html);
  return true;
}

/**
 * A campaign's or an occasion's own page: the one built shell of its kind with
 * that page's card, and a 404 once the API says it is not live. A preview gets
 * the shell whatever is live.
 */
async function handleExperiencePage(req: IncomingMessage, res: ServerResponse, path: string, search: string): Promise<boolean> {
  const answer = await experienceAnswer(path, isPreviewRequest(search), { serverUrl: SERVER_URL, siteUrl: currentSiteUrl(), branding: siteBranding });
  if (answer === 'NONE') return false;
  const shell = answer === 'MISSING' ? null : resolveDistFile(DIST_DIR, answer.shell);
  if (answer === 'MISSING' || !shell) {
    notFound(req, res);
    return true;
  }
  const html = readFileSync(shell, 'utf8');
  sendHtml(req, res, answer.block ? injectSiteMeta(html, answer.block) : html);
  return true;
}

/**
 * An external survey at its own address, /survey/for-<audience>/<code>: the
 * one built survey page with that survey's card, a redirect to the survey's own
 * address when the audience part is another's, and a 404 for a code the API
 * does not serve. Nothing else under /survey is a page, the shell included.
 */
async function handleSurvey(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  if (!isSurveyArea(path)) return false;
  const shell = resolveDistFile(DIST_DIR, SURVEY_SHELL);
  const html = shell ? readFileSync(shell, 'utf8') : '';
  const answer = await surveyAnswer(path, builtDescription(html), { siteUrl: currentSiteUrl(), branding: siteBranding }).catch(() => null);
  if (answer && typeof answer === 'object' && 'redirect' in answer) {
    // 302, not 301: a survey's audience can be changed again.
    redirect(res, 302, answer.redirect);
    return true;
  }
  if (!html || answer === 'MISSING' || answer === 'NONE') notFound(req, res);
  else sendHtml(req, res, answer?.block ? injectSiteMeta(html, answer.block) : html);
  return true;
}

/** Short, so a job that was just posted, edited or closed shows it soon after. */
const JOBS_TTL = 15 * 1000;

const askJobs = <T,>(query: string, variables?: Record<string, unknown>): Promise<T | null> => cachedGql<T>(query, JOBS_TTL, variables);

const readPage = (urlPath: string): string | null => {
  const filePath = resolveDistFile(DIST_DIR, urlPath);
  return filePath ? readFileSync(filePath, 'utf8') : null;
};

/** /search/<words>: the built search page, or a move to that address (src/lib/search-route.ts). */
const handleSearch = searchHandler({ redirect, readPage, sendHtml, notFound });

/** /careers and /careers/<slug>, filled with the live jobs (src/lib/careers/route.ts). */
async function handleCareers(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  const answer = await careersAnswer(path, { siteUrl: currentSiteUrl(), readPage, ask: askJobs, branding: siteBranding });
  if (answer === 'NONE') return false;
  if (answer === 'MISSING') notFound(req, res);
  else sendHtml(req, res, answer.html);
  return true;
}

/** Short: an app's page shows a video or a change from the Website portal soon after it is published. */
const APPS_TTL = 60 * 1000;

const askApps = <T,>(query: string, variables?: Record<string, unknown>): Promise<T | null> => cachedGql<T>(query, APPS_TTL, variables);

/** /apps/<slug>, filled with the app's live page and videos (src/lib/apps-route.ts); /apps/<id> and an old name move for good. */
async function handleApps(req: IncomingMessage, res: ServerResponse, path: string, search: string): Promise<boolean> {
  const answer = await appsAnswer(path, search, { siteUrl: currentSiteUrl(), readPage, ask: askApps, branding: siteBranding });
  if (answer === 'NONE') return false;
  if (answer === 'MISSING') notFound(req, res);
  else if ('redirect' in answer) redirect(res, 301, answer.redirect);
  else sendHtml(req, res, answer.html);
  return true;
}

/** The built sitemap with the jobs open right now added to it. */
async function handleSitemap(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  const xml = path === '/sitemap.xml' ? readPage(path) : null;
  if (!xml) return false;
  const jobs = await askJobs<JobListData>(JOB_LIST_QUERY);
  sendHtml(req, res, withJobUrls(xml, jobs, currentSiteUrl()), 'application/xml');
  return true;
}

/** Astro builds the 404 page as a file at the root, not a directory. Serving it
 * with a real 404 is a change from the nginx runner, which answered every
 * unknown path with the home page at 200 (the shape the short-link hop needed
 * back when it was a script on that page). */
function notFound(req: IncomingMessage, res: ServerResponse): void {
  const page = resolveDistFile(DIST_DIR, '/404.html');
  if (!page) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const html = readFileSync(page, 'utf8');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.writeHead(404);
  res.end(req.method === 'HEAD' ? undefined : html);
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  const url = new URL(req.url ?? '/', 'http://internal');
  const path = decodeURIComponent(url.pathname) || '/';

  if (handleShortLink(req, res, path, url.search)) return;
  if (handleSearch(req, res, url.pathname, url.search)) return;
  if (handlePolicyAlias(res, path, url.search)) return;
  if (await handlePolicyPage(req, res, path)) return;
  if (await handleBlogPost(req, res, url.pathname, url.search)) return;
  if (await handleCareers(req, res, url.pathname)) return;
  if (await handleApps(req, res, url.pathname, url.search)) return;
  if (await handleSitemap(req, res, path)) return;
  if (await handleWatch(req, res, path)) return;
  if (await handleSurvey(req, res, path)) return;
  if (await handleExperiencePage(req, res, path, url.search)) return;

  const filePath = resolveDistFile(DIST_DIR, path);
  if (!filePath) {
    if (await handleCustomLink(req, res, path, url.search)) return;
    notFound(req, res);
    return;
  }
  const marked = markedPage(filePath);
  if (marked === null) sendFile(req, res, filePath, path);
  else sendHtml(req, res, marked);
}

const server = createServer((req, res) => {
  const [, ...query] = (req.url ?? '').split('?');
  setSecurityHeaders(res, isPreviewRequest(query.join('?')) ? PREVIEW_FRAMING : null);
  handle(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

// duncit.com's own address comes from the Tech portal, refreshed in the background.
keepSiteUrlFresh();
// So do the Venue Smart flags, which decide the Venue Smart lines each page is sent with.
venueSmart.keepFresh();

server.listen(PORT, () => {
  console.log(`duncit.com html server listening on :${PORT}`);
});
