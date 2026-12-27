import { gql } from '@/generated/graphql';

/** Offers and news — the native twin of mWeb's `marketing-preference-page/queries.ts`. */

export const MobileMarketingConsentsDocument = gql(`
  query MobileMarketingConsents {
    myMarketingConsents {
      channel
      reachable
      enabled
      agreed
      agreed_at
    }
  }
`);

export const MobileSetMarketingConsentDocument = gql(`
  mutation MobileSetMarketingConsent($channel: MarketingChannel!, $agreed: Boolean!) {
    setMyMarketingConsent(channel: $channel, agreed: $agreed) {
      channel
      reachable
      enabled
      agreed
      agreed_at
    }
  }
`);
