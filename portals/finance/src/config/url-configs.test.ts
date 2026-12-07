import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads import.meta.env once at load, so each case imports it afresh,
 *  together with the product-domain store that same module graph reads. */
const load = async (env: { dev: boolean; graphqlUrl?: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.stubEnv('VITE_GRAPHQL_URL', env.graphqlUrl ?? '');
  const { setProductDomains } = await import('@duncit/utils');
  const { urlConfigs } = await import('./url-configs');
  return { urlConfigs, setProductDomains };
};

afterEach(() => vi.unstubAllEnvs());

describe('urlConfigs', () => {
  it('points local development at the local server and consoles', async () => {
    const { urlConfigs } = await load({ dev: true });
    expect({ ...urlConfigs }).toEqual({
      isDevelopment: true,
      graphqlUrl: 'http://localhost:2001/graphql',
      loyaltyUrl: 'http://localhost:2047',
      mwebUrl: 'http://localhost:2003',
      adminUrl: 'http://localhost:2002',
    });
  });

  it('points a production build at production', async () => {
    const { urlConfigs } = await load({ dev: false });
    expect({ ...urlConfigs }).toEqual({
      isDevelopment: false,
      graphqlUrl: 'https://server.duncit.com/graphql',
      loyaltyUrl: 'https://loyalty.duncit.com',
      mwebUrl: 'https://mweb.duncit.com',
      adminUrl: 'https://admin.duncit.com',
    });
  });

  it('keeps a staging build on staging siblings when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.loyaltyUrl).toBe('https://staging.loyalty.duncit.com');
    expect(urlConfigs.mwebUrl).toBe('https://staging.mweb.duncit.com');
    expect(urlConfigs.adminUrl).toBe('https://staging.admin.duncit.com');
  });

  it('uses each address the Tech portal answered with, and the built-in one for any it left out', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    setProductDomains({ loyalty_url: 'https://loyalty.duncit.in', admin_url: 'https://admin.duncit.in/' });
    expect(urlConfigs.loyaltyUrl).toBe('https://loyalty.duncit.in');
    expect(urlConfigs.adminUrl).toBe('https://admin.duncit.in');
    expect(urlConfigs.mwebUrl).toBe('https://mweb.duncit.com');
  });
});
