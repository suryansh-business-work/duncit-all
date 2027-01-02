import { gql } from '@/generated/graphql';

/**
 * One page of the host's pods for one Studio tab (@duncit/utils HOST_POD_TABS),
 * with the server's total — the same question mWeb and the Partner app ask.
 * The row carries everything the pod actions sheet and the request rows read;
 * venue_decline_reason is the venue's words on a pod it turned down.
 */
export const HostPodsPageDocument = gql(`
  query MobileHostPodsPage($statuses: [PodRowStatus!], $lifecycle: PodLifecycle, $query: TableQueryInput) {
    myHostPodsTable(statuses: $statuses, lifecycle: $lifecycle, query: $query) {
      total
      page
      page_size
      rows {
        id
        pod_title
        pod_id
        club_id
        club_slug
        pod_date_time
        pod_end_date_time
        pod_description
        pod_images_and_videos {
          url
          type
        }
        pod_amount
        pod_type
        pod_mode
        no_of_spots
        smart_incentive_enabled
        smart_incentive_pct
        seats_taken
        location_id
        venue_id
        zone_name
        place_label
        venue_approval_status
        venue_offer_status
        venue_decline_reason
        host_venue {
          name
        }
        is_active
        completed_at
        created_at
      }
    }
  }
`);

/** Every tab's count in one request — the numbers each tab shows on every platform. */
export const HostPodCountsDocument = gql(`
  query MobileHostPodCounts {
    upcoming: myHostPodsTable(statuses: [ACTIVE], lifecycle: UPCOMING, query: { page_size: 1 }) {
      total
    }
    live: myHostPodsTable(statuses: [ACTIVE], lifecycle: ONGOING, query: { page_size: 1 }) {
      total
    }
    past: myHostPodsTable(statuses: [ACTIVE, COMPLETED], lifecycle: COMPLETED, query: { page_size: 1 }) {
      total
    }
    waiting: myHostPodsTable(statuses: [AWAITING_VENUE], query: { page_size: 1 }) {
      total
    }
    rejected: myHostPodsTable(statuses: [VENUE_REJECTED], query: { page_size: 1 }) {
      total
    }
    saved: myHostPodsTable(statuses: [DRAFT], query: { page_size: 1 }) {
      total
    }
  }
`);
