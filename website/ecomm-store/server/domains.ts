import { fetchProductDomains, type ProductDomains } from '@duncit/utils';

import { PRODUCT_DOMAINS_GLOBAL, serializeForScript } from '../src/app/ssr-contract';
import { GRAPHQL_URL } from './config';

/** How often the HTML server asks the API for the product domains again. */
export const PRODUCT_DOMAINS_REFRESH_MS = 5 * 60_000;

/**
 * Load the product domains (Tech → Environment → Product Domains) now and
 * every five minutes after. Never awaited by a request: until the first answer
 * lands, pages draw with the environment fallbacks, and a failed refresh keeps
 * the last good values (fetchProductDomains only replaces the store on a good
 * answer, and never rejects). Returns the function that stops the refresh.
 */
export function startProductDomainsRefresh(graphqlUrl: string = GRAPHQL_URL): () => void {
  const refresh = () => {
    fetchProductDomains(graphqlUrl);
  };
  refresh();
  const timer = setInterval(refresh, PRODUCT_DOMAINS_REFRESH_MS);
  // The refresh alone must not keep the process alive.
  timer.unref();
  return () => clearInterval(timer);
}

/**
 * The page with the domains it is rendered with written into its head, so the
 * browser loads the same ones before it hydrates (src/app/product-domains-boot.ts)
 * and draws the same links. The JSON is escaped so no value can close the tag.
 */
export function withProductDomains(html: string, domains: ProductDomains): string {
  const script = `<script>window.${PRODUCT_DOMAINS_GLOBAL}=${serializeForScript(domains)}</script>`;
  // A function, so a `$` in a value is never read as a replacement pattern.
  return html.replace('</head>', () => `${script}\n  </head>`);
}
