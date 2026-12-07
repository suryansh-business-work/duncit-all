/**
 * duncit.com's own address for the HTML server (server/main.ts): the canonical
 * URL every per-request card names.
 *
 * It is the Tech portal's `main_site_url` (Tech → Environment → Product
 * Domains), asked for when the server starts and again every few minutes. A
 * failed refresh keeps the last good answer (`fetchProductDomains` only
 * replaces the store on success), and no request ever waits for it: until the
 * first answer lands, SITE_URL from the image wins, then the environment
 * default (https://staging.duncit.com for a staging server, else
 * https://duncit.com).
 */
import { environmentUrl, fetchProductDomains, productDomain } from '@duncit/utils';

type ServerEnv = Readonly<Record<string, string | undefined>>;

const PRODUCTION_SITE_URL = 'https://duncit.com';

/** How often the server asks again, so a domain changed in the Tech portal reaches the cards without a redeploy. */
export const SITE_URL_REFRESH_MS = 5 * 60 * 1000;

/** The address to use right now; read per request. */
export function currentSiteUrl(env: ServerEnv = process.env): string {
  const fallback =
    env.SITE_URL ||
    environmentUrl({ graphqlUrl: env.GRAPHQL_URL ?? '', isDevelopment: false, dev: PRODUCTION_SITE_URL, prod: PRODUCTION_SITE_URL });
  return productDomain('main_site_url', fallback);
}

/**
 * Ask now and on every interval. Returns the stop function. Without a GraphQL
 * endpoint there is nothing to ask, and the fallbacks stand.
 */
export function keepSiteUrlFresh(env: ServerEnv = process.env, refreshMs = SITE_URL_REFRESH_MS): () => void {
  const graphqlUrl = env.GRAPHQL_URL;
  if (!graphqlUrl) return () => undefined;
  // Never rejects: a failure is logged and the last good answer stays.
  const refresh = () => {
    fetchProductDomains(graphqlUrl);
  };
  refresh();
  const timer = setInterval(refresh, refreshMs);
  timer.unref();
  return () => clearInterval(timer);
}
