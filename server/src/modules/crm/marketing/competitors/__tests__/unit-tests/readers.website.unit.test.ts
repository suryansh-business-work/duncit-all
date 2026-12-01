jest.mock('node:dns/promises', () => ({ lookup: jest.fn(async () => [{ address: '93.184.216.34', family: 4 }]) }));

import { forgetRobots, type PageText } from '../../competitor.web';
import type { ReadableSource, ReadOptions } from '../../competitor.types';
import { ownPages, pageItem, pickPages, readReference, readWebsite, siteChecks, webScore } from '../../readers/website.reader';

/** A website read politely: its pages, the checks, the accounts it names — and every way it cannot be read. */

const fetchMock = jest.fn();
const realFetch = globalThis.fetch;
const SITE = 'https://misfits.in';
const NOW = new Date('2026-12-01T06:00:00Z');
const OPTIONS: ReadOptions = { posts: 25, pages: 3, messages: 100, now: NOW };

type Routes = Record<string, string | (() => Response)>;
const page = (body: string, init: ResponseInit = {}) => new Response(body, { headers: { 'content-type': 'text/html' }, ...init });
const serve = (routes: Routes) =>
  fetchMock.mockImplementation(async (url: URL) => {
    const route = routes[url.toString()];
    if (route === undefined) return page('missing', { status: 404 });
    return typeof route === 'string' ? page(route) : route();
  });
const asked = () => fetchMock.mock.calls.map(([url]) => String(url));

const source = (over: Partial<ReadableSource> = {}): ReadableSource => ({ id: 's1', kind: 'WEBSITE', url: `${SITE}/`, handle: 'misfits.in', social_account_id: '', subject: 'Misfits', city: 'Lucknow', ...over });
const text = (body: string, url = `${SITE}/`): PageText => ({ status: 200, url: new URL(url), contentType: 'text/html', body });
const sitemap = (...locs: string[]) => `<?xml version="1.0"?><urlset>${locs.map((loc) => `<url><loc> ${loc} </loc></url>`).join('')}</urlset>`;

const HOME = `<html><head>
  <title>Misfits</title>
  <meta name="description" content="Play sports with new people">
  <meta property="og:site_name" content="Misfits India">
  <meta property="og:image" content="/share.png">
  <meta name="viewport" content="width=device-width">
  <link rel="canonical" href="${SITE}/">
  <script type="application/ld+json">{"aggregateRating":{"ratingValue":4.5,"ratingCount":220}}</script>
  </head><body><h1>Meet people</h1><a href="/pricing">Book now</a>
  <a href="https://www.instagram.com/misfits/">Instagram</a>
  <a href="https://play.google.com/store/apps/details?id=in.misfits">App</a></body></html>`;

