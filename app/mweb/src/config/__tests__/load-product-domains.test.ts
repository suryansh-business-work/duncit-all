import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchProductDomains = vi.fn();

vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  fetchProductDomains: (...args: unknown[]) => fetchProductDomains(...args),
}));

afterEach(() => {
  fetchProductDomains.mockReset();
  vi.resetModules();
});

describe('load-product-domains', () => {
  it('asks the GraphQL endpoint for the product domains as soon as it is imported', async () => {
    const answer = { mweb_url: 'https://mweb.duncit.com' };
    fetchProductDomains.mockResolvedValue(answer);
    const { productDomainsReady } = await import('../load-product-domains');
    const { urlConfigs } = await import('../url-configs');
    expect(fetchProductDomains).toHaveBeenCalledTimes(1);
    expect(fetchProductDomains).toHaveBeenCalledWith(urlConfigs.graphqlUrl);
    await expect(productDomainsReady).resolves.toEqual(answer);
  });

  it('settles with null instead of rejecting when the server does not answer', async () => {
    fetchProductDomains.mockResolvedValue(null);
    const { productDomainsReady } = await import('../load-product-domains');
    await expect(productDomainsReady).resolves.toBeNull();
  });
});
