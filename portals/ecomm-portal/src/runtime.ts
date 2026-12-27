import { createPortalRuntime, resolvePortalGraphqlUrl } from '@duncit/shell';
import { environmentUrl, productDomain } from '@duncit/utils';
import { appConfig } from './config/app-config';

/** The API the pet store console reads and writes. */
export const graphqlUrl = resolvePortalGraphqlUrl(import.meta.env);

/** The Apollo client, session, chrome and login page, wired to this console. */
export const runtime = createPortalRuntime(appConfig, graphqlUrl);

const LIVE_STORE = 'https://ecomm.duncit.com';

/**
 * The storefront this console manages — for "View on store" links, read when a
 * link is built. Its Tech › Product Domains address (loaded before the first
 * render), else the live one, or its staging twin for a build that talks to the
 * staging API. Local development has no store of its own.
 */
export const storeUrl = (): string =>
  productDomain('ecomm_url', environmentUrl({ graphqlUrl, isDevelopment: import.meta.env.DEV, dev: LIVE_STORE, prod: LIVE_STORE }));
