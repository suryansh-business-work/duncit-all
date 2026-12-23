import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The API URL can still be overridden via
// VITE_GRAPHQL_URL; mWeb's address comes from the Tech portal at runtime.
const isDevelopment = import.meta.env.DEV;

const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  /** mWeb, as set in Tech › Product Domains (loaded before the first render); else this environment's built-in address. */
  get mwebUrl(): string {
    return productDomain('mweb_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2003', prod: 'https://mweb.duncit.com' }));
  },
  /** duncit.com (Tech › Product Domains), where the venue plans are listed; else this environment's built-in address. */
  get mainSiteUrl(): string {
    return productDomain('main_site_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2000', prod: 'https://duncit.com' }));
  },
};
