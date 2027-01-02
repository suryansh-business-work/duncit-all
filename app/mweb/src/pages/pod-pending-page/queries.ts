import { gql } from '@apollo/client';
import type { HostVenueRequestUpdate } from '@duncit/utils';

/** Everything the post-create waiting screen renders — the pod summary, the
 * venue contact card (slot decision) and the club admin "need help" card.
 * Host-only on the server (venue/admin contacts are PII). Native twin lives in
 * app/mobile-app/src/graphql/pod-pending.ts (rule 27). */
export const HOST_POD_PENDING_VIEW = gql`
  query HostPodPendingView($pod_doc_id: ID!) {
    hostPodPendingView(pod_doc_id: $pod_doc_id) {
      pod {
        id
        pod_title
        pod_images_and_videos {
          url
          type
        }
        pod_date_time
        pod_end_date_time
        place_label
        place_detail
        venue_approval_status
        pod_type
        host_venue {
          name
          address
          landmark
          google_place_id
          image_urls
          review_status
          rejection_reason
          closed
        }
      }
      category_name
      expected_earnings
      currency_symbol
      venue {
        venue_id
        venue_name
        contact_person
        phone
        email
        address
        lat
        lng
      }
      club_admin {
        user_id
        name
        profile_photo
        phone
        whatsapp
        email
      }
      request_update {
        kind
        pod_id
        pod_title
        pod_type
        no_of_spots
        venue_id
        venue_name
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
  }
`;

export interface PendingMedia {
  url: string;
  type: string;
}

export interface PodPendingVenue {
  venue_id: string;
  venue_name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
}

/** A pod at its host's own venue, as its hosts read it. */
export interface PodPendingHostVenue {
  name: string;
  address: string;
  landmark: string;
  google_place_id: string | null;
  image_urls: string[];
  review_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejection_reason: string | null;
  /** The pod's date passed without an approval: it cannot be sent again. */
  closed: boolean;
}

export const HOST_RESUBMIT_OWN_VENUE = gql`
  mutation HostResubmitOwnVenue($pod_doc_id: ID!, $input: HostResubmitPodInput!) {
    hostResubmitPod(pod_doc_id: $pod_doc_id, input: $input) {
      id
    }
  }
`;

export interface PodPendingClubAdmin {
  user_id: string;
  name: string;
  profile_photo: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
}

export interface PodPendingView {
  pod: {
    id: string;
    pod_title: string;
    pod_images_and_videos: PendingMedia[];
    pod_date_time: string | null;
    pod_end_date_time: string | null;
    place_label: string | null;
    place_detail: string | null;
    venue_approval_status: string;
    /** FREE / PAID — a free pod earns nothing, so the card says "Free pod". */
    pod_type: string;
    /** Set when the pod is at its host's own venue, which Duncit reviews. */
    host_venue?: PodPendingHostVenue | null;
  };
  category_name: string;
  expected_earnings: number;
  currency_symbol: string;
  venue: PodPendingVenue | null;
  club_admin: PodPendingClubAdmin | null;
  /** The counter, rejection or auto-cancel waiting on the host, if any. */
  request_update?: HostVenueRequestUpdate | null;
}
