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
  it('points local development at the local server, mWeb and earnwith', async () => {
    const { urlConfigs } = await load({ dev: true });
    expect({ ...urlConfigs }).toEqual({
      isDevelopment: true,
      graphqlUrl: 'http://localhost:2001/graphql',
      mwebUrl: 'http://localhost:2003',
      earnwithUrl: 'http://localhost:2025',
      partnersAppUrl: 'http://localhost:2005',
    });
  });

  it('points a production build at production', async () => {
    const { urlConfigs } = await load({ dev: false });
    expect({ ...urlConfigs }).toEqual({
      isDevelopment: false,
      graphqlUrl: 'https://server.duncit.com/graphql',
      mwebUrl: 'https://mweb.duncit.com',
      earnwithUrl: 'https://earnwith.duncit.com',
      partnersAppUrl: 'https://partners-app.duncit.com',
    });
  });

  it('keeps a staging build on staging sites when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.mwebUrl).toBe('https://staging.mweb.duncit.com');
    expect(urlConfigs.earnwithUrl).toBe('https://staging.earnwith.duncit.com');
    expect(urlConfigs.partnersAppUrl).toBe('https://staging.partners-app.duncit.com');
  });

  it('uses each address the Tech portal answered with', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    setProductDomains({ mweb_url: 'https://app.duncit.in', earnwith_url: 'https://earn.duncit.in/' });
    expect(urlConfigs.mwebUrl).toBe('https://app.duncit.in');
    expect(urlConfigs.earnwithUrl).toBe('https://earn.duncit.in');
  });
});
