import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads import.meta.env once at load, so each case imports it afresh,
 *  together with the product-domain store that same module graph reads. */
const load = async (env: { dev: boolean; graphqlUrl?: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.stubEnv('VITE_GRAPHQL_URL', env.graphqlUrl ?? '');
  const { setProductDomains } = await import('@duncit/utils');
  const { urlConfigs } = await import('../url-configs');
  return { urlConfigs, setProductDomains };
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('urlConfigs', () => {
  it('points a production build at the production server and mWeb', async () => {
    const { urlConfigs } = await load({ dev: false });

    expect({ ...urlConfigs }).toEqual({
      isDevelopment: false,
      graphqlUrl: 'https://server.duncit.com/graphql',
      mwebUrl: 'https://mweb.duncit.com',
      uploadsUrl: 'https://uploads.duncit.com',
      techUrl: 'https://tech.duncit.com',
    });
  });

  it('points local development at localhost', async () => {
    const { urlConfigs } = await load({ dev: true });

    expect({ ...urlConfigs }).toEqual({
      isDevelopment: true,
      graphqlUrl: 'http://localhost:2001/graphql',
      mwebUrl: 'http://localhost:2003',
      uploadsUrl: 'http://localhost:2050',
      techUrl: 'http://localhost:2009',
    });
  });

  it('keeps a staging build on staging siblings when nothing is loaded', async () => {
    const { urlConfigs } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });

    expect(urlConfigs.graphqlUrl).toBe('https://staging.server.duncit.com/graphql');
    // Neither link may fall back to production.
    expect(urlConfigs.mwebUrl).toBe('https://staging.mweb.duncit.com');
    expect(urlConfigs.uploadsUrl).toBe('https://staging.uploads.duncit.com');
    expect(urlConfigs.techUrl).toBe('https://staging.tech.duncit.com');
  });

  it('uses the Tech address the Tech portal answered with', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });

    setProductDomains({ tech_url: 'https://tech.duncit.in/' });

    expect(urlConfigs.techUrl).toBe('https://tech.duncit.in');
  });

  it('uses the mWeb address the Tech portal answered with, read when the link is built', async () => {
    const { urlConfigs, setProductDomains } = await load({ dev: false });
    expect(urlConfigs.mwebUrl).toBe('https://mweb.duncit.com');

    setProductDomains({ mweb_url: 'https://app.duncit.in/' });

    expect(urlConfigs.mwebUrl).toBe('https://app.duncit.in');
  });
});
