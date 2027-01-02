import { gql } from '@apollo/client';
import type { HostVenueReviewStatus } from '../../pods/host-venue-reviews/queries';

export interface ExternalVenueRow {
  id: string;
  name: string;
  address: string;
  city_name: string;
  google_place_id: string | null;
  pods_count: number;
  hosts_count: number;
  booked_seats: number;
  attended_seats: number;
  latest_status: HostVenueReviewStatus;
  first_used_at: string;
  last_used_at: string;
}

export interface ExternalVenue {
  row: ExternalVenueRow;
  landmark: string;
  maps_url: string;
  image_urls: string[];
}

export interface ExternalVenuePodRow {
  id: string;
  pod_code: string;
  pod_title: string;
  host_name: string;
  club_name: string;
  club_admin_names: string[];
  pod_date_time: string;
  booked_seats: number;
  attended_seats: number;
  review_status: HostVenueReviewStatus;
  cancelled: boolean;
}

const ROW_FIELDS = gql`
  fragment ExternalVenueRowFields on ExternalVenueRow {
    id
    name
    address
    city_name
    google_place_id
    pods_count
    hosts_count
    booked_seats
    attended_seats
    latest_status
    first_used_at
    last_used_at
  }
`;

export const EXTERNAL_VENUES_TABLE = gql`
  query ExternalVenuesTable($query: TableQueryInput) {
    externalVenuesTable(query: $query) {
      rows {
        ...ExternalVenueRowFields
      }
      total
      page
      page_size
    }
  }
  ${ROW_FIELDS}
`;

export const EXTERNAL_VENUE = gql`
  query ExternalVenue($id: ID!) {
    externalVenue(id: $id) {
      row {
        ...ExternalVenueRowFields
      }
      landmark
      maps_url
      image_urls
    }
  }
  ${ROW_FIELDS}
`;

export const EXTERNAL_VENUE_PODS_TABLE = gql`
  query ExternalVenuePodsTable($id: ID!, $query: TableQueryInput) {
    externalVenuePodsTable(id: $id, query: $query) {
      rows {
        id
        pod_code
        pod_title
        host_name
        club_name
        club_admin_names
        pod_date_time
        booked_seats
        attended_seats
        review_status
        cancelled
      }
      total
      page
      page_size
    }
  }
`;
