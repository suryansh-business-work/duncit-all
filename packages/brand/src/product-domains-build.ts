/**
 * Product domains for a website BUILD: the Vite plugin each Astro site lists
 * in astro.config.mjs.
 *
 * The websites are static and their links matter for SEO, so the addresses
 * from Tech → Environment → Product Domains are fetched once while the site is
 * built and written into the HTML, instead of being passed in as
 * PUBLIC_*_URL build args. The plugin asks the same GraphQL endpoint the site
 * itself talks to and hands the answer to every module (server render and
 * browser islands alike) as the compile-time constant
 * `__DUNCIT_PRODUCT_DOMAINS__`; the site's config module loads it with
 * `setProductDomains` and reads each address through `productDomain`.
 *
 * A server that cannot be reached never fails the build:
 * `fetchProductDomains` warns, the constant is `{}`, and each site's own
 * environment-aware fallbacks apply.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { fetchProductDomains, type ProductDomains } from '@duncit/utils';
import { isSiteDevelopment, siteGraphqlUrl } from './site-domains';

/** The compile-time constant the sites read; declared in each site's env.d.ts. */
export const PRODUCT_DOMAINS_DEFINE = '__DUNCIT_PRODUCT_DOMAINS__';

type BuildEnv = Readonly<Record<string, string | undefined>>;

function readEnvFile(path: string): BuildEnv {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}

/**
 * The environment a build sees, in Vite's order: `.env`, `.env.local`,
 * `.env.<mode>`, `.env.<mode>.local`, then the process environment (a Docker
 * build arg) over all of them.
 */
export function buildEnv(envDir: string, mode: string, processEnv: BuildEnv = process.env): BuildEnv {
  const files = ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`];
  return Object.assign({}, ...files.map((file) => readEnvFile(join(envDir, file))), processEnv);
}

interface ViteUserConfig {
  root?: string;
  envDir?: string | false;
}

interface ViteConfigEnv {
  mode: string;
  command: 'build' | 'serve';
}

interface ProductDomainsPluginOptions {
  fetchDomains?: (graphqlUrl: string) => Promise<ProductDomains | null>;
  processEnv?: BuildEnv;
}

/**
 * The Vite plugin. Astro starts several Vite instances per build (server
 * render, browser bundle), so each endpoint is asked once and the answer is
 * shared between them.
 */
export function productDomainsPlugin(options: ProductDomainsPluginOptions = {}) {
  const fetchDomains = options.fetchDomains ?? fetchProductDomains;
  const answers = new Map<string, Promise<ProductDomains | null>>();
  const answerFor = (graphqlUrl: string) => {
    const known = answers.get(graphqlUrl);
    if (known) return known;
    const answer = fetchDomains(graphqlUrl);
    answers.set(graphqlUrl, answer);
    return answer;
  };
  return {
    name: 'duncit-product-domains',
    async config(userConfig: ViteUserConfig, { mode, command }: ViteConfigEnv) {
      const envDir = typeof userConfig.envDir === 'string' ? userConfig.envDir : (userConfig.root ?? process.cwd());
      const env = buildEnv(envDir, mode, options.processEnv);
      const graphqlUrl = siteGraphqlUrl(env, isSiteDevelopment(env, command === 'serve'));
      const domains = await answerFor(graphqlUrl);
      return { define: { [PRODUCT_DOMAINS_DEFINE]: JSON.stringify(domains ?? {}) } };
    },
  };
}
