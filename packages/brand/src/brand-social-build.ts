/**
 * Duncit's social profiles for a website BUILD: the Vite plugin each Astro
 * site lists in astro.config.mjs, beside `productDomainsPlugin`.
 *
 * Marketing → Social Accounts → Profile Links decides which profiles the
 * footers show. The links matter for SEO (the footer and the Organization's
 * `sameAs`) and must work without JavaScript, so the switched-on profiles are
 * fetched once while the site is built and baked into the HTML as the
 * compile-time constant `__DUNCIT_BRAND_SOCIAL_LINKS__` (read by
 * `bakedBrandSocialLinks` in ./social-accounts). SocialLinks.astro then
 * refreshes the row in the browser, so a Marketing change shows without a
 * redeploy.
 *
 * A server that cannot be reached never fails the build: the constant is
 * `null` and the documented offline fallback in ./social-accounts applies.
 */
import { fetchBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';
import { buildDataPlugin, type BuildEnv } from './product-domains-build';
import { BRAND_SOCIAL_LINKS_DEFINE } from './social-accounts';

interface BrandSocialLinksPluginOptions {
  fetchLinks?: (graphqlUrl: string) => Promise<BrandSocialLink[] | null>;
  processEnv?: BuildEnv;
}

export function brandSocialLinksPlugin(options: BrandSocialLinksPluginOptions = {}) {
  return buildDataPlugin<BrandSocialLink[]>({
    name: 'duncit-brand-social-links',
    define: BRAND_SOCIAL_LINKS_DEFINE,
    fetchData: options.fetchLinks ?? ((graphqlUrl) => fetchBrandSocialLinks(graphqlUrl)),
    serialize: (links) => JSON.stringify(links),
    processEnv: options.processEnv,
  });
}
