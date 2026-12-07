import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. Local development points at localhost and
// production builds point at the production server. Override via
// VITE_GRAPHQL_URL when needed (e.g. Cypress e2e builds).
const isDevelopment = import.meta.env.DEV;

const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  /** The Marketing console, where Reel Studio now lives: Tech › Product Domains, else this environment's built-in address. */
  get marketingUrl(): string {
    return productDomain('marketing_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2015', prod: 'https://marketing.duncit.com' }));
  },
};
