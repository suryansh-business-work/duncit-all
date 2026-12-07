import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { productDomains, setProductDomains } from '@duncit/utils';

import { GRAPHQL_URL } from '../config';
import { PRODUCT_DOMAINS_REFRESH_MS, startProductDomainsRefresh, withProductDomains } from '../domains';

const answer = (publicDomains: Record<string, string> | null, ok = true) => ({
  ok,
  status: ok ? 200 : 503,
  json: async () => ({ data: { publicDomains } }),
});

describe('startProductDomainsRefresh', () => {
  const fetchMock = vi.fn();
  let stop: (() => void) | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setProductDomains(null);
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it('loads the domains at once, refreshes them every five minutes and keeps the last good ones when a refresh fails', async () => {
    fetchMock.mockResolvedValueOnce(answer({ ecomm_url: 'https://ecomm.duncit.com', mweb_url: 'https://mweb.duncit.com' }));
    stop = startProductDomainsRefresh('https://staging.server.duncit.com/graphql');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://staging.server.duncit.com/graphql');
    await vi.waitFor(() => expect(productDomains()).toEqual({ ecomm_url: 'https://ecomm.duncit.com', mweb_url: 'https://mweb.duncit.com' }));

    fetchMock.mockResolvedValueOnce(answer(null, false));
    await vi.advanceTimersByTimeAsync(PRODUCT_DOMAINS_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(productDomains()).toEqual({ ecomm_url: 'https://ecomm.duncit.com', mweb_url: 'https://mweb.duncit.com' });

    fetchMock.mockResolvedValueOnce(answer({ ecomm_url: 'https://pets.example.com' }));
    await vi.advanceTimersByTimeAsync(PRODUCT_DOMAINS_REFRESH_MS);
    expect(productDomains()).toEqual({ ecomm_url: 'https://pets.example.com' });
  });

  it('asks the configured API by default and stops refreshing once stopped', async () => {
    fetchMock.mockResolvedValue(answer({}));
    stop = startProductDomainsRefresh();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(GRAPHQL_URL);
    stop();
    await vi.advanceTimersByTimeAsync(PRODUCT_DOMAINS_REFRESH_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('withProductDomains', () => {
  const page = '<html><head><title>Store</title></head><body></body></html>';

  it('writes the domains into the head for the browser to load before it hydrates', () => {
    const html = withProductDomains(page, { mweb_url: 'https://mweb.duncit.com' });
    expect(html).toBe(
      '<html><head><title>Store</title><script>window.__DUNCIT_PRODUCT_DOMAINS__={"mweb_url":"https://mweb.duncit.com"}</script>\n  </head><body></body></html>',
    );
  });

  it('writes an empty set too, so the browser keeps the fallbacks the server drew with', () => {
    expect(withProductDomains(page, {})).toContain('<script>window.__DUNCIT_PRODUCT_DOMAINS__={}</script>');
  });

  it('cannot be broken out of by a value, and never reads $ patterns from one', () => {
    const html = withProductDomains(page, { mweb_url: "https://x.example.com/$&$'</script><script>bad()" });
    expect(html).not.toContain('</script><script>bad()');
    expect(html).toContain('$&$');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it('leaves a page without a head as it is', () => {
    expect(withProductDomains('<div></div>', { mweb_url: 'https://mweb.duncit.com' })).toBe('<div></div>');
  });
});
