import { getRuntimeEnvValue } from './runtimeEnv';

const developmentUrls = {
  serverUrl: 'http://localhost:2001',
  graphqlUrl: 'http://localhost:2001/graphql',
  adminUrl: 'http://localhost:2002',
  mwebUrl: 'http://localhost:2003',
  partnersUrl: 'http://localhost:2005',
  adsUrl: 'http://localhost:2006',
  websiteUrl: 'http://localhost:2000',
  earnwithUrl: 'http://localhost:2025',
  adsSiteUrl: 'http://localhost:2020',
  partnersSiteUrl: 'http://localhost:2004',
  techUrl: 'http://localhost:2009',
  testsUrl: 'http://localhost:2048',
  marketingUrl: 'http://localhost:2015',
  ecommUrl: 'http://localhost:2039',
  productsUrl: 'http://localhost:2014',
  // In dev the MCP endpoints and OAuth routes are the API server's own; the
  // console (and its /connect consent page) is the Vite dev server.
  mcpUrl: 'http://localhost:2001',
  mcpPortalUrl: 'http://localhost:2046',
  liteUrl: 'http://localhost:2040',
  intelUrl: 'http://localhost:2049',
  uploadsUrl: 'http://localhost:2050',
  podsUrl: 'http://localhost:2034',
  financeUrl: 'http://localhost:2008',
  loyaltyUrl: 'http://localhost:2047',
  supportUrl: 'http://localhost:2010',
  communicationsUrl: 'http://localhost:2035',
  aiUrl: 'http://localhost:2013',
  crmUrl: 'http://localhost:2007',
  onboardingUrl: 'http://localhost:2016',
  employeeUrl: 'http://localhost:2018',
  supportEmail: 'support@duncit.local',
  fromEmail: 'Duncit <noreply@duncit.local>',
};

const productionUrls = {
  serverUrl: 'https://server.duncit.com',
  graphqlUrl: 'https://server.duncit.com/graphql',
  adminUrl: 'https://admin.duncit.com',
  mwebUrl: 'https://mweb.duncit.com',
  partnersUrl: 'https://partners-app.duncit.com',
  adsUrl: 'https://ads-portal.duncit.com',
  websiteUrl: 'https://duncit.com',
  earnwithUrl: 'https://earnwith.duncit.com',
  adsSiteUrl: 'https://ads.duncit.com',
  partnersSiteUrl: 'https://partners.duncit.com',
  techUrl: 'https://tech.duncit.com',
  testsUrl: 'https://tests.duncit.com',
  marketingUrl: 'https://marketing.duncit.com',
  ecommUrl: 'https://ecomm.duncit.com',
  productsUrl: 'https://products.duncit.com',
  mcpUrl: 'https://mcp.duncit.com',
  mcpPortalUrl: 'https://mcp.duncit.com',
  liteUrl: 'https://lite.duncit.com',
  intelUrl: 'https://intel.duncit.com',
  uploadsUrl: 'https://uploads.duncit.com',
  podsUrl: 'https://pods.duncit.com',
  financeUrl: 'https://finance.duncit.com',
  loyaltyUrl: 'https://loyalty.duncit.com',
  supportUrl: 'https://support.duncit.com',
  communicationsUrl: 'https://communications.duncit.com',
  aiUrl: 'https://ai.duncit.com',
  crmUrl: 'https://crm.duncit.com',
  onboardingUrl: 'https://onboarding.duncit.com',
  employeeUrl: 'https://employee.duncit.com',
  supportEmail: 'support@duncit.com',
  fromEmail: 'Duncit <noreply@duncit.com>',
};

const isTrue = (value: string) => value.toLowerCase() === 'true';

async function configValue(key: string, fallback: string) {
  return (await getRuntimeEnvValue(key)) || fallback;
}

type ProductionUrls = typeof productionUrls;

/** The product domains (Tech → Product Domains) that have a staging twin. */
const STAGING_TWINS = [
  'adminUrl', 'mwebUrl', 'partnersUrl', 'adsUrl', 'websiteUrl', 'earnwithUrl', 'adsSiteUrl', 'partnersSiteUrl',
  'techUrl', 'testsUrl', 'marketingUrl', 'ecommUrl', 'productsUrl', 'intelUrl', 'uploadsUrl', 'podsUrl',
  'financeUrl', 'loyaltyUrl', 'supportUrl', 'communicationsUrl', 'aiUrl', 'crmUrl', 'onboardingUrl', 'employeeUrl',
] as const satisfies readonly (keyof ProductionUrls)[];

/** https://admin.duncit.com → https://staging.admin.duncit.com. */
export const stagingTwin = (url: string) => url.replace('://', '://staging.');

/**
 * The defaults a staging server falls back to: every product domain's staging
 * twin, so a staging email or link never points at production when neither the
 * Tech portal nor the deploy names the address. The server, GraphQL, MCP and
 * Lite addresses keep their own values — they are not product domains.
 */
export function stagingUrls(): ProductionUrls {
  const out = { ...productionUrls };
  for (const key of STAGING_TWINS) out[key] = stagingTwin(productionUrls[key]);
  return out;
}

const isStaging = async () => (await getRuntimeEnvValue('SERVER_URL')).includes('://staging.');

/** Development, staging (the server's own address is a staging one) or production defaults. */
async function defaultUrls(isDevelopment: boolean): Promise<ProductionUrls> {
  if (isDevelopment) return developmentUrls;
  return (await isStaging()) ? stagingUrls() : productionUrls;
}

/** True only on a development or staging server: where sample data may show. Anything unsure counts as production. */
export async function isTestServer(): Promise<boolean> {
  return isTrue(await getRuntimeEnvValue('IS_DEVELOPMENT')) || isStaging();
}

