import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadEnv(env: { PROD: boolean; VITE_GRAPHQL_URL?: string }) {
  vi.resetModules();
  vi.stubEnv('PROD', env.PROD);
  vi.stubEnv('VITE_GRAPHQL_URL', env.VITE_GRAPHQL_URL ?? '');
  const utils = await import('@duncit/utils');
  utils.setProductDomains(null);
  return { config: await import('../env'), setProductDomains: utils.setProductDomains };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('store env', () => {
  it('uses the local API and the local sites in development', async () => {
    const { config } = await loadEnv({ PROD: false });
    expect(config.GRAPHQL_URL).toBe('http://localhost:2001/graphql');
    expect(config.mwebUrl()).toBe('http://localhost:2003');
    expect(config.signupUrl()).toBe('http://localhost:2003/signup');
    expect(config.mainSiteUrl()).toBe('http://localhost:2000');
    expect(config.earnwithUrl()).toBe('http://localhost:2025');
  });

  it('uses the production API and sites in a production build that was handed no endpoint', async () => {
    const { config } = await loadEnv({ PROD: true, VITE_GRAPHQL_URL: '   ' });
    expect(config.GRAPHQL_URL).toBe('https://server.duncit.com/graphql');
    expect(config.mwebUrl()).toBe('https://mweb.duncit.com');
    expect(config.signupUrl()).toBe('https://mweb.duncit.com/signup');
    expect(config.mainSiteUrl()).toBe('https://duncit.com');
    expect(config.earnwithUrl()).toBe('https://earnwith.duncit.com');
  });

  it('falls back to the staging twins when built against the staging API', async () => {
    const { config } = await loadEnv({ PROD: true, VITE_GRAPHQL_URL: ' https://staging.server.duncit.com/graphql ' });
    expect(config.GRAPHQL_URL).toBe('https://staging.server.duncit.com/graphql');
    expect(config.mwebUrl()).toBe('https://staging.mweb.duncit.com');
    expect(config.mainSiteUrl()).toBe('https://staging.duncit.com');
    expect(config.earnwithUrl()).toBe('https://staging.earnwith.duncit.com');
  });

  it('prefers the Tech-portal domains, read at call time so a later answer lands', async () => {
    const { config, setProductDomains } = await loadEnv({ PROD: true });
    expect(config.earnwithUrl()).toBe('https://earnwith.duncit.com');
    setProductDomains({
      mweb_url: 'https://m.example.com/',
      main_site_url: 'https://www.example.com',
      earnwith_url: 'https://earn.example.com',
    });
    expect(config.mwebUrl()).toBe('https://m.example.com');
    expect(config.signupUrl()).toBe('https://m.example.com/signup');
    expect(config.mainSiteUrl()).toBe('https://www.example.com');
    expect(config.earnwithUrl()).toBe('https://earn.example.com');
  });
});
