import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The URL can still be overridden via
// VITE_GRAPHQL_URL for special setups.
const isDevelopment = import.meta.env.DEV;

const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

/**
 * A sibling surface: its Tech › Product Domains address (loaded before the
 * first render), else this environment's built-in one, following the API this
 * build talks to, so a staging Finance never sends someone to production.
 */
const siblingUrl = (key: 'loyalty_url' | 'mweb_url' | 'admin_url', dev: string, prod: string): string =>
  productDomain(key, environmentUrl({ graphqlUrl, isDevelopment, dev, prod }));

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  /** Duncit Coin, gift cards and referrals moved to the Loyalty console. */
  get loyaltyUrl(): string {
    return siblingUrl('loyalty_url', 'http://localhost:2047', 'https://loyalty.duncit.com');
  },
  /** A rental's pod opens on mWeb. */
  get mwebUrl(): string {
    return siblingUrl('mweb_url', 'http://localhost:2003', 'https://mweb.duncit.com');
  },
  /** A guest's profile is the Admin console's user page. */
  get adminUrl(): string {
    return siblingUrl('admin_url', 'http://localhost:2002', 'https://admin.duncit.com');
  },
};
