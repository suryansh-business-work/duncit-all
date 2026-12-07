import { resolvePortalGraphqlUrl } from '@duncit/shell';
import { environmentUrl, productDomain } from '@duncit/utils';

/** The API this console talks to: the URL the build baked in, else the local
 * server under `vite dev`, else production. */
const graphqlUrl = resolvePortalGraphqlUrl(import.meta.env);

/**
 * A sibling surface: its Tech › Product Domains address (loaded before the
 * first render), else this environment's built-in one, following the API this
 * build talks to, so a staging Loyalty never sends someone to production.
 */
const siblingUrl = (key: 'finance_url' | 'mweb_url', dev: string, prod: string): string =>
  productDomain(key, environmentUrl({ graphqlUrl, isDevelopment: import.meta.env.DEV, dev, prod }));

export const urlConfigs = {
  graphqlUrl,
  /** The Finance console — where the payment behind a virtual gift card lives. */
  get financeUrl(): string {
    return siblingUrl('finance_url', 'http://localhost:2008', 'https://finance.duncit.com');
  },
  /** Where a member's referral link lands (mWeb hosts signup) — the share-message preview shows that URL. */
  get mwebUrl(): string {
    return siblingUrl('mweb_url', 'http://localhost:2003', 'https://mweb.duncit.com');
  },
};