beforeAll(() => {
  globalThis.fetch = fetchMock as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => {
  forgetRobots();
  fetchMock.mockReset();
});

describe('reading a site', () => {
  it('reads its home, then the pages of its sitemap that say most', async () => {
    serve({
      [`${SITE}/`]: HOME,
      [`${SITE}/sitemap.xml`]: sitemap(`${SITE}/`, `${SITE}/team`, `${SITE}/blog/one`, `${SITE}/pricing`),
      [`${SITE}/pricing`]: '<title>Pricing</title><p>Rs 199 a game</p>',
      [`${SITE}/blog/one`]: '<p>Our first blog</p>',
    });
    const read = await readWebsite(source(), OPTIONS);
    expect(read).toMatchObject({
      status: 'OK',
      read_by: 'PUBLIC_PAGE',
      message: '',
      profile: { name: 'Misfits India', bio: 'Play sports with new people', picture_url: `${SITE}/share.png`, website: `${SITE}/` },
      links: ['https://www.instagram.com/misfits/', 'https://play.google.com/store/apps/details?id=in.misfits'],
    });
    expect(read.metrics).toMatchObject({ pages: 4, rating: 4.5, rating_count: 220, web_score: 100, followers: null });
    expect(read.items.map(({ external_id, title, kind }) => [external_id, title, kind])).toEqual([
      ['/', 'Misfits', 'PAGE'],
      ['/pricing', 'Pricing', 'PAGE'],
      ['/blog/one', '/blog/one', 'PAGE'],
    ]);
    expect(asked()).not.toContain(`${SITE}/team`);
  });

  it('follows the links of its home when it has no sitemap, and leaves out what cannot be read', async () => {
    serve({
      [`${SITE}/`]: '<a href="/about">About</a><a href="/about">Again</a><a href="https://other.in/x">Other</a><a href="/gone">Gone</a><a href="http://">Broken</a><a href="/menu.pdf">Menu</a><a href="/feed">Feed</a>',
      [`${SITE}/about`]: '<p>About us</p>',
      [`${SITE}/feed`]: () => new Response('{}', { headers: { 'content-type': 'application/json' } }),
    });
    const read = await readWebsite(source(), { ...OPTIONS, pages: 10 });
    expect(read.items.map(({ external_id }) => external_id)).toEqual(['/', '/about']);
    expect(read.facts).toMatchObject({ sitemap: false, title: false, https: true });
    expect(read.profile.name).toBe('misfits.in');
    expect(asked().filter((url) => url === `${SITE}/about`)).toHaveLength(1);
    expect(asked()).not.toContain('https://other.in/x');
    expect(asked()).not.toContain(`${SITE}/menu.pdf`);
  });

  it('reads the first two sitemaps a sitemap of its own names, and never another site’s', async () => {
    serve({
      [`${SITE}/`]: HOME,
      [`${SITE}/sitemap.xml`]: sitemap(`${SITE}/a.xml`, 'https://other.in/b.xml', `${SITE}/c.xml?p=1`, `${SITE}/d.xml`),
      [`${SITE}/a.xml`]: sitemap(`${SITE}/events`),
    });
    const read = await readWebsite(source(), { ...OPTIONS, pages: 2 });
    expect(asked()).toEqual(expect.arrayContaining([`${SITE}/a.xml`, `${SITE}/c.xml?p=1`, `${SITE}/events`]));
    expect(asked()).not.toContain('https://other.in/b.xml');
    expect(asked()).not.toContain(`${SITE}/d.xml`);
    expect(read.facts.sitemap).toBe(true);
  });

  it('reads the rest when one of its sitemaps is down', async () => {
    serve({
      [`${SITE}/`]: HOME,
      [`${SITE}/sitemap.xml`]: sitemap(`${SITE}/a.xml`, `${SITE}/events`),
      [`${SITE}/a.xml`]: () => {
        throw new TypeError('fetch failed');
      },
      [`${SITE}/events`]: '<p>Games</p>',
    });
    const read = await readWebsite(source(), OPTIONS);
    expect(read).toMatchObject({ status: 'OK' });
    expect(read.items.map(({ external_id }) => external_id)).toEqual(['/', '/events']);
  });

  it('reads only its home when one page is asked for', async () => {
    serve({ [`${SITE}/`]: HOME, [`${SITE}/sitemap.xml`]: sitemap(`${SITE}/pricing`) });
    const read = await readWebsite(source(), { ...OPTIONS, pages: 1 });
    expect(read.items).toHaveLength(1);
    expect(asked()).not.toContain(`${SITE}/pricing`);
  });

  it('counts its own pages alone, the home page among them', async () => {
    serve({
      [`${SITE}/`]: '<link href="/style.css"><a href="mailto:a@b.in">m</a><a href="tel:+911">t</a><a href="javascript:go()">j</a><a href="https://facebook.com/x">f</a><a href="/">home</a><a href="/about">a</a><a href="/about">again</a><a href="/menu.pdf">p</a><a href="/events?city=lko">e</a>',
    });
    expect((await readWebsite(source(), { ...OPTIONS, pages: 1 })).metrics.pages).toBe(3);
    serve({ [`${SITE}/`]: '<p>One page</p>' });
    expect((await readWebsite(source(), OPTIONS)).metrics.pages).toBe(1);
  });

  it('does not count the sitemaps a sitemap names as pages', async () => {
    serve({ [`${SITE}/`]: HOME, [`${SITE}/sitemap.xml`]: sitemap(`${SITE}/a.xml`, `${SITE}/b.xml`), [`${SITE}/a.xml`]: sitemap(`${SITE}/`, `${SITE}/one`, `${SITE}/one#top`), [`${SITE}/b.xml`]: sitemap(`${SITE}/two`, 'https://other.in/three') });
    expect((await readWebsite(source(), { ...OPTIONS, pages: 1 })).metrics.pages).toBe(3);
  });

  it('does not take a page that only sounds like prices for one', async () => {
    serve({ [`${SITE}/`]: '<a href="/explanation">x</a><a href="/plant-care">y</a><a href="/newsletter">z</a><a href="https://plan.in/plans">w</a>' });
    expect((await readWebsite(source(), OPTIONS)).facts).toMatchObject({ pricing: false, blog: false });
    serve({ [`${SITE}/`]: '<a href="/our-plans">x</a><a href="/success-stories">y</a>' });
    expect((await readWebsite(source(), OPTIONS)).facts).toMatchObject({ pricing: true, blog: true });
  });

  it('is refused when the address it redirects to says no', async () => {
    serve({
      [`${SITE}/`]: () => new Response('', { status: 301, headers: { location: 'https://www.misfits.in/' } }),
      'https://www.misfits.in/robots.txt': 'User-agent: *\nDisallow: /',
      'https://www.misfits.in/': HOME,
    });
    expect(await readWebsite(source(), OPTIONS)).toMatchObject({ status: 'UNREADABLE', items: [] });
    expect(asked()).not.toContain('https://www.misfits.in/');
  });

  it('stops at four hundred links besides the home page', async () => {
    serve({ [`${SITE}/`]: Array.from({ length: 450 }, (_unused, index) => `<a href="/p${index}">x</a>`).join('') });
    expect((await readWebsite(source(), { ...OPTIONS, pages: 1 })).metrics.pages).toBe(401);
  });

  it('leaves out a page its robots.txt refuses', async () => {
    serve({
      [`${SITE}/`]: '<a href="/about">About</a><a href="/faq">FAQ</a>',
      [`${SITE}/robots.txt`]: 'User-agent: *\nDisallow: /about',
      [`${SITE}/about`]: '<p>secret</p>',
      [`${SITE}/faq`]: '<p>faq</p>',
    });
    const read = await readWebsite(source(), OPTIONS);
    expect(read.items.map(({ external_id }) => external_id)).toEqual(['/', '/faq']);
    expect(asked()).not.toContain(`${SITE}/about`);
  });
});

describe('a site that cannot be read', () => {
  it('is UNREADABLE when its robots.txt says no', async () => {
    serve({ [`${SITE}/robots.txt`]: 'User-agent: *\nDisallow: /', [`${SITE}/`]: HOME });
    expect(await readWebsite(source(), OPTIONS)).toMatchObject({ status: 'UNREADABLE', items: [], message: expect.stringContaining('robots.txt') });
  });

  it('is FAILED, with what it answered, when it is no page', async () => {
    serve({});
    expect(await readWebsite(source(), OPTIONS)).toMatchObject({ status: 'FAILED', message: 'The address answered 404 and is not a readable page.' });
    serve({ [`${SITE}/`]: () => new Response('{}', { headers: { 'content-type': 'application/json' } }) });
    expect(await readWebsite(source(), OPTIONS)).toMatchObject({ status: 'FAILED', message: 'The address answered 200 and is not a readable page.' });
    fetchMock.mockReset().mockRejectedValue(new TypeError('fetch failed'));
    expect(await readWebsite(source(), OPTIONS)).toMatchObject({ status: 'FAILED', message: 'The address could not be reached.' });
  });
});

describe('a reference link', () => {
  it('is the one page, read for what it says', async () => {
    const url = `${SITE}/pricing?plan=pro`;
    serve({ [url]: '<title>Plans</title><meta name="description" content="Two plans"><script type="application/ld+json">{"aggregateRating":{"ratingValue":4}}</script><p>Rs 199</p>' });
    const read = await readReference(source({ kind: 'REFERENCE', url }), OPTIONS);
    expect(read).toMatchObject({ status: 'OK', profile: { name: 'Plans' }, metrics: { rating: 4, rating_count: null } });
    expect(read.items).toEqual([expect.objectContaining({ external_id: '/pricing?plan=pro', kind: 'PAGE', url, text: 'Two plans Plans Rs 199', media_type: 'PAGE', published_at: null, hashtags: [] })]);
    expect(asked()).toEqual([`${SITE}/robots.txt`, url]);
  });

  it('is refused or failed the way a site is', async () => {
    serve({ [`${SITE}/robots.txt`]: 'User-agent: *\nDisallow: /' });
    expect(await readReference(source({ url: `${SITE}/x` }), OPTIONS)).toMatchObject({ status: 'UNREADABLE' });
    forgetRobots();
    serve({});
    expect(await readReference(source({ url: `${SITE}/x` }), OPTIONS)).toMatchObject({ status: 'FAILED', message: expect.stringContaining('404') });
  });
});

describe('the checks of a home page', () => {
  it('all pass on a page that has everything', () => {
    const checks = siteChecks(text(HOME), true, [`${SITE}/pricing`, `${SITE}/blog`]);
    expect(Object.values(checks).every(Boolean)).toBe(true);
    expect(webScore(checks)).toBe(100);
  });

  it('all fail on a bare page', () => {
    const checks = siteChecks(text('<p>Hello there</p>', 'http://misfits.in/'), false, ['http://misfits.in/team', 'not an address: pricing']);
    expect(Object.entries(checks).filter(([, passed]) => passed)).toEqual([]);
    expect(webScore(checks)).toBe(0);
  });

  it('take either app store, and a description only a share card carries', () => {
    expect(siteChecks(text('<meta property="og:description" content="x"><a href="https://apps.apple.com/app/id1">'), false, [])).toMatchObject({ description: true, app_links: true });
  });

  it('score by the share that passed, and none for no checks', () => {
    expect(webScore({ a: true, b: false, c: false })).toBe(33);
    expect(webScore({})).toBe(0);
  });
});

describe('the pages of a site', () => {
  it('are its own, each once, without files, sections or other sites', () => {
    const urls = [`${SITE}/`, SITE, `${SITE}/#top`, `${SITE}/a`, `${SITE}/a#b`, `${SITE}/a?c=1`, `${SITE}/logo.PNG`, `${SITE}/sitemap.xml`, 'http://misfits.in/a', 'https://www.misfits.in/a', 'mailto:a@misfits.in', 'javascript:go()', '/relative'];
    expect(ownPages(urls, SITE)).toEqual([`${SITE}/`, `${SITE}/a`, `${SITE}/a?c=1`]);
    expect(ownPages([], SITE)).toEqual([]);
  });

  it('are pages, not files: a file takes nobody’s place', () => {
    const files = ['webmanifest', 'json', 'woff2', 'avif', 'apk', 'rss', 'docx', 'PDF', 'js'].map((ending) => `${SITE}/file.${ending}`);
    const pages = [`${SITE}/index.html`, `${SITE}/old.PHP`, `${SITE}/release/v2.0`, `${SITE}/about`];
    expect(ownPages([...files, ...pages], SITE)).toEqual(pages);
  });

  it('are the same page with and without the slash at the end', () => {
    expect(ownPages([`${SITE}/a/`, `${SITE}/a`, `${SITE}/a/?b=1`, `${SITE}/a?b=1`, SITE, `${SITE}/`], SITE)).toEqual([`${SITE}/a/`, `${SITE}/a/?b=1`, `${SITE}/`]);
  });
});

describe('picking pages', () => {
  it('is not led by a word inside another', () => {
    expect(pickPages([`${SITE}/explanation`, `${SITE}/plans`, `${SITE}/eventually`, `${SITE}/z`], SITE, 2)).toEqual([`${SITE}/plans`, `${SITE}/z`]);
  });

  it('keeps the site’s own, each once, the telling ones first and the short ones before the long', () => {
    const urls = ['/team/long-page', '/team', '/blog', '/pricing', '/pricing', '/', '/a.JPG', 'https://other.in/pricing', 'not an address'].map((path) => (path.startsWith('/') ? SITE + path : path));
    expect(pickPages(urls, SITE, 10)).toEqual([`${SITE}/pricing`, `${SITE}/blog`, `${SITE}/team`, `${SITE}/team/long-page`]);
    expect(pickPages(urls, SITE, 1)).toEqual([`${SITE}/pricing`]);
    expect(pickPages(urls, SITE, 0)).toEqual([]);
  });
});

it('keeps a page as an item, with its query as part of which page it is', () => {
  expect(pageItem(text('<p>Words</p>', `${SITE}/events?city=lko`))).toMatchObject({ external_id: '/events?city=lko', title: '/events', text: 'Words', url: `${SITE}/events?city=lko` });
});
