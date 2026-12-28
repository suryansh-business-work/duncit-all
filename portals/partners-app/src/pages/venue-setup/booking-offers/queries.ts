import { gql } from '@apollo/client';

/** The owner's venues with their booking-offer settings and minimum spend (Fees & Minimum Spend). */
export const MY_VENUES_OFFERS = gql`
  query MyVenuesOffers {
    myVenues {
      id
      offer_min_guests
      offer_response_hours
      settings {
        offers {
          min_guests
          response_hours
          min_business {
            model
            amount
          }
          min_spend
          free_booking
          auto_accept
        }
      }
    }
  }
`;
