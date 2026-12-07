import { environmentUrl, productDomain } from '@duncit/utils';

// Vite sets `import.meta.env.DEV` automatically: true during `vite dev`,
// false during `vite build`. Local development points at localhost and
// production builds point at the production server. Override via
// VITE_GRAPHQL_URL when needed (e.g. Cypress e2e builds).
const isDevelopment = import.meta.env.DEV;

const fallback = isDevelopment
  ? { graphqlUrl: 'http://localhost:2001/graphql' }
  : { graphqlUrl: 'https://server.duncit.com/graphql' };

const graphqlUrl: string = import.meta.env.VITE_GRAPHQL_URL || fallback.graphqlUrl;

// A staging build only bakes in its API URL, so the app it links to follows
// that: a staging Marketing must never preview a look on production mWeb.
const isStagingApi = graphqlUrl.includes('://staging.');

/** A sibling console, following the API this build talks to: a staging Marketing never sends anyone to production. */
const consoleUrl = (key: string, devPort: number): string => {
  if (isDevelopment) return `http://localhost:${devPort}`;
  return isStagingApi ? `https://staging.${key}.duncit.com` : `https://${key}.duncit.com`;
};

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  /** Coupons moved to the Loyalty console. */
  loyaltyUrl: consoleUrl('loyalty', 2047),
  /** Mail Preferences moved to the Communications console. */
  communicationsUrl: consoleUrl('communications', 2035),
  /** The member web app — where Occasions previews a look (`/?occasion=<key>`): Tech › Product Domains, else this environment's built-in address. */
  get mwebUrl(): string {
    return productDomain('mweb_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'http://localhost:2003', prod: 'https://mweb.duncit.com' }));
  },
  /**
   * The ecomm storefront — where the Ecomm Store tab previews its looks: Tech › Product Domains, else the
   * live store (local development has no store of its own) or, for a staging build, its staging twin.
   */
  get storeUrl(): string {
    return productDomain('ecomm_url', environmentUrl({ graphqlUrl, isDevelopment, dev: 'https://ecomm.duncit.com', prod: 'https://ecomm.duncit.com' }));
  },
};
