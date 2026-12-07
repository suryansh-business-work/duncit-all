import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The GraphQL URL can still be overridden
// via VITE_GRAPHQL_URL for special setups.
const isDevelopment = import.meta.env.DEV;

const graphqlUrl =
  import.meta.env.VITE_GRAPHQL_URL ||
  (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');
const apiBaseUrl = graphqlUrl.replace(/\/graphql\/?$/, '');

/** This environment's address for a site when the Tech portal has not answered (yet). */
const fallbackUrl = (dev: string, prod: string) => environmentUrl({ graphqlUrl, isDevelopment, dev, prod });

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  apiBaseUrl,
  /**
   * mWeb's own address — Tech → Environment → Product Domains (loaded at boot
   * by loadProductDomains), read on every access so a late answer still lands.
   */
  get appUrl(): string {
    return productDomain('mweb_url', fallbackUrl('http://localhost:2003', 'https://mweb.duncit.com'));
  },
  /** The main website — where the policies a signed-out visitor can read live. */
  get mainSiteUrl(): string {
    return productDomain('main_site_url', fallbackUrl('http://localhost:2000', 'https://duncit.com'));
  },
};
