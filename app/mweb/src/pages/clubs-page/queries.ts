import { gql } from '@apollo/client';

export const ALL_CLUBS = gql`
  query AllClubs($locationId: ID, $locality: String) {
    superCategories: categories(filter: { level: SUPER }) {
      id
      slug
    }
    locations {
      id
      location_name
      city
      location_image
    }
    clubs(filter: { is_active: true, location_id: $locationId, locality: $locality }) {
      id
      club_id
      club_name
      club_description
      category_id
      super_category_id
      matches_interests
      location_id
      locality
      club_feature_images_and_videos {
        url
        type
      }
      followers_count
      is_verified
    }
    pods(filter: { is_active: true }) {
      id
      pod_id
      club_id
      club_slug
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
      pod_images_and_videos {
        url
        type
      }
    }
  }
`;
