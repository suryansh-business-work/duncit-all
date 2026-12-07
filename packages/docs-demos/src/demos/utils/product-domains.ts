import { environmentUrl, productDomain, setProductDomains } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface ProductDomainMock {
  /** What Tech → Product Domains answered for mWeb ('' = the server was not reached). */
  loaded: string;
  /** The GraphQL endpoint the surface talks to: a staging one picks staging fallbacks. */
  graphqlUrl: string;
  isDevelopment: boolean;
}

export const productDomainsDemos: PackageDemo[] = [
  defineDemo<ProductDomainMock>({
    id: 'product-domains',
    title: 'productDomain — a domain from the Tech portal, else this environment\'s default',
    note:
      'Clear loaded (the server was not reached): the link falls back to mWeb\'s production address, or its staging twin when graphqlUrl is a staging one, or localhost in development. Fill loaded and it wins whatever the environment.',
    mock: { loaded: 'https://m.duncit.com', graphqlUrl: 'https://staging.server.duncit.com/graphql', isDevelopment: false },
    compute: ({ loaded, graphqlUrl, isDevelopment }) => {
      setProductDomains(loaded ? { mweb_url: loaded } : null);
      const fallback = environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2003', prod: 'https://mweb.duncit.com' });
      return { fallback, mwebUrl: productDomain('mweb_url', fallback) };
    },
  }),
];
