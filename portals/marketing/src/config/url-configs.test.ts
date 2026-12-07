import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads import.meta.env once at load, so each case imports it afresh,
 *  together with the product-domain store that same module graph reads. */
const build = async (env: { dev: boolean; graphqlUrl?: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.stubEnv('VITE_GRAPHQL_URL', env.graphqlUrl ?? '');
  const { setProductDomains } = await import('@duncit/utils');
  const { urlConfigs } = await import('./url-configs');
  return { urls: urlConfigs, setProductDomains };
};

afterEach(() => vi.unstubAllEnvs());

describe('the sibling consoles Marketing sends people to', () => {
  it('are the local ones in development', async () => {
    const { urls } = await build({ dev: true });
    expect(urls.loyaltyUrl).toBe('http://localhost:2047');
    expect(urls.communicationsUrl).toBe('http://localhost:2035');
    expect(urls.mwebUrl).toBe('http://localhost:2003');
    // Local development has no storefront of its own.
    expect(urls.storeUrl).toBe('https://ecomm.duncit.com');
  });

  it('are the staging ones for a build that talks to the staging API', async () => {
    const { urls } = await build({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urls.loyaltyUrl).toBe('https://staging.loyalty.duncit.com');
    expect(urls.communicationsUrl).toBe('https://staging.communications.duncit.com');
    expect(urls.mwebUrl).toBe('https://staging.mweb.duncit.com');
    expect(urls.storeUrl).toBe('https://staging.ecomm.duncit.com');
  });

  it('are the live ones in production, with no API URL baked in', async () => {
    const { urls } = await build({ dev: false });
    expect(urls.graphqlUrl).toBe('https://server.duncit.com/graphql');
    expect(urls.loyaltyUrl).toBe('https://loyalty.duncit.com');
    expect(urls.communicationsUrl).toBe('https://communications.duncit.com');
    expect(urls.mwebUrl).toBe('https://mweb.duncit.com');
    expect(urls.storeUrl).toBe('https://ecomm.duncit.com');
  });

  it('are never staging because a production host merely contains the word', async () => {
    const { urls } = await build({ dev: false, graphqlUrl: 'https://server.duncit.com/graphql?note=staging.' });
    expect(urls.loyaltyUrl).toBe('https://loyalty.duncit.com');
  });

  it('take mWeb and the store from the Tech portal once it has answered', async () => {
    const { urls, setProductDomains } = await build({ dev: false });
    setProductDomains({ mweb_url: 'https://app.duncit.in/', ecomm_url: 'https://shop.duncit.in' });
    expect(urls.mwebUrl).toBe('https://app.duncit.in');
    expect(urls.storeUrl).toBe('https://shop.duncit.in');
  });
});
