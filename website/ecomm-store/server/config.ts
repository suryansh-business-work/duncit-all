import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { environmentUrl, productDomain } from '@duncit/utils';

/** Everything the HTML server reads from its environment, with production defaults. */
const envOr = (name: string, fallback: string): string => {
  const value = (process.env[name] ?? '').trim();
  return value === '' ? fallback : value;
};

export const PORT = Number.parseInt(envOr('PORT', '8080'), 10);

export const GRAPHQL_URL = envOr('GRAPHQL_URL', 'https://server.duncit.com/graphql');

/** A URL without the slashes it may end with. */
const withoutTrailingSlashes = (url: string): string => {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
};

/** This environment's store address when neither the Tech portal nor SITE_URL names one. */
const defaultSiteUrl = (): string =>
  environmentUrl({ graphqlUrl: GRAPHQL_URL, isDevelopment: GRAPHQL_URL.includes('://localhost'), dev: 'http://localhost:2039', prod: 'https://ecomm.duncit.com' });

/**
 * The store's own public address, for canonicals, JSON-LD, the sitemap and
 * robots.txt: Tech → Environment → Product Domains (ecomm_url, refreshed by
 * startProductDomainsRefresh), else the SITE_URL env, else this environment's
 * default. Read per request, so a changed domain lands without a restart.
 */
export const siteUrl = (): string => productDomain('ecomm_url', withoutTrailingSlashes(envOr('SITE_URL', defaultSiteUrl())));

/** The built SPA sits beside this bundle: dist-server/main.mjs, so ../dist. */
export const DIST_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

/** How long an answer from the API is reused before asking again. */
export const API_TTL_MS = 60_000;

export const API_TIMEOUT_MS = 5000;
