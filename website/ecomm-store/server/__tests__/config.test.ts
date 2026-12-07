import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadConfig(env: { GRAPHQL_URL?: string; SITE_URL?: string }) {
  vi.resetModules();
  vi.stubEnv('GRAPHQL_URL', env.GRAPHQL_URL ?? '');
  vi.stubEnv('SITE_URL', env.SITE_URL ?? '');
  const utils = await import('@duncit/utils');
  utils.setProductDomains(null);
  return { siteUrl: (await import('../config')).siteUrl, setProductDomains: utils.setProductDomains };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('siteUrl', () => {
  it('is the production store when nothing names another', async () => {
    const { siteUrl } = await loadConfig({});
    expect(siteUrl()).toBe('https://ecomm.duncit.com');
  });

  it('is the staging store behind the staging API', async () => {
    const { siteUrl } = await loadConfig({ GRAPHQL_URL: 'https://staging.server.duncit.com/graphql' });
    expect(siteUrl()).toBe('https://staging.ecomm.duncit.com');
  });

  it('is the local store behind a local API', async () => {
    const { siteUrl } = await loadConfig({ GRAPHQL_URL: 'http://localhost:2001/graphql' });
    expect(siteUrl()).toBe('http://localhost:2039');
  });

  it('takes SITE_URL over the default, without its trailing slashes', async () => {
    const { siteUrl } = await loadConfig({ SITE_URL: 'https://shop.example.com//' });
    expect(siteUrl()).toBe('https://shop.example.com');
  });

  it('takes the Tech-portal ecomm_url over SITE_URL, read per call', async () => {
    const { siteUrl, setProductDomains } = await loadConfig({ SITE_URL: 'https://shop.example.com' });
    setProductDomains({ ecomm_url: 'https://pets.example.com/' });
    expect(siteUrl()).toBe('https://pets.example.com');
    setProductDomains(null);
    expect(siteUrl()).toBe('https://shop.example.com');
  });
});
