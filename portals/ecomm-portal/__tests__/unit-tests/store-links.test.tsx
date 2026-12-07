import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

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
  vi.doMock('@duncit/ui', () => ({
    PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
    SectionCard: ({ title, children }: { title: string; children: ReactNode }) => (
      <section>
        <h2>{title}</h2>
        {children}
      </section>
    ),
  }));
  const { setProductDomains } = await import('@duncit/utils');
  const { storeUrl, supportUrl } = await import('../../src/runtime');
  const { storeLinks } = await import('../../src/lib/store-links');
  const { default: SupportPage } = await import('../../src/pages/support/SupportPage');
  return { setProductDomains, storeUrl, supportUrl, storeLinks, SupportPage };
};

const LIVE_API = 'https://server.duncit.com/graphql';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock('@duncit/shell');
  vi.doUnmock('@duncit/ui');
});

describe('the store and Support addresses', () => {
  it('are the live ones in production while nothing is loaded', async () => {
    const { storeUrl, supportUrl } = await load({ dev: false, graphqlUrl: LIVE_API });
    expect(storeUrl()).toBe('https://ecomm.duncit.com');
    expect(supportUrl()).toBe('https://support.duncit.com');
  });

  it('are the live ones in local development, which has neither of its own', async () => {
    const { storeUrl, supportUrl } = await load({ dev: true, graphqlUrl: 'http://localhost:2001/graphql' });
    expect(storeUrl()).toBe('https://ecomm.duncit.com');
    expect(supportUrl()).toBe('https://support.duncit.com');
  });

  it('are the staging twins for a build that talks to the staging API', async () => {
    const { storeUrl, supportUrl } = await load({ dev: false, graphqlUrl: 'https://staging.server.duncit.com/graphql' });
    expect(storeUrl()).toBe('https://staging.ecomm.duncit.com');
    expect(supportUrl()).toBe('https://staging.support.duncit.com');
  });

  it('follow the Tech portal once it has answered, without a trailing slash', async () => {
    const { storeUrl, supportUrl, setProductDomains } = await load({ dev: false, graphqlUrl: LIVE_API });
    setProductDomains({ ecomm_url: 'https://shop.duncit.in/', support_url: 'https://help.duncit.in' });
    expect(storeUrl()).toBe('https://shop.duncit.in');
    expect(supportUrl()).toBe('https://help.duncit.in');
  });
});

describe('storeLinks', () => {
  it('builds each storefront route on the address read when the link is built', async () => {
    const { storeLinks, setProductDomains } = await load({ dev: false, graphqlUrl: LIVE_API });
    expect(storeLinks.home()).toBe('https://ecomm.duncit.com');

    setProductDomains({ ecomm_url: 'https://shop.duncit.in' });

    expect(storeLinks.home()).toBe('https://shop.duncit.in');
    expect(storeLinks.deals()).toBe('https://shop.duncit.in/deals');
    expect(storeLinks.product('dog bed')).toBe('https://shop.duncit.in/p/dog%20bed');
    expect(storeLinks.collection('toys&treats')).toBe('https://shop.duncit.in/collections/toys%26treats');
  });
});

describe('SupportPage', () => {
  it('links to the Support console’s store tickets and to the store’s Contact page', async () => {
    const { SupportPage, setProductDomains } = await load({ dev: false, graphqlUrl: LIVE_API });
    setProductDomains({ ecomm_url: 'https://shop.duncit.in', support_url: 'https://help.duncit.in' });

    render(<SupportPage />);

    expect(screen.getByTestId('support-open-console').getAttribute('href')).toBe('https://help.duncit.in/tickets?source=STORE');
    expect(screen.getByTestId('support-open-contact').getAttribute('href')).toBe('https://shop.duncit.in/contact');
    expect(screen.getByTestId('support-open-console').getAttribute('target')).toBe('_blank');
  });
});
