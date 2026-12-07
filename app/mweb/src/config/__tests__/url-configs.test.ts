import { afterEach, describe, expect, it, vi } from 'vitest';

// Every case re-imports the @duncit/utils barrel after vi.resetModules, which is slow under coverage instrumentation.
vi.setConfig({ testTimeout: 30_000 });

async function loadConfig(env: { DEV: boolean; VITE_GRAPHQL_URL?: string }) {
  vi.resetModules();
  vi.stubEnv('DEV', env.DEV);
  vi.stubEnv('VITE_GRAPHQL_URL', env.VITE_GRAPHQL_URL ?? '');
  const utils = await import('@duncit/utils');
  utils.setProductDomains(null);
  const { urlConfigs } = await import('../url-configs');
  return { urlConfigs, setProductDomains: utils.setProductDomains };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('urlConfigs', () => {
  it('points at localhost in development when nothing is loaded', async () => {
    const { urlConfigs } = await loadConfig({ DEV: true });
    expect(urlConfigs.isDevelopment).toBe(true);
    expect(urlConfigs.graphqlUrl).toBe('http://localhost:2001/graphql');
    expect(urlConfigs.apiBaseUrl).toBe('http://localhost:2001');
    expect(urlConfigs.appUrl).toBe('http://localhost:2003');
    expect(urlConfigs.mainSiteUrl).toBe('http://localhost:2000');
  });

  it('points at production in a production build when nothing is loaded', async () => {
    const { urlConfigs } = await loadConfig({ DEV: false });
    expect(urlConfigs.graphqlUrl).toBe('https://server.duncit.com/graphql');
    expect(urlConfigs.appUrl).toBe('https://mweb.duncit.com');
    expect(urlConfigs.mainSiteUrl).toBe('https://duncit.com');
  });

  it('falls back to the staging twins when the GraphQL endpoint is a staging one', async () => {
    const { urlConfigs } = await loadConfig({ DEV: false, VITE_GRAPHQL_URL: 'https://staging.server.duncit.com/graphql' });
    expect(urlConfigs.apiBaseUrl).toBe('https://staging.server.duncit.com');
    expect(urlConfigs.appUrl).toBe('https://staging.mweb.duncit.com');
    expect(urlConfigs.mainSiteUrl).toBe('https://staging.duncit.com');
  });

  it('reads the Tech-portal domains on every access, so a late answer still lands', async () => {
    const { urlConfigs, setProductDomains } = await loadConfig({ DEV: false });
    expect(urlConfigs.mainSiteUrl).toBe('https://duncit.com');
    setProductDomains({ mweb_url: 'https://app.example.com/', main_site_url: 'https://www.example.com' });
    expect(urlConfigs.appUrl).toBe('https://app.example.com');
    expect(urlConfigs.mainSiteUrl).toBe('https://www.example.com');
  });
});
