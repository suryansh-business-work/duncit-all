import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setProductDomains } from '@duncit/utils';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const mocks = vi.hoisted(() => ({
  handler: undefined as ((req: unknown, res: unknown) => void) | undefined,
  sendBody: vi.fn(),
  headFor: vi.fn(),
  renderStorePage: vi.fn(),
  startProductDomainsRefresh: vi.fn(),
  analyticsTags: vi.fn(),
  llmsTxt: vi.fn(),
}));

const SHELL =
  '<html><head><!-- meta:start --><title>Store</title><!-- meta:end --></head><body><div id="root"><!--ssr:start--><p>Loading</p><!--ssr:end--></div></body></html>';

vi.mock('node:http', () => ({
  createServer: (handler: Handler) => {
    mocks.handler = handler as (req: unknown, res: unknown) => void;
    return { listen: () => undefined };
  },
}));

vi.mock('../files', () => ({
  distFile: () => null,
  indexHtml: () => SHELL,
  sendBody: (...args: unknown[]) => mocks.sendBody(...args),
  sendServiceWorker: vi.fn(),
  sendStatic: vi.fn(),
}));

vi.mock('../analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../analytics')>()),
  analyticsTags: () => mocks.analyticsTags(),
}));

vi.mock('../llms', () => ({ llmsTxt: () => mocks.llmsTxt() }));

vi.mock('../pages', () => ({ headFor: (path: string) => mocks.headFor(path) }));
vi.mock('../crawl', () => ({ escapeXml: (value: string) => value, robotsTxt: () => '', sitemapXml: async () => '' }));
vi.mock('../manifest', () => ({ manifestJson: async () => '{}' }));

vi.mock('../ssr', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ssr')>()),
  renderStorePage: (...args: unknown[]) => mocks.renderStorePage(...args),
}));

vi.mock('../domains', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../domains')>()),
  startProductDomainsRefresh: () => mocks.startProductDomainsRefresh(),
}));

const DOMAINS = { mweb_url: 'https://mweb.duncit.com', earnwith_url: 'https://earnwith.duncit.com' };
const SCRIPT = `<script>window.__DUNCIT_PRODUCT_DOMAINS__=${JSON.stringify(DOMAINS)}</script>`;

const head = { meta: { title: 'Kibble', description: 'Dog food', url: 'https://ecomm.duncit.com/p/kibble', siteName: 'Store' }, structured: [], favicon: '' };

async function request(url: string): Promise<{ html: string; status: number }> {
  await import('../main');
  const handler = mocks.handler;
  if (!handler) throw new Error('the server was not created');
  const sent = new Promise<{ html: string; status: number }>((resolve) => {
    mocks.sendBody.mockImplementationOnce((_req, _res, body: string, _type, _cache, _extra, status: number) => resolve({ html: body, status }));
  });
  handler({ method: 'GET', url, headers: {} }, {});
  return sent;
}

afterEach(() => {
  setProductDomains(null);
  mocks.sendBody.mockReset();
  mocks.headFor.mockReset();
  mocks.renderStorePage.mockReset();
  mocks.analyticsTags.mockReset();
});

describe('the HTML server', () => {
  it('starts refreshing the product domains when it boots', async () => {
    await import('../main');
    expect(mocks.startProductDomainsRefresh).toHaveBeenCalledTimes(1);
  });

  it('renders a public page with the loaded domains and writes the same ones into the page for hydration', async () => {
    setProductDomains(DOMAINS);
    mocks.headFor.mockResolvedValue(head);
    mocks.renderStorePage.mockResolvedValue({ html: '<main>Kibble</main>', state: { apollo: {} }, status: 200 });
    const page = await request('/p/kibble');
    expect(mocks.renderStorePage).toHaveBeenCalledWith('/p/kibble', DOMAINS);
    expect(page.status).toBe(200);
    expect(page.html).toContain(`${SCRIPT}\n  </head>`);
    expect(page.html).toContain('<main>Kibble</main>');
  });

  it('writes the analytics tags into every page, rendered or not', async () => {
    mocks.analyticsTags.mockResolvedValue({ ga: 'G-ABC1234567', pixel: '123456789012345' });
    mocks.headFor.mockResolvedValue(null);
    const page = await request('/autoship?tags');
    expect(page.html).toContain('<script>window.__DUNCIT_ANALYTICS__={"ga":"G-ABC1234567","pixel":"123456789012345"}</script>\n  </head>');
  });

  it('serves /llms.txt, and asks to be tried later while the API cannot say', async () => {
    mocks.llmsTxt.mockResolvedValueOnce('# Duncit Pet Store').mockResolvedValueOnce(null);
    expect(await request('/llms.txt')).toEqual({ html: '# Duncit Pet Store', status: undefined });
    expect(await request('/llms.txt')).toEqual({ html: '', status: 503 });
  });

  it('writes the domains into the shell too when the API cannot describe the page', async () => {
    setProductDomains(DOMAINS);
    mocks.headFor.mockResolvedValue(null);
    const page = await request('/cart');
    expect(mocks.renderStorePage).not.toHaveBeenCalled();
    expect(page.html).toContain(SCRIPT);
    expect(page.html).toContain('<p>Loading</p>');
  });

  it('serves a gone page as a 404 without rendering it, still carrying the domains', async () => {
    setProductDomains(DOMAINS);
    mocks.headFor.mockResolvedValue({ ...head, notFound: true });
    const page = await request('/p/gone');
    expect(mocks.renderStorePage).not.toHaveBeenCalled();
    expect(page.status).toBe(404);
    expect(page.html).toContain(SCRIPT);
  });

  it('writes the heading under the loader for a page the server does not render, still carrying the domains', async () => {
    setProductDomains(DOMAINS);
    mocks.headFor.mockResolvedValue(head);
    const page = await request('/account');
    expect(mocks.renderStorePage).not.toHaveBeenCalled();
    expect(page.html).toContain('<h1>Kibble</h1>');
    expect(page.html).toContain(SCRIPT);
  });

  it('answers the plain shell when the page’s head cannot be asked for, or there is no address at all', async () => {
    mocks.headFor.mockRejectedValue(new Error('API down'));
    expect(await request('/p/nothing')).toMatchObject({ status: 200 });
    mocks.headFor.mockResolvedValue(null);
    expect((await request(undefined as never)).html).toContain('Loading');
  });
});
