import { storeUrl } from '../runtime';

/** Addresses on the storefront this console manages — the same shapes the store routes. */
export const storeLinks = {
  home: (): string => storeUrl(),
  deals: (): string => storeUrl() + '/deals',
  product: (slug: string): string => storeUrl() + '/p/' + encodeURIComponent(slug),
  collection: (slug: string): string => storeUrl() + '/collections/' + encodeURIComponent(slug),
};
