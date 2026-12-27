import { gql } from '@apollo/client';

/** The live pods around a point, with what a pin and its drawer card draw — nothing more. */
export const NEARBY_PODS = gql`
  query NearbyPods($input: NearbyPodsInput!) {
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
        pod_attendees
        seats_taken
        no_of_spots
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
        place_label
        place_detail
      }
    }
  }
`;

/** The header city's name, to centre the map on it when the device location is off. */
export const NEARBY_CITY = gql`
  query NearbyCity($id: ID!) {
    location(location_doc_id: $id) {
      id
      city
      state
      country
    }
  }
`;

export interface NearbyPodData {
  id: string;
  pod_id: string;
  pod_title: string;
  club_slug: string;
  host_names?: string[] | null;
  [field: string]: unknown;
}

export interface NearbyPodsData {
  nearbyPods: { distance_km: number; lat: number; lng: number; pod: NearbyPodData }[];
}

export interface NearbyCityData {
  location: { id: string; city: string; state: string; country: string } | null;
}
