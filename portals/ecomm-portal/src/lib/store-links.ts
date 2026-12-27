import { storeUrl } from '../runtime';

/** Addresses on the storefront this console manages — the same shapes the store routes. */
export const storeLinks = {
  home: (): string => storeUrl(),
  deals: (): string => storeUrl() + '/deals',
  /** Where a shopper with no order raises a ticket. */
  contact: (): string => storeUrl() + '/contact',
  about: (): string => storeUrl() + '/pages/about',
  combos: (): string => storeUrl() + '/combos',
  breeds: (): string => storeUrl() + '/breeds',
  blog: (): string => storeUrl() + '/blog',
  /** The store wearing an occasion's look, whatever the date. */
  occasion: (theme: string): string => storeUrl() + '/?occasion=' + encodeURIComponent(theme),
  product: (slug: string): string => storeUrl() + '/p/' + encodeURIComponent(slug),
  collection: (slug: string): string => storeUrl() + '/collections/' + encodeURIComponent(slug),
};
