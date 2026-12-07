import { createPortalRuntime, resolvePortalGraphqlUrl } from '@duncit/shell';
import { environmentUrl, productDomain } from '@duncit/utils';
import { appConfig } from './config/app-config';

/** The API the pet store console reads and writes. */
export const graphqlUrl = resolvePortalGraphqlUrl(import.meta.env);

/** The Apollo client, session, chrome and login page, wired to this console. */
export const runtime = createPortalRuntime(appConfig, graphqlUrl);

/**
 * A Duncit surface's Tech › Product Domains address (loaded before the first
 * render), else the live one, or its staging twin for a build that talks to the
 * staging API. Local development has no store or Support console of its own.
 */
const surfaceUrl = (key: 'ecomm_url' | 'support_url', live: string): string =>
  productDomain(key, environmentUrl({ graphqlUrl, isDevelopment: import.meta.env.DEV, dev: live, prod: live }));

/** The storefront this console manages — for "View on store" links. Read when a link is built. */
export const storeUrl = (): string => surfaceUrl('ecomm_url', 'https://ecomm.duncit.com');

/** The Support console, where the store's shopper tickets land. Read when a link is built. */
export const supportUrl = (): string => surfaceUrl('support_url', 'https://support.duncit.com');
