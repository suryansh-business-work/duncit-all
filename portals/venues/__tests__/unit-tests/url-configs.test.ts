import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads import.meta.env once at load, so each case imports it afresh with the product-domain store it reads. */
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
  it('opens a venue’s POS link on the Partners console of the same environment', async () => {
    expect((await load({ dev: true })).urlConfigs.partnersAppUrl).toBe('http://localhost:2005');
    expect((await load({ dev: false })).urlConfigs.partnersAppUrl).toBe('https://partners-app.duncit.com');
    expect((await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' })).urlConfigs.partnersAppUrl).toBe('https://staging.partners-app.duncit.com');
  });

  it('uses the address the Tech portal answered with', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    setProductDomains({ partners_app_url: 'https://partners.duncit.in' });
    expect(urlConfigs.partnersAppUrl).toBe('https://partners.duncit.in');
  });
});
