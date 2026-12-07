import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PRODUCT_DOMAINS_TIMEOUT_MS,
  PUBLIC_DOMAINS_QUERY,
  environmentUrl,
  fetchProductDomains,
  isStagingGraphqlUrl,
  productDomain,
  productDomains,
  setProductDomains,
} from '../src/product-domains';

const GRAPHQL = 'https://staging.server.duncit.com/graphql';
const answer = (body: unknown, init: { ok?: boolean; status?: number } = {}) =>
  vi.fn().mockResolvedValue({ ok: init.ok ?? true, status: init.status ?? 200, json: async () => body });

beforeEach(() => setProductDomains(null));
afterEach(() => vi.restoreAllMocks());

describe('setProductDomains / productDomain', () => {
  it('starts empty, so every read takes the fallback without its trailing slash', () => {
    expect(productDomains()).toEqual({});
    expect(productDomain('mweb_url', 'https://mweb.duncit.com/')).toBe('https://mweb.duncit.com');
  });

  it('keeps well-formed web addresses, trimmed, and drops everything else', () => {
    setProductDomains({
      mweb_url: 'https://staging.mweb.duncit.com/',
      earnwith_url: 'http://localhost:2025',
      admin_url: 'ftp://admin.duncit.com',
      tech_url: 'not a url',
      finance_url: 42,
      unknown_url: 'https://elsewhere.example',
    });
    expect(productDomains()).toEqual({ mweb_url: 'https://staging.mweb.duncit.com', earnwith_url: 'http://localhost:2025' });
    expect(productDomain('mweb_url', 'https://mweb.duncit.com')).toBe('https://staging.mweb.duncit.com');
    expect(productDomain('admin_url', 'https://admin.duncit.com')).toBe('https://admin.duncit.com');
  });

  it('replaces, not merges: a later answer without a key forgets it', () => {
    setProductDomains({ mweb_url: 'https://a.example' });
    setProductDomains({ admin_url: 'https://b.example' });
    expect(productDomains()).toEqual({ admin_url: 'https://b.example' });
  });

  it('hands out a copy, so a caller cannot change the store', () => {
    setProductDomains({ mweb_url: 'https://a.example' });
    const copy = productDomains();
    copy.mweb_url = 'https://changed.example';
    expect(productDomain('mweb_url', '')).toBe('https://a.example');
  });
});

describe('environment fallbacks', () => {
  it('tells a staging GraphQL endpoint from a production one', () => {
    expect(isStagingGraphqlUrl(GRAPHQL)).toBe(true);
    expect(isStagingGraphqlUrl('https://server.duncit.com/graphql')).toBe(false);
  });

  it('answers the dev address in development, the staging twin on staging, else production', () => {
    const urls = { dev: 'http://localhost:2003', prod: 'https://mweb.duncit.com' };
    expect(environmentUrl({ ...urls, graphqlUrl: GRAPHQL, isDevelopment: true })).toBe('http://localhost:2003');
    expect(environmentUrl({ ...urls, graphqlUrl: GRAPHQL, isDevelopment: false })).toBe('https://staging.mweb.duncit.com');
    expect(environmentUrl({ ...urls, graphqlUrl: 'https://server.duncit.com/graphql', isDevelopment: false })).toBe(
      'https://mweb.duncit.com',
    );
  });
});

describe('fetchProductDomains', () => {
  it('posts the query, loads the answer into the store and returns it', async () => {
    const fetchImpl = answer({ data: { publicDomains: { mweb_url: 'https://staging.mweb.duncit.com', earnwith_url: 'bad' } } });
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const result = await fetchProductDomains(GRAPHQL, { fetchImpl });
    expect(result).toEqual({ mweb_url: 'https://staging.mweb.duncit.com' });
    expect(productDomain('mweb_url', 'x')).toBe('https://staging.mweb.duncit.com');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(GRAPHQL);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ query: PUBLIC_DOMAINS_QUERY });
    expect(PUBLIC_DOMAINS_QUERY).toContain('publicDomains { main_site_url mweb_url');
    expect(timeout).toHaveBeenCalledWith(PRODUCT_DOMAINS_TIMEOUT_MS);
  });

  it('honours a custom timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await fetchProductDomains(GRAPHQL, { fetchImpl: answer({ data: { publicDomains: {} } }), timeoutMs: 500 });
    expect(timeout).toHaveBeenCalledWith(500);
  });

  it('uses the global fetch when none is given', async () => {
    const globalFetch = answer({ data: { publicDomains: { admin_url: 'https://admin.duncit.com' } } });
    vi.stubGlobal('fetch', globalFetch);
    await expect(fetchProductDomains(GRAPHQL)).resolves.toEqual({ admin_url: 'https://admin.duncit.com' });
    expect(globalFetch).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it.each([
    ['an HTTP error', () => answer({}, { ok: false, status: 502 }), 'HTTP 502'],
    ['an answer without data', () => answer({ errors: [{ message: 'boom' }] }), 'no publicDomains'],
    ['a null publicDomains', () => answer({ data: { publicDomains: null } }), 'no publicDomains'],
    ['a network failure', () => vi.fn().mockRejectedValue(new Error('fetch failed')), 'fetch failed'],
  ])('answers null, warns and keeps the store on %s', async (_label, makeFetch, reason) => {
    const fetchImpl = makeFetch();
    setProductDomains({ mweb_url: 'https://kept.example' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(fetchProductDomains(GRAPHQL, { fetchImpl })).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith('[product-domains] using built-in addresses; the server did not answer', {
      graphqlUrl: GRAPHQL,
      error: expect.stringContaining(reason),
    });
    expect(productDomains()).toEqual({ mweb_url: 'https://kept.example' });
  });
});
