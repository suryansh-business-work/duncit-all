import { gql } from '@/generated/graphql';

/**
 * Discover pods near you: the live pods within a radius of a point, with what
 * a pin and the pod card in its panel draw. The pod fields are the Home rail's
 * (HomePodsDocument), so the same PodCard renders them. A document of its own:
 * a server older than `nearbyPods` fails only this screen's request.
 * mWeb twin: pages/discover-nearby/queries.ts.
 */
export const NearbyPodsDocument = gql(`
  query MobileNearbyPods($input: NearbyPodsInput!) {
    nearbyPods(input: $input) {
      distance_km
      lat
      lng
      pod {
        id
        pod_id
        pod_title
        pod_date_time
        pod_end_date_time
        pod_type
        pod_amount
        mandatory_charges_total
        no_of_spots
        pod_attendees
        seats_taken
        attendance {
          attended_seats
        }
        host_names
        pod_images_and_videos {
          url
          type
        }
        club_id
        club_slug
        location_id
        pod_mode
        place_label
        place_detail
        locality
      }
    }
  }
`);
