// `astro dev` is local by definition, so a dev server targets the local API
// without anyone remembering a flag. PUBLIC_IS_DEVELOPMENT still forces the
// dev targets for a built preview.
//
// The site addresses come from Tech → Environment → Product Domains, fetched
// while the site is built (@duncit/brand/product-domains-build). Every
// cross-site link goes through this map; when the build could not reach the
// server each one falls back to localhost in dev, the staging twin for a
// staging build, or production, so environments never leak into each other.
import { siteDomains } from '@duncit/brand/site-domains';

const built = typeof __DUNCIT_PRODUCT_DOMAINS__ === 'undefined' ? undefined : __DUNCIT_PRODUCT_DOMAINS__;
const { isDevelopment, graphqlUrl, domain } = siteDomains(import.meta.env, built);

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  // Short links land on this site and are handed to the API resolver.
  serverUrl: import.meta.env.PUBLIC_SERVER_URL || (isDevelopment ? 'http://localhost:2001' : 'https://server.duncit.com'),
  siteUrl: domain('main_site_url', 'http://localhost:2000', 'https://duncit.com'),
  mwebUrl: domain('mweb_url', 'http://localhost:2003', 'https://mweb.duncit.com'),
  partnersSiteUrl: domain('partners_site_url', 'http://localhost:2004', 'https://partners.duncit.com'),
  adsSiteUrl: domain('ads_site_url', 'http://localhost:2020', 'https://ads.duncit.com'),
  earnwithUrl: domain('earnwith_url', 'http://localhost:2025', 'https://earnwith.duncit.com'),
  // The Partner app (partners-app), where /apps sends a studio app's users until it launches.
  partnersAppUrl: domain('partners_app_url', 'http://localhost:2005', 'https://partners-app.duncit.com'),
  emails: {
    support: 'support@duncit.com',
  },
};
