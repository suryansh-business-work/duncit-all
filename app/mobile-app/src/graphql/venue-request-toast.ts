import { gql } from '@/generated/graphql';

/** Every venue's booking requests, with only what the waiting card draws (mWeb's VenueRequestsWaitingList). */
export const VenueRequestsWaitingListDocument = gql(`
  query MobileVenueRequestsWaitingList {
    venueSlotRequests {
      slot_id
      venue_id
      venue_name
      pod_id
      pod_title
      start_at
      offer {
        status
      }
      auto_cancel_in_seconds
    }
  }
`);
