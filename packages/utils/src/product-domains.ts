/**
 * Product domains — the address of every Duncit website, app and console,
 * read at runtime from the server's public `publicDomains` query (Tech →
 * Environment → Product Domains) instead of a VITE_* / PUBLIC_* value baked
 * into each bundle.
 *
 * One store per page: the surface loads it once before it draws links (the
 * portals' mountPortal, mWeb's boot, the pet store's server, a website's
 * build), and every `urlConfigs` getter reads it through `productDomain`. When
 * the server cannot be reached the caller's own fallback wins, and that
 * fallback is environment-aware (`environmentUrl`) so a staging page never
 * links to production.
 */

/**
 * The fields of the server's `PublicDomains` type. Listed here rather than
 * imported from @duncit/gql-types: the native apps also compile this package
 * and do not install gql-types, so the import broke their typecheck.
 */
const DOMAIN_KEYS = [
  'main_site_url',
  'mweb_url',
  'earnwith_url',
  'partners_site_url',
  'partners_app_url',
  'ads_site_url',
  'ads_portal_url',
  'ecomm_url',
  'admin_url',
  'tech_url',
  'marketing_url',
  'finance_url',
  'loyalty_url',
  'support_url',
] as const;

export type ProductDomainKey = (typeof DOMAIN_KEYS)[number];
export type ProductDomains = Partial<Record<ProductDomainKey, string>>;

/** The query every surface sends; plain text so a build script can post it without Apollo. */
export const PUBLIC_DOMAINS_QUERY = `query PublicDomains { publicDomains { ${DOMAIN_KEYS.join(' ')} } }`;

/** How long a surface waits for the server before drawing with its fallbacks. */
export const PRODUCT_DOMAINS_TIMEOUT_MS = 3000;

let current: ProductDomains = {};

/** The address without its trailing slashes, in one linear pass (a `/+$` pattern backtracks: Sonar S8786). */
function withoutTrailingSlash(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
}

function isWebUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

/** Replace the store with the server's answer, keeping only well-formed web addresses. */
export function setProductDomains(domains: Readonly<Record<string, unknown>> | null | undefined): void {
  const next: ProductDomains = {};
  for (const key of DOMAIN_KEYS) {
    const value = domains?.[key];
    if (isWebUrl(value)) next[key] = withoutTrailingSlash(value);
  }
  current = next;
}

/** A copy of what is loaded — what a server hands its page so the browser starts from the same values. */
export function productDomains(): ProductDomains {
  return { ...current };
}

/** One domain, no trailing slash: the loaded value, else the caller's fallback. */
export function productDomain(key: ProductDomainKey, fallback: string): string {
  return current[key] ?? withoutTrailingSlash(fallback);
}

/** Whether a GraphQL endpoint is a staging one (https://staging.server.duncit.com/graphql). */
export const isStagingGraphqlUrl = (graphqlUrl: string) => graphqlUrl.includes('://staging.');

/**
 * A fallback for this environment: the dev address in development, the
 * production address's staging twin when the GraphQL endpoint is a staging
 * one, else the production address itself.
 */
export function environmentUrl(options: { graphqlUrl: string; isDevelopment: boolean; dev: string; prod: string }): string {
  if (options.isDevelopment) return options.dev;
  return isStagingGraphqlUrl(options.graphqlUrl) ? options.prod.replace('://', '://staging.') : options.prod;
}

type FetchLike = (input: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

/**
 * Ask the server for every product domain. Never throws: a timeout, an HTTP
 * error or a GraphQL error is reported with console.warn and answered with
 * null, so the caller draws with its fallbacks instead of failing to start.
 */
export async function fetchProductDomains(
  graphqlUrl: string,
  options: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<ProductDomains | null> {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  try {
    const response = await fetchImpl(graphqlUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: PUBLIC_DOMAINS_QUERY }),
      signal: AbortSignal.timeout(options.timeoutMs ?? PRODUCT_DOMAINS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as { data?: { publicDomains?: Record<string, unknown> | null } };
    const domains = body.data?.publicDomains;
    if (!domains) throw new Error('the answer carried no publicDomains');
    setProductDomains(domains);
    return productDomains();
  } catch (error) {
    console.warn('[product-domains] using built-in addresses; the server did not answer', { graphqlUrl, error: String(error) });
    return null;
  }
}
