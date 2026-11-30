import { gql } from '@/generated/graphql';

/** The commission offers the signed-in host or venue owner can still use. mWeb twin. */
export const MyCommissionOffersDocument = gql(`
  query MobileMyCommissionOffers {
    myCommissionOffers {
      id
      kind
      venue_id
      venue_name
      name
      description
      discount_pct
      components
      pods_limit
      pods_left
      starts_at
      ends_at
      state
    }
  }
`);
