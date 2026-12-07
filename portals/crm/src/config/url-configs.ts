import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The URL can still be overridden via
// VITE_GRAPHQL_URL for special setups (e.g. Cypress builds
// pass `VITE_GRAPHQL_URL=/graphql` so requests go same-origin and can be
// short-circuited by `cy.intercept()` without a CORS preflight detour).
const isDevelopment = import.meta.env.DEV;

const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  /**
   * Tech portal origin (Tech › Product Domains, else this environment's built-in
   * address: a staging CRM never sends someone to configure production Twilio).
   * Its Environment page opens one integration with `/?section=<CATEGORY>`.
   */
  get techUrl(): string {
    return productDomain('tech_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2009', prod: 'https://tech.duncit.com' }));
  },
};
