import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads import.meta.env once at load, so each case imports it afresh,
 *  together with the product-domain store that same module graph reads. */
const load = async (env: { dev: boolean; graphqlUrl?: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.stubEnv('VITE_GRAPHQL_URL', env.graphqlUrl ?? '');
  const { setProductDomains } = await import('@duncit/utils');
  const { urlConfigs } = await import('../../src/config/url-configs');
  return { urlConfigs, setProductDomains };
};

afterEach(() => vi.unstubAllEnvs());

describe('urlConfigs', () => {
  it('points local development at the local server and Marketing console', async () => {
    const { urlConfigs } = await load({ dev: true });
    expect({ ...urlConfigs }).toEqual({ isDevelopment: true, graphqlUrl: 'http://localhost:2001/graphql', marketingUrl: 'http://localhost:2015' });
  });

  it('points a production build at production', async () => {
    const { urlConfigs } = await load({ dev: false });
    expect({ ...urlConfigs }).toEqual({ isDevelopment: false, graphqlUrl: 'https://server.duncit.com/graphql', marketingUrl: 'https://marketing.duncit.com' });
  });

  it('keeps a staging build on the staging Marketing console when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.marketingUrl).toBe('https://staging.marketing.duncit.com');
  });

  it('uses the Marketing address the Tech portal answered with', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    setProductDomains({ marketing_url: 'https://mkt.duncit.in/' });
    expect(urlConfigs.marketingUrl).toBe('https://mkt.duncit.in');
  });
});
