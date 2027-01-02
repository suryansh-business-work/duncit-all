import { gql } from '@apollo/client';
import type { HostPodTarget } from '@duncit/host-pod-actions';

/**
 * One page of the host's pods for one Studio tab (@duncit/utils HOST_POD_TABS),
 * with the server's total — the same question the Partner app and native ask.
 * place_label is the venue's name and created_at when the slot was asked for;
 * the request rows read both. venue_decline_reason is the venue's words on a
 * pod it turned down (only the pod's hosts can read it).
 */
export const MWEB_HOST_PODS_PAGE = gql`
  query MwebHostPodsPage($statuses: [PodRowStatus!], $lifecycle: PodLifecycle, $query: TableQueryInput) {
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
`;

/** Every tab's count in one request — the numbers each tab and the Studio show. */
export const MWEB_HOST_POD_COUNTS = gql`
  query MwebHostPodCounts {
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
`;

/** The counts query's fields — one per tab key (@duncit/utils HOST_POD_TABS). */
export const HOST_POD_COUNT_FIELDS = ['upcoming', 'live', 'past', 'waiting', 'rejected', 'saved'] as const;

export type HostPodCounts = Record<(typeof HOST_POD_COUNT_FIELDS)[number], { total: number } | null>;

/** One row of MWEB_HOST_PODS_PAGE — what the rows, their menus and dialogs read. */
export interface HostPodsPageRow extends HostPodTarget {
  pod_id?: string | null;
  club_id?: string | null;
  club_slug?: string | null;
  pod_mode?: string | null;
  seats_taken?: number | null;
  location_id?: string | null;
  zone_name?: string | null;
  place_label?: string | null;
  venue_offer_status?: string | null;
  venue_decline_reason?: string | null;
  /** Set when the pod is at the host's own venue, which Duncit reviews. */
  host_venue?: { name: string } | null;
  is_active?: boolean | null;
  completed_at?: string | null;
  created_at?: string | null;
}
