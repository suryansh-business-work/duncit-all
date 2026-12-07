import { afterEach, describe, expect, it, vi } from 'vitest';
import { productDomains, setProductDomains } from '@duncit/utils';

import { render } from '../entry-server';

const preloadPage = vi.fn();

vi.mock('../app/App', () => ({ App: () => null }));
vi.mock('../app/apolloClient', () => ({ createStoreClient: () => ({ extract: () => ({}) }) }));
vi.mock('../app/router', () => ({
  NOT_FOUND_ROUTE_ID: 'not-found',
  storeRoutes: [{ id: 'home', path: '/' }],
  preloadPage: (path: string) => preloadPage(path),
}));

afterEach(() => {
  setProductDomains(null);
  preloadPage.mockReset();
});

describe('render', () => {
  it('loads the domains the HTML server hands it before anything is drawn', async () => {
    preloadPage.mockRejectedValue(new Error('stop after the domains'));
    const domains = { mweb_url: 'https://mweb.duncit.com', earnwith_url: 'https://earnwith.duncit.com' };
    await expect(render({ url: '/p/kibble', graphqlUrl: 'https://server.duncit.com/graphql', domains })).rejects.toThrow('stop after the domains');
    expect(preloadPage).toHaveBeenCalledWith('/p/kibble');
    expect(productDomains()).toEqual(domains);
  });

  it('draws with the fallbacks when it is handed no domains', async () => {
    setProductDomains({ mweb_url: 'https://stale.example.com' });
    preloadPage.mockRejectedValue(new Error('stop after the domains'));
    await expect(render({ url: '/', graphqlUrl: 'https://server.duncit.com/graphql' })).rejects.toThrow('stop after the domains');
    expect(productDomains()).toEqual({});
  });
});
