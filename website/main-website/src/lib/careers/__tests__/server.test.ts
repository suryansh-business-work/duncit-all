/**
 * The careers addresses as the running site server answers them: server/main.ts
 * is started on a free port, against a stand-in GraphQL API and a small built
 * site, and asked over HTTP. The search addresses are asked of the same server.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GET as builtSitemap } from '../../../pages/sitemap.xml';
import { builtPage, hr, job } from './fixtures';

const built = vi.hoisted(() => ({ dir: '' }));

// The server reads `../dist` beside itself; here it reads the small site below.
vi.mock('@duncit/brand/site-server/static-files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/brand/site-server/static-files')>();
  return { ...actual, resolveDistFile: (_dist: string, urlPath: string) => actual.resolveDistFile(built.dir, urlPath) };
});

const SITE = 'https://site.example';
const EMPTY_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>${SITE}/careers</loc></url></urlset>`;

const write = (file: string, body: string) => {
  const target = join(built.dir, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, body);
};

const api = createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    const { query, variables } = JSON.parse(body || '{}') as { query?: string; variables?: { slug?: string } };
    const open = job();
    let data: Record<string, unknown> = {};
    if (query?.includes('query SiteCareerJobs')) data = { publicJobPosts: [open], publicCareerSettings: hr };
    else if (query?.includes('query SiteCareerJob(')) {
      data = { publicJobPost: variables?.slug === open.slug ? open : null, publicJobPosts: [open], publicCareerSettings: hr };
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ data }));
  });
});

const listening = (server: Server) => new Promise<void>((resolve) => (server.listening ? resolve() : server.once('listening', () => resolve())));
const portOf = (server: Server) => (server.address() as AddressInfo).port;

let site: Server;
const get = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${portOf(site)}${path}`, init);

beforeAll(async () => {
  built.dir = mkdtempSync(join(tmpdir(), 'careers-site-'));
  write('careers/index.html', builtPage());
  write('careers/post/index.html', builtPage());
  write('sitemap.xml', EMPTY_SITEMAP);
  write('about/index.html', '<h1>About</h1>');
  write('search/index.html', '<h1>Search everything</h1>');
  write('404.html', '<h1>No such page</h1>');

  api.listen(0);
  await listening(api);
  vi.stubEnv('PORT', '0');
  vi.stubEnv('GRAPHQL_URL', `http://127.0.0.1:${portOf(api)}/graphql`);
  vi.stubEnv('SITE_URL', SITE);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);

  const listen = vi.spyOn(Server.prototype, 'listen');
  await import('../../../../server/main');
  site = listen.mock.contexts.at(-1) as Server;
  listen.mockRestore();
  await listening(site);
});

afterAll(() => {
  site.close();
  api.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(built.dir, { recursive: true, force: true });
});

describe('search on the site server', () => {
  it('serves the one built search page at each search’s own address', async () => {
    const response = await get('/search/board-games');

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Search everything');
  });

  it('moves a typed or spaced search to its slug', async () => {
    for (const path of ['/search?q=Board+Games', '/search/Board%20Games']) {
      const response = await get(path, { redirect: 'manual' });

      expect(response.status).toBe(302);
      expect(response.headers.get('location')).toBe('/search/board-games');
    }
  });
});

describe('careers on the site server', () => {
  it('serves /careers with the live openings already in the page', async () => {
    const response = await get('/careers');
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(html).toContain('QA Tester');
    expect(html).not.toContain('class="skeleton"');
  });

  it('serves one opening with its own heading, meta tags and job data', async () => {
    const html = await (await get('/careers/qa-tester')).text();

    expect(html).toContain(`<link rel="canonical" href="${SITE}/careers/qa-tester"`);
    expect(html).toContain('<meta name="description" content="Break things before members do."');
    expect(html).toContain('"@type":"JobPosting"');
    expect(html).toMatch(/data-page-heading[^>]*>QA Tester</);
  });

  it('answers a HEAD request with the status and no body', async () => {
    const response = await get('/careers/qa-tester', { method: 'HEAD' });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  it.each(['/careers/no-such-job', '/careers/post'])('answers %s with the 404 page', async (path) => {
    const response = await get(path);

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('<h1>No such page</h1>');
  });

  it('leaves every other address to the built site', async () => {
    const response = await get('/about/');

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<h1>About</h1>');
  });

  it('adds the open jobs to the sitemap it serves', async () => {
    const response = await get('/sitemap.xml');
    const xml = await response.text();

    expect(response.headers.get('content-type')).toBe('application/xml');
    expect(xml).toContain(`<loc>${SITE}/careers</loc>`);
    expect(xml).toContain(`<loc>${SITE}/careers/qa-tester</loc></url></urlset>`);
  });

  it('has no sitemap to add to when the build made none', async () => {
    rmSync(join(built.dir, 'sitemap.xml'));

    expect((await get('/sitemap.xml')).status).toBe(404);
    write('sitemap.xml', EMPTY_SITEMAP);
  });
});

describe('the built sitemap', () => {
  it('lists /careers and leaves out the page every job is drawn by', async () => {
    const xml = await (await (builtSitemap as () => Response | Promise<Response>)()).text();

    expect(xml).toMatch(/<loc>[^<]*\/careers\/<\/loc>/);
    expect(xml).not.toContain('/careers/post');
  });
});
