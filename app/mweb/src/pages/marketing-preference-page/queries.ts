import { gql } from '@apollo/client';
import type { MarketingConsentState } from '@duncit/utils';

export type MarketingConsent = MarketingConsentState & { __typename?: string };

export const MY_MARKETING_CONSENTS = gql`
  query MyMarketingConsents {
    myMarketingConsents {
      channel
      reachable
      enabled
      agreed
      agreed_at
    }
  }
`;

export const SET_MY_MARKETING_CONSENT = gql`
  mutation SetMyMarketingConsent($channel: MarketingChannel!, $agreed: Boolean!) {
    setMyMarketingConsent(channel: $channel, agreed: $agreed) {
      channel
      reachable
      enabled
      agreed
      agreed_at
    }
  }
`;
