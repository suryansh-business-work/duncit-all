import { getUrlConfigs } from '@config/url-configs';
import { getPublicDomains } from '../../publicDomains';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));

it('answers every product domain from url-configs, without trailing slashes', async () => {
  (getUrlConfigs as jest.Mock).mockResolvedValue({
    websiteUrl: 'https://staging.duncit.com/',
    mwebUrl: 'https://staging.mweb.duncit.com',
    earnwithUrl: 'https://staging.earnwith.duncit.com//',
    partnersSiteUrl: 'https://staging.partners.duncit.com',
    partnersUrl: 'https://staging.partners-app.duncit.com',
    adsSiteUrl: 'https://staging.ads.duncit.com',
    adsUrl: 'https://staging.ads-portal.duncit.com',
    ecommUrl: 'https://staging.ecomm.duncit.com',
    adminUrl: 'https://staging.admin.duncit.com',
    techUrl: 'https://staging.tech.duncit.com',
    marketingUrl: 'https://staging.marketing.duncit.com',
    financeUrl: 'https://staging.finance.duncit.com',
    loyaltyUrl: 'https://staging.loyalty.duncit.com',
    supportUrl: 'https://staging.support.duncit.com',
    mcpUrl: 'https://mcp.duncit.com',
  });
  await expect(getPublicDomains()).resolves.toEqual({
    main_site_url: 'https://staging.duncit.com',
    mweb_url: 'https://staging.mweb.duncit.com',
    earnwith_url: 'https://staging.earnwith.duncit.com',
    partners_site_url: 'https://staging.partners.duncit.com',
    partners_app_url: 'https://staging.partners-app.duncit.com',
    ads_site_url: 'https://staging.ads.duncit.com',
    ads_portal_url: 'https://staging.ads-portal.duncit.com',
    ecomm_url: 'https://staging.ecomm.duncit.com',
    admin_url: 'https://staging.admin.duncit.com',
    tech_url: 'https://staging.tech.duncit.com',
    marketing_url: 'https://staging.marketing.duncit.com',
    finance_url: 'https://staging.finance.duncit.com',
    loyalty_url: 'https://staging.loyalty.duncit.com',
    support_url: 'https://staging.support.duncit.com',
  });
});
