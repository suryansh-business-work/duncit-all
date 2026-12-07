// Where every link on the partner site goes. The addresses are the Tech
// portal's Product Domains, fetched while the site is built
// (@duncit/brand/product-domains-build); without that answer each falls back
// to localhost under `astro dev` (or PUBLIC_IS_DEVELOPMENT=true), the staging
// twin for a staging build, else production.
import { siteDomains } from '@duncit/brand/site-domains';

const built = typeof __DUNCIT_PRODUCT_DOMAINS__ === 'undefined' ? undefined : __DUNCIT_PRODUCT_DOMAINS__;
const { isDevelopment, graphqlUrl, domain } = siteDomains(import.meta.env, built);

export const urlConfigs = {
  isDevelopment,
  graphqlUrl,
  siteUrl: domain('partners_site_url', 'http://localhost:2004', 'https://partners.duncit.com'),
  mainSiteUrl: domain('main_site_url', 'http://localhost:2000', 'https://duncit.com'),
  partnersAppUrl: domain('partners_app_url', 'http://localhost:2005', 'https://partners-app.duncit.com'),
  earnwithUrl: domain('earnwith_url', 'http://localhost:2025', 'https://earnwith.duncit.com'),
  mwebUrl: domain('mweb_url', 'http://localhost:2003', 'https://mweb.duncit.com'),
};
