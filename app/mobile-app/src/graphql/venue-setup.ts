import { gql } from '@/generated/graphql';

/**
 * The Venue Options setup pages — Type & Capacity and Amenities &
 * Security — for a venue owner on their phone: the same `myVenue`,
 * `venueRegistrationConfig` and `updateVenueSetup` the Partner app sends, at
 * any venue status, each page saving only its own fields.
 */
export const VenueSetupDocument = gql(`
  query MobileVenueSetup($venue_id: ID) {
    myVenue(venue_id: $venue_id) {
      id
      status
      venue_type
      capacity_items {
        label
        capacity
        kind
        kind_other
        photo_url
        ai_enabled
        table_id
      }
      amenities
      facilities
      security
    }
  }
`);

/** The catalogue the pages choose from — the server's lists and limits, never typed into the app. */
export const VenueSetupConfigDocument = gql(`
  query MobileVenueSetupConfig {
    venueRegistrationConfig {
      venue_types
      capacity_item_limit
      space_kinds
      space_kind_other_max_length
      space_label_max_length
      space_capacity_max
      table_label_max_length
      table_seats_max
      amenities
      facilities
      security
      own_option_limit
      own_option_max_length
    }
  }
`);

/** One page's save — only the fields that page sends change. */
export const UpdateVenueSetupDocument = gql(`
  mutation MobileUpdateVenueSetup($venue_id: ID!, $input: VenueSetupInput!) {
    updateVenueSetup(venue_id: $venue_id, input: $input) {
      id
      venue_type
      capacity_items {
        label
        capacity
        kind
        kind_other
        photo_url
        ai_enabled
        table_id
      }
      amenities
      facilities
      security
    }
  }
`);
