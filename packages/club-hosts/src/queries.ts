import { gql } from '@apollo/client';

/**
 * Club-scoped server-side: the server proves the caller administers this club
 * before reading a single host, so a club id in the URL cannot widen it.
 */
export const CLUB_ADMIN_CLUB_HOSTS_TABLE = gql`
  query ClubAdminClubHostsTable($club_id: ID!, $query: TableQueryInput) {
    clubAdminClubHostsTable(club_id: $club_id, query: $query) {
      total
      rows {
        user_id
        name
        photo_url
        phone
        whatsapp
        email
        last_pod_at
        completed_this_month
        upcoming_count
        monthly_target
        score
        is_inactive
        engagement_status_key
        engagement_status_label
      }
    }
  }
`;

export const CLUB_ADMIN_CLUB_HOSTS_SUMMARY = gql`
  query ClubAdminClubHostsSummary($club_id: ID!) {
    clubAdminClubHostsSummary(club_id: $club_id) {
      club_id
      club_name
      host_count
      inactive_count
      inactivity_days
      monthly_pod_target
    }
  }
`;

/** Null when the user does not host this club; FORBIDDEN when the caller does not administer it. */
export const CLUB_ADMIN_HOST_DETAIL = gql`
  query ClubAdminHostDetail($club_id: ID!, $user_id: ID!) {
    clubAdminHostDetail(club_id: $club_id, user_id: $user_id) {
      user_id
      club_id
      club_name
      name
      photo_url
      phone
      whatsapp
      email
      last_pod_at
      days_since_last_pod
      completed_this_month
      upcoming_count
      monthly_target
      score
      is_inactive
      inactivity_days
      engagement_status_key
      engagement_status_label
      engagement_note
      engagement_updated_at
      statuses {
        key
        label
        is_active
      }
      score_history {
        period
        completed
        target
        score
      }
    }
  }
`;

export const SET_CLUB_HOST_ENGAGEMENT = gql`
  mutation SetClubHostEngagement($club_id: ID!, $host_user_id: ID!, $status_key: String!, $note: String) {
    setClubHostEngagement(club_id: $club_id, host_user_id: $host_user_id, status_key: $status_key, note: $note) {
      host_user_id
      status_key
      status_label
      note
      updated_at
    }
  }
`;

/**
 * The host's pods in this club, one lifecycle bucket at a time (the Upcoming /
 * Past tabs). Only the fields the pods lists read — not the wide editor
 * fragment the club's own pods page selects.
 */
export const CLUB_ADMIN_HOST_PODS_TABLE = gql`
  query ClubAdminHostPodsTable($club_id: ID, $query: TableQueryInput, $lifecycle: PodLifecycle) {
    clubAdminPodsTable(club_id: $club_id, query: $query, lifecycle: $lifecycle) {
      total
      rows {
        id
        pod_title
        club_id
        venue_id
        pod_mode
        pod_date_time
        pod_amount
        pod_attendees
        no_of_spots
        attendance {
          attended_seats
          booked_seats
          recorded
        }
        is_active
        is_deleted
        completed_at
        venue_approval_status
      }
    }
  }
`;

/** Venue names for the pods table's Place column — the same public list the club's pods page reads. */
export const CLUB_HOST_VENUE_NAMES = gql`
  query ClubHostVenueNames {
    publicVenues {
      id
      venue_name
    }
  }
`;
