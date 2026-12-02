import { gql } from '@apollo/client';
import { POD_PICKER_PRODUCT_FIELDS } from '@duncit/pod-product-picker';

export const PARTNER_PODS_PAGE = gql`
  query PartnerPodsPage {
    myHost { id status }
    clubs(filter: { is_active: true }) {
      id
      club_name
      meetup_venues_id
      super_category_id
      category_id
    }
    myVenues { id venue_name city locality status is_active }
    availablePodProducts {
      ...PodPickerProductFields
      listing_review_status
    }
    myHostPods {
      id
      pod_title
      pod_description
      pod_images_and_videos { url type }
      club_id
      venue_id
      pod_mode
      pod_date_time
      pod_amount
      pod_attendees
      seats_taken
      is_active
      completed_at
    }
  }
  ${POD_PICKER_PRODUCT_FIELDS}
`;

/** Lookups only — the pods list itself is served by MY_HOST_PODS_TABLE. */
export const PARTNER_POD_LOOKUPS = gql`
  query PartnerPodLookups {
    myHost { id status user_id }
    clubs(filter: { is_active: true }) {
      id
      club_name
      meetup_venues_id
      super_category_id
      category_id
    }
    myVenues { id venue_name city locality status is_active }
    availablePodProducts {
      ...PodPickerProductFields
      listing_review_status
    }
  }
  ${POD_PICKER_PRODUCT_FIELDS}
`;

/** Row shape for the partner pods table (myHostPodsTable rows). */
export interface PartnerPodRow {
  id: string;
  pod_id?: string | null;
  pod_title: string;
  pod_description?: string | null;
  pod_images_and_videos?: { url: string; type: string }[] | null;
  club_id?: string | null;
  club_slug?: string | null;
  venue_id?: string | null;
  pod_mode?: string | null;
  pod_type?: string | null;
  pod_date_time?: string | null;
  pod_end_date_time?: string | null;
  pod_amount?: number | null;
  no_of_spots?: number | null;
  /** The live Smart Incentive — seeds the host's Edit Pod sheet. */
  smart_incentive_enabled?: boolean | null;
  smart_incentive_pct?: number | null;
  pod_attendees?: string[] | null;
  /** Seats held — attendees plus every extra seat a multi-seat booking bought. */
  seats_taken?: number | null;
  /** Hosts sit inside pod_attendees but never pay — see payingAttendees. */
  pod_hosts_id?: string[] | null;
  /** Seats scanned in at the door — what a completed pod settles on. */
  attendance?: { attended_seats: number; booked_seats: number; recorded: boolean } | null;
  /** Drives the "Venue rejected" status and the resubmit-instead-of-edit branch. */
  venue_approval_status?: string | null;
  /** The venue's words on a pod it turned down (only its hosts read it). */
  venue_decline_reason?: string | null;
  zone_name?: string | null;
  is_active: boolean;
  is_deleted?: boolean | null;
  completed_at?: string | null;
}

/** Same selection as the legacy myHostPods rows so table rows can feed the
 * edit, resubmit and complete dialogs without a second fetch. */
const PARTNER_POD_ROW_FIELDS = gql`
  fragment PartnerPodRowFields on Pod {
    id
    pod_id
    pod_title
    pod_description
    pod_images_and_videos { url type }
    club_id
    club_slug
    venue_id
    pod_mode
    pod_type
    pod_date_time
    pod_end_date_time
    pod_amount
    no_of_spots
    smart_incentive_enabled
    smart_incentive_pct
    pod_attendees
    seats_taken
    attendance { attended_seats booked_seats recorded }
    venue_approval_status
    venue_decline_reason
    zone_name
    is_active
    is_deleted
    completed_at
  }
`;

/** One Studio tab of the host's pods (@duncit/utils HOST_POD_TABS): `statuses` (any of) and `lifecycle`. */
export const MY_HOST_PODS_TABLE = gql`
  query PartnerMyHostPodsTable($query: TableQueryInput, $statuses: [PodRowStatus!], $lifecycle: PodLifecycle) {
    myHostPodsTable(query: $query, statuses: $statuses, lifecycle: $lifecycle) {
      total
      rows {
        ...PartnerPodRowFields
      }
    }
  }
  ${PARTNER_POD_ROW_FIELDS}
`;

/** Every tab's count in one request — the numbers the tabs show (the same mWeb and native read). */
export const PARTNER_HOST_POD_COUNTS = gql`
  query PartnerHostPodCounts {
    upcoming: myHostPodsTable(statuses: [ACTIVE], lifecycle: UPCOMING, query: { page_size: 1 }) { total }
    live: myHostPodsTable(statuses: [ACTIVE], lifecycle: ONGOING, query: { page_size: 1 }) { total }
    past: myHostPodsTable(statuses: [ACTIVE, COMPLETED], lifecycle: COMPLETED, query: { page_size: 1 }) { total }
    waiting: myHostPodsTable(statuses: [AWAITING_VENUE], query: { page_size: 1 }) { total }
    rejected: myHostPodsTable(statuses: [VENUE_REJECTED], query: { page_size: 1 }) { total }
    saved: myHostPodsTable(statuses: [DRAFT], query: { page_size: 1 }) { total }
  }
`;

export const CREATE_PARTNER_POD = gql`
  mutation CreatePartnerPod($input: CreatePodInput!) {
    createPartnerPod(input: $input) { id }
  }
`;

export const HOST_UPDATE_POD = gql`
  mutation PartnerHostUpdatePod($pod_doc_id: ID!, $input: HostUpdatePodInput!) {
    hostUpdatePod(pod_doc_id: $pod_doc_id, input: $input) {
      id
      pod_title
      pod_description
      pod_images_and_videos { url type }
    }
  }
`;