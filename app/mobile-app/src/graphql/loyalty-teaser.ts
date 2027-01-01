import { gql } from '@/generated/graphql';

/** The two numbers the closed Loyalty card says: what a referral earns and what
 * the cheapest gift card costs. mWeb's LOYALTY_TEASER. */
export const MobileLoyaltyTeaserDocument = gql(`
  query MobileLoyaltyTeaser {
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
`);
