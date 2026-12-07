import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads its API URL and import.meta.env once at load, so each case
 *  imports it afresh, together with the product-domain store that same module
 *  graph reads. */
const load = async (env: { dev: boolean; graphqlUrl: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.doMock('@duncit/shell', () => ({ resolvePortalGraphqlUrl: () => env.graphqlUrl }));
  const { setProductDomains } = await import('@duncit/utils');
  const { urlConfigs } = await import('./url-configs');
  return { urlConfigs, setProductDomains };
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock('@duncit/shell');
});

describe('urlConfigs', () => {
  it('points local development at the local Finance console and mWeb', async () => {
    const { urlConfigs } = await load({ dev: true, graphqlUrl: 'http://localhost:2001/graphql' });
    expect({ ...urlConfigs }).toEqual({ graphqlUrl: 'http://localhost:2001/graphql', financeUrl: 'http://localhost:2008', mwebUrl: 'http://localhost:2003' });
  });

  it('points a production build at production', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://server.duncit.com/graphql' });
    expect(urlConfigs.financeUrl).toBe('https://finance.duncit.com');
    expect(urlConfigs.mwebUrl).toBe('https://mweb.duncit.com');
  });

  it('keeps a staging build on staging siblings when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.financeUrl).toBe('https://staging.finance.duncit.com');
    expect(urlConfigs.mwebUrl).toBe('https://staging.mweb.duncit.com');
  });

  it('uses each address the Tech portal answered with', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false, graphqlUrl: 'https://server.duncit.com/graphql' });
    setProductDomains({ finance_url: 'https://finance.duncit.in/', mweb_url: 'https://app.duncit.in' });
    expect(urlConfigs.financeUrl).toBe('https://finance.duncit.in');
    expect(urlConfigs.mwebUrl).toBe('https://app.duncit.in');
  });
});
