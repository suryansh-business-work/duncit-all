import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async (dev: boolean, graphqlUrl = '') => {
  vi.resetModules();
  vi.stubEnv('DEV', dev);
  vi.stubEnv('VITE_GRAPHQL_URL', graphqlUrl);
  return (await import('../../src/config/url-configs')).urlConfigs;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('the consoles a page moved to', () => {
  it('are the local ones in development', async () => {
    expect(await load(true)).toMatchObject({
      uploadsUrl: 'http://localhost:2050',
      analyticsUrl: 'http://localhost:2037',
      communicationsUrl: 'http://localhost:2035',
    });
  });

  it('are the production ones in a production build', async () => {
    expect(await load(false)).toMatchObject({
      environment: 'PRODUCTION',
      uploadsUrl: 'https://uploads.duncit.com',
      analyticsUrl: 'https://analytics.duncit.com',
      communicationsUrl: 'https://communications.duncit.com',
    });
  });

  it('stay on staging in a staging build', async () => {
    expect(await load(false, 'https://staging.server.duncit.com/graphql')).toMatchObject({
      environment: 'STAGING',
      uploadsUrl: 'https://staging.uploads.duncit.com',
      analyticsUrl: 'https://staging.analytics.duncit.com',
      communicationsUrl: 'https://staging.communications.duncit.com',
    });
  });
});
