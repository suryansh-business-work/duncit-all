import { gql, type TypedDocumentNode } from '@apollo/client';
import type { PendingVenueRequest } from '@duncit/utils';

/** Every venue's booking requests, with only what the waiting card draws. */
export const VENUE_REQUESTS_WAITING_LIST: TypedDocumentNode<{ venueSlotRequests: PendingVenueRequest[] }> = gql`
  query VenueRequestsWaitingList {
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
`;
