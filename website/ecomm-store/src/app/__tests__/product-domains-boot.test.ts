import { afterEach, describe, expect, it, vi } from 'vitest';
import { productDomains, setProductDomains } from '@duncit/utils';

import { bootProductDomains } from '../product-domains-boot';
import { PRODUCT_DOMAINS_GLOBAL } from '../ssr-contract';

const fetchProductDomains = vi.fn();

vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  fetchProductDomains: (...args: unknown[]) => fetchProductDomains(...args),
}));

const GRAPHQL = 'https://server.duncit.com/graphql';

afterEach(() => {
  fetchProductDomains.mockReset();
  setProductDomains(null);
});

describe('bootProductDomains', () => {
  it('loads the domains the server rendered with and does not ask the API again', () => {
    bootProductDomains({ [PRODUCT_DOMAINS_GLOBAL]: { mweb_url: 'https://mweb.duncit.com', ecomm_url: 'https://ecomm.duncit.com' } }, GRAPHQL);
    expect(productDomains()).toEqual({ mweb_url: 'https://mweb.duncit.com', ecomm_url: 'https://ecomm.duncit.com' });
    expect(fetchProductDomains).not.toHaveBeenCalled();
  });

  it('keeps an empty set from the server, so the browser uses the same fallbacks the server drew with', () => {
    setProductDomains({ mweb_url: 'https://stale.example.com' });
    bootProductDomains({ [PRODUCT_DOMAINS_GLOBAL]: {} }, GRAPHQL);
    expect(productDomains()).toEqual({});
    expect(fetchProductDomains).not.toHaveBeenCalled();
  });

  it('asks the API itself when no server wrote the page', () => {
    fetchProductDomains.mockResolvedValue(null);
    bootProductDomains({}, GRAPHQL);
    expect(fetchProductDomains).toHaveBeenCalledWith(GRAPHQL);
    expect(productDomains()).toEqual({});
  });
});
