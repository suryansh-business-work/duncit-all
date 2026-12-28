import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * runtime.ts reads its API URL and import.meta.env once at load, so each case
 * imports the console afresh — with the product-domain store that same module
 * graph reads, and a shell that answers the API URL the case is about.
 */
const load = async (env: { dev: boolean; graphqlUrl: string }) => {
  vi.resetModules();
  vi.stubEnv('DEV', env.dev);
  vi.doMock('@duncit/shell', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
    parseEnvRoles: () => ['ECOMM_STORE_MANAGER'],
    resolvePortalGraphqlUrl: () => env.graphqlUrl,
    createPortalRuntime: () => ({}),
  }));
  const { setProductDomains } = await import('@duncit/utils');
  const { storeUrl } = await import('../../src/runtime');
  const { storeLinks } = await import('../../src/lib/store-links');
  return { setProductDomains, storeUrl, storeLinks };
};

const LIVE_API = 'https://server.duncit.com/graphql';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock('@duncit/shell');
});

describe('the store address', () => {
  it('is the live one in production while nothing is loaded', async () => {
    const { storeUrl } = await load({ dev: false, graphqlUrl: LIVE_API });
    expect(storeUrl()).toBe('https://ecomm.duncit.com');
  });

  it('is the live one in local development, which has no store of its own', async () => {
    const { storeUrl } = await load({ dev: true, graphqlUrl: 'http://localhost:2001/graphql' });
    expect(storeUrl()).toBe('https://ecomm.duncit.com');
  });

  it('is the staging twin for a build that talks to the staging API', async () => {
    const { storeUrl } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(storeUrl()).toBe('https://staging.ecomm.duncit.com');
  });

  it('follows the Tech portal once it has answered, without a trailing slash', async () => {
    const { storeUrl, setProductDomains } = await load({ dev: false, graphqlUrl: LIVE_API });
    setProductDomains({ ecomm_url: 'https://shop.duncit.in/' });
    expect(storeUrl()).toBe('https://shop.duncit.in');
  });
});

describe('storeLinks', () => {
  it('builds each storefront route on the address read when the link is built', async () => {
    const { storeLinks, setProductDomains } = await load({ dev: false, graphqlUrl: LIVE_API });
    expect(storeLinks.home()).toBe('https://ecomm.duncit.com');

    setProductDomains({ ecomm_url: 'https://shop.duncit.in' });

    expect(storeLinks.home()).toBe('https://shop.duncit.in');
    expect(storeLinks.contact()).toBe('https://shop.duncit.in/contact');
    expect(storeLinks.deals()).toBe('https://shop.duncit.in/deals');
    expect(storeLinks.product('dog bed')).toBe('https://shop.duncit.in/p/dog%20bed');
    expect(storeLinks.collection('toys&treats')).toBe('https://shop.duncit.in/collections/toys%26treats');
  });
});
