import { gql } from '@apollo/client';

/** The two numbers the closed Loyalty card says: what a referral earns and what
 * the cheapest gift card costs. Native twin: graphql/loyalty-teaser. */
export const LOYALTY_TEASER = gql`
  query LoyaltyTeaser {
    myReferral {
      coins_per_referral
    }
    giftCardStorefront {
      currency_symbol
      settings {
        denominations
        min_amount
      }
    }
  }
`;

export interface LoyaltyTeaserData {
  myReferral: { coins_per_referral: number };
  giftCardStorefront: {
    currency_symbol: string;
    settings: { denominations: number[]; min_amount: number };
  };
}
