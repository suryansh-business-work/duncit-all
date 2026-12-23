import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
});

/** The module read afresh, since it decides its URLs once at load time, with
 *  the product-domain store that same module graph reads. */
const load = async (env: { dev: boolean; graphqlUrl?: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.stubEnv('VITE_GRAPHQL_URL', env.graphqlUrl ?? '');
  const { setProductDomains } = await import('@duncit/utils');
  const { urlConfigs } = await import('./url-configs');
  return { urlConfigs, setProductDomains };
};

describe('urlConfigs', () => {
  it('points a dev server at the local graphql server and mWeb', async () => {
    const { urlConfigs } = await load({ dev: true });
    expect({ ...urlConfigs }).toEqual({
      isDevelopment: true,
      graphqlUrl: 'http://localhost:2001/graphql',
      mwebUrl: 'http://localhost:2003',
      mainSiteUrl: 'http://localhost:2000',
    });
  });

  it('points a production build at the production graphql server and mWeb', async () => {
    const { urlConfigs } = await load({ dev: false });
    expect({ ...urlConfigs }).toEqual({
      isDevelopment: false,
      graphqlUrl: 'https://server.duncit.com/graphql',
      mwebUrl: 'https://mweb.duncit.com',
      mainSiteUrl: 'https://duncit.com',
    });
  });

  it('keeps a staging build on staging mWeb when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.graphqlUrl).toBe('https://staging.server.duncit.com/graphql');
    expect(urlConfigs.mwebUrl).toBe('https://staging.mweb.duncit.com');
    expect(urlConfigs.mainSiteUrl).toBe('https://staging.duncit.com');
  });

  it('uses the mWeb address the Tech portal answered with, read when the link is built', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    setProductDomains({ mweb_url: 'https://app.duncit.in/' });
    expect(urlConfigs.mwebUrl).toBe('https://app.duncit.in');
    setProductDomains({ main_site_url: 'https://www.duncit.in/' });
    expect(urlConfigs.mainSiteUrl).toBe('https://www.duncit.in');
  });
});
