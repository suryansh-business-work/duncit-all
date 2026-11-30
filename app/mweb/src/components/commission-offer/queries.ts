import { gql } from '@apollo/client';

/** The commission offers the signed-in host or venue owner can still use. */
export const MY_COMMISSION_OFFERS = gql`
  query MyCommissionOffers {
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
`;
