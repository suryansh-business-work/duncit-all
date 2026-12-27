/** Every storefront address, built in one place. */
export const paths = {
  home: '/',
  shop: '/shop',
  deals: '/deals',
  combos: '/combos',
  combo: (slug: string) => `/combos/${encodeURIComponent(slug)}`,
  breeds: '/breeds',
  petPods: '/pet-pods',
  product: (slug: string) => `/p/${encodeURIComponent(slug)}`,
  category: (slug: string) => `/c/${encodeURIComponent(slug)}`,
  petType: (slug: string) => `/pet/${encodeURIComponent(slug)}`,
  /** A pet's shelf already narrowed to one option of a filter (useShelfFilters reads `f_…`). */
  petShelf: (slug: string, facet: string, option: string) => `/pet/${encodeURIComponent(slug)}?f_${encodeURIComponent(facet)}=${encodeURIComponent(option)}`,
  collection: (slug: string) => `/collections/${encodeURIComponent(slug)}`,
  brand: (slug: string) => `/brand/${encodeURIComponent(slug)}`,
  brands: '/brands',
  search: (q: string) => `/search?q=${encodeURIComponent(q)}`,
  cart: '/cart',
  checkout: '/checkout',
  wishlist: '/wishlist',
  account: '/account',
  orders: '/account/orders',
  order: (orderNo: string) => `/account/orders/${encodeURIComponent(orderNo)}`,
  addresses: '/account/addresses',
  returns: '/account/returns',
  support: '/account/support',
  petProfile: '/account/pet',
  autoship: '/autoship',
  track: '/track',
  guestOrder: (orderNo: string, key: string) =>
    `/track?order=${encodeURIComponent(orderNo)}&key=${encodeURIComponent(key)}`,
  orderSuccess: (paymentDocId: string, key: string) =>
    `/order/success?payment=${encodeURIComponent(paymentDocId)}&key=${encodeURIComponent(key)}`,
  contact: '/contact',
  legal: '/legal',
  howWeOrder: '/how-we-order-products',
  grievance: '/grievance',
  blog: '/blog',
  blogPost: (slug: string) => `/blog/${encodeURIComponent(slug)}`,
  page: (slug: string) => `/pages/${slug}`,
} as const;

/** An operator-authored link: same-site paths route in-app, anything else opens as a link. */
export function isInternalLink(link: string): boolean {
  return link.startsWith('/') && !link.startsWith('//');
}
