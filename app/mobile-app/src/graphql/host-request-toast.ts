import { gql } from '@/generated/graphql';

/** One counter, rejection or auto-cancel, as the card, the sheet and the pending screen read it. */
export const HostVenueRequestFieldsFragment = gql(`
  fragment MobileHostVenueRequestFields on HostVenueRequestUpdate {
    kind
    pod_id
    pod_title
    pod_type
    no_of_spots
    venue_id
    venue_name
    own_venue
    start_at
    end_at
    reason
    happened_at
    auto_cancel_in_seconds
    terms {
      model
      rate
      pets
      offerings
      note
      space_label
    }
  }
`);

/** The counters, rejections and auto-cancels waiting on this host (mWeb: HOST_VENUE_REQUEST_UPDATES). */
export const HostVenueRequestUpdatesDocument = gql(`
  query MobileHostVenueRequestUpdates {
    hostVenueRequestUpdates {
      ...MobileHostVenueRequestFields
    }
  }
`);

/** Whether the new venue would take the request, asked before a counter is given up for it. */
export const HostRerequestCheckDocument = gql(`
  query MobileHostRerequestCheck($venue_id: ID!, $offer: VenueOfferInput!) {
    venueOfferQuote(venue_id: $venue_id, offer: $offer) {
      ok
      message
    }
  }
`);
