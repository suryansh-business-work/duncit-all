import { gql } from '@/generated/graphql';

/**
 * Club Admin › Your Clubs › Hosts on the phone — the twin of the Partners
 * console's /club-admin/clubs/:clubId/hosts pages (rule 27), on the same root
 * fields. Every read is club-scoped by the server: it proves the caller
 * administers the club before reading a single host, so a club id in a deep
 * link cannot widen it. Selections are written out in full because the mobile
 * codegen reads these templates statically.
 */

/** Counts over EVERY host of the club, for the header and the inactive-hosts notice. */
export const ClubAdminClubHostsSummaryDocument = gql(`
  query MobileClubAdminClubHostsSummary($club_id: ID!) {
    clubAdminClubHostsSummary(club_id: $club_id) {
      club_name
      host_count
      inactive_count
      inactivity_days
    }
  }
`);

/** One page of the club's hosts, searched and paged on the server. */
export const ClubAdminClubHostsTableDocument = gql(`
  query MobileClubAdminClubHostsTable($club_id: ID!, $query: TableQueryInput) {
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
        engagement_status_label
      }
    }
  }
`);

/** One host of the club in full. Null when the user does not host this club. */
export const ClubAdminHostDetailDocument = gql(`
  query MobileClubAdminHostDetail($club_id: ID!, $user_id: ID!) {
    clubAdminHostDetail(club_id: $club_id, user_id: $user_id) {
      club_name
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
      inactivity_days
      engagement_status_key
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
`);

/** Files the host under an engagement status; the server accepts only an active status for a real host of the club. */
export const SetClubHostEngagementDocument = gql(`
  mutation MobileSetClubHostEngagement(
    $club_id: ID!
    $host_user_id: ID!
    $status_key: String!
    $note: String
  ) {
    setClubHostEngagement(
      club_id: $club_id
      host_user_id: $host_user_id
      status_key: $status_key
      note: $note
    ) {
      host_user_id
      status_key
      updated_at
    }
  }
`);

/**
 * The host's pods in this club, one lifecycle bucket at a time (the Upcoming /
 * Past tabs): the club's own pods table pinned to the host. The same row
 * fields the club's pods list selects, so the same row renders them.
 */
export const ClubAdminHostPodsTableDocument = gql(`
  query MobileClubAdminHostPodsTable(
    $club_id: ID
    $query: TableQueryInput
    $lifecycle: PodLifecycle
  ) {
    clubAdminPodsTable(club_id: $club_id, query: $query, lifecycle: $lifecycle) {
      total
      rows {
        id
        pod_id
        club_slug
        pod_title
        pod_date_time
        no_of_spots
        seats_taken
        host_names
        is_active
        is_deleted
        completed_at
        venue_approval_status
        place_label
        pod_type
        pod_amount
        attendance {
          attended_seats
          booked_seats
          recorded
        }
      }
    }
  }
`);
