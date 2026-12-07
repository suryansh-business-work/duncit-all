import { fetchProductDomains, setProductDomains, type ProductDomains } from '@duncit/utils';

import { PRODUCT_DOMAINS_GLOBAL } from './ssr-contract';

export type ProductDomainsWindow = { [PRODUCT_DOMAINS_GLOBAL]?: ProductDomains };

/**
 * Load the product domains before the first render. The HTML server writes the
 * ones it rendered with into the page, so taking those (even an empty set,
 * when the server could not reach the API and drew every link from its
 * fallbacks) keeps the hydrating render identical to the server's. A page the
 * server did not write (local `vite dev`) asks the API itself, without waiting.
 */
export function bootProductDomains(win: ProductDomainsWindow, graphqlUrl: string): void {
  const injected = win[PRODUCT_DOMAINS_GLOBAL];
  if (injected) {
    setProductDomains(injected);
    return;
  }
  // Never rejects: a failure is logged and the fallbacks stay.
  fetchProductDomains(graphqlUrl);
}
