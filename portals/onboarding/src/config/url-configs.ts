import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The URL can still be overridden via
// VITE_GRAPHQL_URL for special setups.
const isDevelopment = import.meta.env.DEV;

const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

/** A product's Tech › Product Domains address (loaded before the first render), else this environment's built-in one. */
const productUrl = (key: 'mweb_url' | 'earnwith_url' | 'partners_app_url', dev: string, prod: string): string =>
  productDomain(key, environmentUrl({ graphqlUrl, isDevelopment, dev, prod }));

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  get mwebUrl(): string {
    return productUrl('mweb_url', 'http://localhost:2003', 'https://mweb.duncit.com');
  },
  /** Earn with Duncit: where the public meeting-booking page's "Back" link goes. */
  get earnwithUrl(): string {
    return productUrl('earnwith_url', 'http://localhost:2025', 'https://earnwith.duncit.com');
  },
  /** The Partners console: where a venue's own POS link opens. */
  get partnersAppUrl(): string {
    return productUrl('partners_app_url', 'http://localhost:2005', 'https://partners-app.duncit.com');
  },
};
