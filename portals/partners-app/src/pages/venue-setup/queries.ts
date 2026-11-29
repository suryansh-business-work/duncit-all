import { gql } from '@apollo/client';

/** A venue's own venue-offer pricing switches: true = inside the price, false = on top, null = follow Finance's default. */
export interface PricingInclusionVenue {
  id: string;
  venue_gst_inclusive: boolean | null;
  venue_commission_inclusive: boolean | null;
}

/**
 * The owner's venues with their own venue-offer pricing switches (Fees &
 * Minimum Spend). Only the id and the two switches, so it never fights the
 * page's other `myVenues` reads over `settings`; the switches' save answers
 * with the same Venue fields, so this read updates in place.
 */
export const MY_VENUES_PRICING_INCLUSION = gql`
  query MyVenuesPricingInclusion {
    myVenues {
      id
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`;

/** One Venue Options setup page's save — only the fields that page sends change. */
export const UPDATE_VENUE_SETUP = gql`
  mutation UpdateVenueSetup($venue_id: ID!, $input: VenueSetupInput!) {
    updateVenueSetup(venue_id: $venue_id, input: $input) {
      id
      venue_type
      capacity
      capacity_items {
        label
        capacity
      }
      amenities
      facilities
      security
      offers_food
      gstin
    }
  }
`;
