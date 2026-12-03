import type { IntegrationProvider } from './brand-integration';
import type { Translate } from './translate';

/**
 * The vendor pages a brand partner needs while connecting ShipRocket and
 * Razorpay. One place for the Partner app and the native Brand Studio, so a
 * page the vendor moves is one edit.
 */
export const INTEGRATION_LINKS = {
  SHIPROCKET: {
    openApi: 'https://app.shiprocket.in/sellers/settings/additional-settings/api-users',
    signup: 'https://app.shiprocket.in/register',
    docs: 'https://apidocs.shiprocket.in/',
    /** Where ShipRocket shows the sandbox API user — the credentials a connection in sandbox mode uses. */
    sandbox: 'https://app.shiprocket.in/seller/settings/additional-settings/sandbox',
    /** ShipRocket's standard sandbox API address — what a connection uses when it saves none of its own. */
    sandboxApi: 'https://api-sandbox.shiprocket.in',
  },
  RAZORPAY: {
    openApi: 'https://dashboard.razorpay.com/app/website-app-settings/api-keys',
    signup: 'https://dashboard.razorpay.com/signup',
    docs: 'https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/',
  },
} as const;

/**
 * Where ShipRocket posts tracking updates: the API server's own origin
 * (scheme + host, no trailing slash) and the server route `/webhooks/courier-updates`.
 */
export const courierWebhookUrl = (apiOrigin: string): string => `${apiOrigin}/webhooks/courier-updates`;

export interface IntegrationGuideLink {
  key: 'openApi' | 'signup' | 'docs';
  label: string;
  href: string;
}

export interface IntegrationGuideSteps {
  /** Numbered, in the order the partner does them. */
  steps: string[];
  links: IntegrationGuideLink[];
}

/** What to do, step by step, to connect one provider. */
export function integrationGuide(t: Translate, provider: IntegrationProvider): IntegrationGuideSteps {
  if (provider === 'SHIPROCKET') {
    const links = INTEGRATION_LINKS.SHIPROCKET;
    return {
      steps: [
        t('partners.brandWizard.integration.shiprocketStep1'),
        t('partners.brandWizard.integration.shiprocketStep2'),
        t('partners.brandWizard.integration.shiprocketStep3'),
        t('partners.brandWizard.integration.shiprocketStep4'),
        t('partners.brandWizard.integration.shiprocketStep5'),
      ],
      links: [
        { key: 'openApi', label: t('partners.brandWizard.integration.shiprocketOpenApi'), href: links.openApi },
        { key: 'signup', label: t('partners.brandWizard.integration.shiprocketSignup'), href: links.signup },
        { key: 'docs', label: t('partners.brandWizard.integration.shiprocketDocs'), href: links.docs },
      ],
    };
  }
  const links = INTEGRATION_LINKS.RAZORPAY;
  return {
    steps: [
      t('partners.brandWizard.integration.razorpayStep1'),
      t('partners.brandWizard.integration.razorpayStep2'),
      t('partners.brandWizard.integration.razorpayStep3'),
      t('partners.brandWizard.integration.razorpayStep4'),
    ],
    links: [
      { key: 'openApi', label: t('partners.brandWizard.integration.razorpayOpenApi'), href: links.openApi },
      { key: 'signup', label: t('partners.brandWizard.integration.razorpaySignup'), href: links.signup },
      { key: 'docs', label: t('partners.brandWizard.integration.razorpayDocs'), href: links.docs },
    ],
  };
}
