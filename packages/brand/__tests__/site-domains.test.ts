import { beforeEach, describe, expect, it } from 'vitest';
import { setProductDomains } from '@duncit/utils';
import { isSiteDevelopment, siteDomains, siteGraphqlUrl } from '../src/site-domains';

beforeEach(() => setProductDomains({}));

describe('siteGraphqlUrl', () => {
  it('prefers an explicit endpoint, then the local API in dev, then production', () => {
    expect(siteGraphqlUrl({ PUBLIC_GRAPHQL_URL: 'https://staging.server.duncit.com/graphql' }, true)).toBe(
      'https://staging.server.duncit.com/graphql',
    );
    expect(siteGraphqlUrl({ PUBLIC_GRAPHQL_URL: '' }, true)).toBe('http://localhost:2001/graphql');
    expect(siteGraphqlUrl({}, false)).toBe('https://server.duncit.com/graphql');
  });
});

describe('isSiteDevelopment', () => {
  it('is true on a dev server, or for a preview forced onto the dev targets', () => {
    expect(isSiteDevelopment({}, true)).toBe(true);
    expect(isSiteDevelopment({ PUBLIC_IS_DEVELOPMENT: 'true' }, false)).toBe(true);
    expect(isSiteDevelopment({ PUBLIC_IS_DEVELOPMENT: 'false' }, false)).toBe(false);
  });
});

describe('siteDomains', () => {
  it('answers with the domains the build fetched, without a trailing slash', () => {
    const { domain, isDevelopment, graphqlUrl } = siteDomains({ DEV: false }, { mweb_url: 'https://app.example.com/' });

    expect(isDevelopment).toBe(false);
    expect(graphqlUrl).toBe('https://server.duncit.com/graphql');
    expect(domain('mweb_url', 'http://localhost:2003', 'https://mweb.duncit.com')).toBe('https://app.example.com');
  });

  it('falls back to production for a production build the server did not answer', () => {
    const { domain } = siteDomains({ DEV: false }, undefined);

    expect(domain('main_site_url', 'http://localhost:2000', 'https://duncit.com')).toBe('https://duncit.com');
  });

  it('falls back to the staging twin for a staging build, never to production', () => {
    const { domain } = siteDomains({ DEV: false, PUBLIC_GRAPHQL_URL: 'https://staging.server.duncit.com/graphql' }, {});

    expect(domain('main_site_url', 'http://localhost:2000', 'https://duncit.com')).toBe('https://staging.duncit.com');
  });

  it('falls back to localhost on a dev server', () => {
    const { domain, isDevelopment, graphqlUrl } = siteDomains({ DEV: true }, {});

    expect(isDevelopment).toBe(true);
    expect(graphqlUrl).toBe('http://localhost:2001/graphql');
    expect(domain('earnwith_url', 'http://localhost:2025', 'https://earnwith.duncit.com')).toBe('http://localhost:2025');
  });

  it('ignores a value that is not a web address', () => {
    const { domain } = siteDomains({ DEV: false }, { ads_site_url: 'javascript:alert(1)' });

    expect(domain('ads_site_url', 'http://localhost:2020', 'https://ads.duncit.com')).toBe('https://ads.duncit.com');
  });
});
