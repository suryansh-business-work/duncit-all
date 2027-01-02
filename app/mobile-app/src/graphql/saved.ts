import { gql } from '@/generated/graphql';

/**
 * The viewer's saved pods with server-side search + category filter (matches the
 * selected node and its sub-categories) + sort. Selects the pod fields a compact
 * saved row words itself from. RN twin of mWeb's SAVED_ITEMS.
 */
export const MySavedPodsDocument = gql(`
  query MobileMySavedPods($search: String, $categoryId: ID, $sort: SavedPodSort) {
    mySavedPods(search: $search, category_id: $categoryId, sort: $sort) {
      id
      pod_id
      pod_title
      pod_description
      pod_date_time
      pod_end_date_time
      zone_name
      pod_type
      pod_amount
      mandatory_charges_total
      no_of_spots
      pod_attendees
      seats_taken
      host_names
      pod_images_and_videos {
        url
        type
      }
      club_id
      club_slug
      pod_mode
      place_label
      place_detail
    }
  }
`);
