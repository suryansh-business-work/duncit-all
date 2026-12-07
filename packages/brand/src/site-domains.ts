/**
 * Where a website's links go: the environment it was built for, the GraphQL
 * endpoint it talks to, and every product domain.
 *
 * The domains come from Tech → Environment → Product Domains, fetched once
 * while the site is built (./product-domains-build) and handed to the site as
 * `__DUNCIT_PRODUCT_DOMAINS__`. Each site's config module passes that value in
 * here; `domain()` then answers with the server's address, or, when the build
 * could not reach the server, with the site's own default for this environment
 * (localhost in dev, the staging twin for a staging build, production
 * otherwise), so a staging page never links to production.
 *
 * Browser-safe: the meeting booking island imports a config module built on
 * this, so nothing here may touch Node.
 */
import { environmentUrl, productDomain, setProductDomains, type ProductDomainKey } from '@duncit/utils';

const LOCAL_GRAPHQL_URL = 'http://localhost:2001/graphql';
const PRODUCTION_GRAPHQL_URL = 'https://server.duncit.com/graphql';

/** The env values a site reads; `import.meta.env` in a site, the build's env in the plugin. */
export interface SiteEnv {
  readonly PUBLIC_IS_DEVELOPMENT?: string;
  readonly PUBLIC_GRAPHQL_URL?: string;
}

/** The GraphQL endpoint: an explicit PUBLIC_GRAPHQL_URL, else the local API in dev, else production. */
export function siteGraphqlUrl(env: SiteEnv, isDevelopment: boolean): string {
  return env.PUBLIC_GRAPHQL_URL || (isDevelopment ? LOCAL_GRAPHQL_URL : PRODUCTION_GRAPHQL_URL);
}

/** Dev server, or a built preview forced onto the dev targets with PUBLIC_IS_DEVELOPMENT. */
export const isSiteDevelopment = (env: SiteEnv, isDevServer: boolean) => isDevServer || env.PUBLIC_IS_DEVELOPMENT === 'true';

/**
 * Load the build's product domains and return the site's environment with a
 * `domain(key, dev, prod)` reader.
 */
export function siteDomains(env: SiteEnv & { readonly DEV: boolean }, built: Readonly<Record<string, unknown>> | undefined) {
  const isDevelopment = isSiteDevelopment(env, env.DEV);
  const graphqlUrl = siteGraphqlUrl(env, isDevelopment);
  setProductDomains(built);
  const domain = (key: ProductDomainKey, dev: string, prod: string) =>
    productDomain(key, environmentUrl({ graphqlUrl, isDevelopment, dev, prod }));
  return { isDevelopment, graphqlUrl, domain };
}
