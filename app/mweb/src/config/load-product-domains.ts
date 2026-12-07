import { fetchProductDomains } from '@duncit/utils';
import { urlConfigs } from './url-configs';

/**
 * Load every product domain (Tech → Environment → Product Domains) into the
 * shared store that `urlConfigs.appUrl` / `mainSiteUrl` read. main.tsx imports
 * this module for its side effect: the request starts at boot and is never
 * awaited, so first paint does not wait on it, and a failure leaves the
 * environment-aware fallbacks in place (fetchProductDomains never throws).
 */
export const productDomainsReady = fetchProductDomains(urlConfigs.graphqlUrl);
