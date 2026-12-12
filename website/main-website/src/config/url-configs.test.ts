import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Every cross-site link on duncit.com goes through this map, so a wrong answer
 * here is how a staging build starts sending people at production. The
 * fallbacks for each environment and the build's own answer are pinned.
 */

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('urlConfigs', () => {
  it('targets local services on a dev server', async () => {
    vi.stubEnv('DEV', true);
    const { urlConfigs } = await import('./url-configs');

    expect(urlConfigs.isDevelopment).toBe(true);
    expect(urlConfigs.graphqlUrl).toBe('http://localhost:2001/graphql');
    expect(urlConfigs.serverUrl).toBe('http://localhost:2001');
    expect(urlConfigs.siteUrl).toBe('http://localhost:2000');
    expect(urlConfigs.mwebUrl).toBe('http://localhost:2003');
  });

  it('targets production for a normal build the server did not answer', async () => {
    vi.stubEnv('DEV', false);
    const { urlConfigs } = await import('./url-configs');

    expect(urlConfigs.isDevelopment).toBe(false);
    expect(urlConfigs.graphqlUrl).toBe('https://server.duncit.com/graphql');
    expect(urlConfigs.serverUrl).toBe('https://server.duncit.com');
    expect(urlConfigs.siteUrl).toBe('https://duncit.com');
    expect(urlConfigs.partnersSiteUrl).toBe('https://partners.duncit.com');
    expect(urlConfigs.adsSiteUrl).toBe('https://ads.duncit.com');
    expect(urlConfigs.earnwithUrl).toBe('https://earnwith.duncit.com');
    expect(urlConfigs.partnersAppUrl).toBe('https://partners-app.duncit.com');
  });

  it('falls back to the staging twins for a staging build, with its own server URL', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PUBLIC_GRAPHQL_URL', 'https://staging.server.duncit.com/graphql');
    vi.stubEnv('PUBLIC_SERVER_URL', 'https://staging.server.duncit.com');
    const { urlConfigs } = await import('./url-configs');

    expect(urlConfigs.graphqlUrl).toBe('https://staging.server.duncit.com/graphql');
    expect(urlConfigs.serverUrl).toBe('https://staging.server.duncit.com');
    expect(urlConfigs.siteUrl).toBe('https://staging.duncit.com');
    expect(urlConfigs.mwebUrl).toBe('https://staging.mweb.duncit.com');
  });

  it('links to the product domains the build fetched from the Tech portal', async () => {
    vi.stubEnv('DEV', false);
    vi.stubGlobal('__DUNCIT_PRODUCT_DOMAINS__', {
      main_site_url: 'https://example.com/',
      mweb_url: 'https://app.example.com',
      partners_site_url: 'https://partners.example.com',
      ads_site_url: 'https://ads.example.com',
      earnwith_url: 'https://earn.example.com',
      partners_app_url: 'https://partners-app.example.com',
    });
    const { urlConfigs } = await import('./url-configs');

    expect(urlConfigs.siteUrl).toBe('https://example.com');
    expect(urlConfigs.mwebUrl).toBe('https://app.example.com');
    expect(urlConfigs.partnersSiteUrl).toBe('https://partners.example.com');
    expect(urlConfigs.adsSiteUrl).toBe('https://ads.example.com');
    expect(urlConfigs.earnwithUrl).toBe('https://earn.example.com');
    expect(urlConfigs.partnersAppUrl).toBe('https://partners-app.example.com');
  });
});
