import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. This means local development always points at
// localhost and production builds always point at the production server,
// without needing a per-app .env file. The API URL can still be overridden via
// VITE_GRAPHQL_URL for special setups; product domains come from the Tech
// portal at runtime (see `mwebUrl`).
const isDevelopment = import.meta.env.DEV;

const graphqlUrl = import.meta.env.VITE_GRAPHQL_URL || (isDevelopment ? 'http://localhost:2001/graphql' : 'https://server.duncit.com/graphql');

/**
 * The Uploads console, where Upload Settings now live. A staging build bakes
 * in only its API URL, so the sibling console follows it: a staging Admin must
 * never send someone to production.
 */
function siblingUploadsUrl(): string {
  if (isDevelopment) return 'http://localhost:2050';
  return graphqlUrl.includes('://staging.') ? 'https://staging.uploads.duncit.com' : 'https://uploads.duncit.com';
}

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  /** mWeb, as set in Tech › Product Domains (loaded before the first render); else this environment's built-in address. */
  get mwebUrl(): string {
    return productDomain('mweb_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2003', prod: 'https://mweb.duncit.com' }));
  },
  uploadsUrl: siblingUploadsUrl(),
  /** The Tech console (builds, releases and store listings), as set in Tech › Product Domains; else this environment's own. */
  get techUrl(): string {
    return productDomain('tech_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2009', prod: 'https://tech.duncit.com' }));
  },
};
