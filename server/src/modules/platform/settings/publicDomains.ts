import { getUrlConfigs } from "@config/url-configs";
import { trimTrailingSlash } from "@utils/url";

/**
 * Every Duncit website, app and console address this environment links to,
 * from Tech → Environment → Product Domains (then the server's own setting,
 * then the environment's default). Public by nature: each one is a link the
 * clients already draw. mWeb, every portal, the pet store and the websites'
 * builds read this instead of a VITE_* / PUBLIC_* value baked into a bundle.
 */
export async function getPublicDomains() {
  const urls = await getUrlConfigs();
  return {
    main_site_url: trimTrailingSlash(urls.websiteUrl),
    mweb_url: trimTrailingSlash(urls.mwebUrl),
    earnwith_url: trimTrailingSlash(urls.earnwithUrl),
    partners_site_url: trimTrailingSlash(urls.partnersSiteUrl),
    partners_app_url: trimTrailingSlash(urls.partnersUrl),
    ads_site_url: trimTrailingSlash(urls.adsSiteUrl),
    ads_portal_url: trimTrailingSlash(urls.adsUrl),
    ecomm_url: trimTrailingSlash(urls.ecommUrl),
    admin_url: trimTrailingSlash(urls.adminUrl),
    tech_url: trimTrailingSlash(urls.techUrl),
    marketing_url: trimTrailingSlash(urls.marketingUrl),
    finance_url: trimTrailingSlash(urls.financeUrl),
    loyalty_url: trimTrailingSlash(urls.loyaltyUrl),
    support_url: trimTrailingSlash(urls.supportUrl),
  };
}
