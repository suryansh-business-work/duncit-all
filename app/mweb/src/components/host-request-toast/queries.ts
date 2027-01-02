import { gql, type TypedDocumentNode } from '@apollo/client';
import type { HostVenueRequestUpdate } from '@duncit/utils';
import type { HostPodTarget } from '@duncit/host-pod-actions';

/** The counters, rejections and auto-cancels waiting on this host. */
export const HOST_VENUE_REQUEST_UPDATES: TypedDocumentNode<{ hostVenueRequestUpdates: HostVenueRequestUpdate[] }> = gql`
  query HostVenueRequestUpdates {
    hostVenueRequestUpdates {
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
  }
`;

/** What the quick re-request sends again unchanged: the pod's own details. */
export const HOST_REREQUEST_POD: TypedDocumentNode<{ pod: HostPodTarget | null }, { pod_doc_id: string }> = gql`
  query HostRerequestPod($pod_doc_id: ID!) {
    pod(pod_doc_id: $pod_doc_id) {
      id
      pod_title
      pod_description
      pod_images_and_videos {
        url
        type
      }
      venue_id
      venue_approval_status
      no_of_spots
      pod_type
    }
  }
`;

/** Whether the new venue would take the request, asked before a counter is given up for it. */
export const HOST_REREQUEST_CHECK: TypedDocumentNode<
  { venueOfferQuote: { ok: boolean; message: string | null } },
  { venue_id: string; offer: unknown }
> = gql`
  query HostRerequestCheck($venue_id: ID!, $offer: VenueOfferInput!) {
    venueOfferQuote(venue_id: $venue_id, offer: $offer) {
      ok
      message
    }
  }
`;