export async function getUrlConfigs() {
  const isDevelopment = isTrue(await getRuntimeEnvValue('IS_DEVELOPMENT'));
  const defaults = await defaultUrls(isDevelopment);
  const mwebUrl =
    (await getRuntimeEnvValue('MWEB_BASE_URL')) ||
    (await getRuntimeEnvValue('PUBLIC_APP_URL')) ||
    defaults.mwebUrl;

  return {
    isDevelopment,
    serverUrl: await configValue('SERVER_URL', defaults.serverUrl),
    graphqlUrl: await configValue('GRAPHQL_URL', defaults.graphqlUrl),
    adminUrl: await configValue('ADMIN_URL', defaults.adminUrl),
    mwebUrl,
    appUrl: mwebUrl,
    partnersUrl: await configValue('PARTNERS_APP_URL', defaults.partnersUrl),
    // Where an advertiser submits and tracks an ad — the console the three ad
    // decision emails link back to.
    adsUrl: await configValue('ADS_URL', defaults.adsUrl),
    websiteUrl: await configValue('PUBLIC_SITE_URL', defaults.websiteUrl),
    // The other three websites: where a Website Campaign or Occasion is previewed
    // and what its links are held to. Written by the deploy, per environment.
    earnwithUrl: await configValue('EARNWITH_URL', defaults.earnwithUrl),
    adsSiteUrl: await configValue('ADS_SITE_URL', defaults.adsSiteUrl),
    partnersSiteUrl: await configValue('PARTNERS_SITE_URL', defaults.partnersSiteUrl),
    // Where the Gmail OAuth callback returns the operator to. A fixed,
    // server-side value on purpose: taking the return address from the request
    // would make this an open redirect wearing an OAuth callback's clothes.
    techUrl: await configValue('TECH_URL', defaults.techUrl),
    // The Tests console — where an E2E run's Slack message links back to.
    testsUrl: await configValue('TESTS_URL', defaults.testsUrl),
    // Where a social network's OAuth callback returns the marketer to — fixed
    // server-side for the same open-redirect reason as techUrl.
    marketingUrl: await configValue('MARKETING_URL', defaults.marketingUrl),
    // The pet store (ecomm.duncit.com) — where its order emails link back to.
    ecommUrl: await configValue('ECOMM_URL', defaults.ecommUrl),
    // The Products console — where a submitted brand is reviewed.
    productsUrl: await configValue('PRODUCTS_URL', defaults.productsUrl),
    // The MCP host (mcp.duncit.com): the OAuth issuer and every connector URL.
    // Fixed server-side — an issuer read from the request could be anything.
    mcpUrl: await configValue('MCP_URL', defaults.mcpUrl),
    // Where /authorize sends a person to sign in and approve a connection.
    mcpPortalUrl: await configValue('MCP_PORTAL_URL', defaults.mcpPortalUrl),
    // Duncit Lite's API, which the MCP "lite" connector calls on a person's
    // behalf with a signed one-minute assertion (never Lite's database).
    liteUrl: await configValue('LITE_URL', defaults.liteUrl),
    // The Intel console — where "Connect with Google" returns a person after
    // Google's consent screen. Fixed server-side for the open-redirect reason.
    intelUrl: await configValue('INTEL_URL', defaults.intelUrl),
    // The Uploads console (uploads.duncit.com) — where a link to an uploaded
    // file's history points.
    uploadsUrl: await configValue('UPLOADS_URL', defaults.uploadsUrl),
    // The Pods console (pods.duncit.com) — where the change-request queue lives.
    podsUrl: await configValue('PODS_URL', defaults.podsUrl),
    // The Finance, Loyalty and Support consoles — the other consoles' links into them.
    financeUrl: await configValue('FINANCE_URL', defaults.financeUrl),
    loyaltyUrl: await configValue('LOYALTY_URL', defaults.loyaltyUrl),
    supportUrl: await configValue('SUPPORT_URL', defaults.supportUrl),
    // The Communications console (communications.duncit.com) — where Email Warm-up's Gmail connection returns to.
    communicationsUrl: await configValue('COMMUNICATIONS_URL', defaults.communicationsUrl),
    // The four consoles the Meeting Notetaker's Google Calendar connection sends the person back to.
    aiUrl: await configValue('AI_URL', defaults.aiUrl),
    crmUrl: await configValue('CRM_URL', defaults.crmUrl),
    onboardingUrl: await configValue('ONBOARDING_URL', defaults.onboardingUrl),
    employeeUrl: await configValue('EMPLOYEE_URL', defaults.employeeUrl),
    supportEmail: await configValue('SUPPORT_EMAIL', defaults.supportEmail),
    mail: {
      host: await getRuntimeEnvValue('SMTP_HOST'),
      port: Number((await getRuntimeEnvValue('SMTP_PORT')) || 587),
      user: await getRuntimeEnvValue('SMTP_USER'),
      pass: await getRuntimeEnvValue('SMTP_PASS'),
      from: await configValue('SMTP_FROM', defaults.fromEmail),
    },
  };
}

/**
 * Canonical deep link to a single booking — mWeb's `/booking/:bookingId` route,
 * which resolves the booking server-side (ownership enforced there) and forwards
 * to that pod's detail page. Android App Links hand the very same URL to the
 * installed app, so email CTAs work identically on web and native (rule 27).
 */
export function bookingLinkUrl(appUrl: string, bookingId: string) {
  return `${appUrl.replace(/\/+$/, '')}/booking/${bookingId}`;
}

export async function getMailConfigs() {
  return (await getUrlConfigs()).mail;
}
