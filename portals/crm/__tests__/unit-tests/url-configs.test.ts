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
  it('points local development at the local server and Tech portal', async () => {
    const { urlConfigs } = await load({ dev: true });
    expect({ ...urlConfigs }).toEqual({ isDevelopment: true, graphqlUrl: 'http://localhost:2001/graphql', techUrl: 'http://localhost:2009' });
  });

  it('points a production build at production', async () => {
    const { urlConfigs } = await load({ dev: false });
    expect({ ...urlConfigs }).toEqual({ isDevelopment: false, graphqlUrl: 'https://server.duncit.com/graphql', techUrl: 'https://tech.duncit.com' });
  });

  it('keeps a staging build on the staging Tech portal when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.graphqlUrl).toBe('https://staging.server.duncit.com/graphql');
    expect(urlConfigs.techUrl).toBe('https://staging.tech.duncit.com');
  });

  it('uses the Tech address the Tech portal answered with, without a trailing slash', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    setProductDomains({ tech_url: 'https://tech.duncit.in///' });
    expect(urlConfigs.techUrl).toBe('https://tech.duncit.in');
  });
});
