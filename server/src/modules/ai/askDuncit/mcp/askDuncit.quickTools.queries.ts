import gql from 'graphql-tag';

/**
 * What the quick tools and the live context read, each as the person through
 * Apollo. Only the fields an answer uses: a list never asks for a field that
 * would be looked up row by row.
 */

export const PODS = gql`
  query AskDuncitPods($filter: PodFilterInput) {
    pods(filter: $filter) {
      id
      pod_id
      pod_title
      pod_date_time
      pod_end_date_time
      pod_type
      pod_amount
      pod_mode
      pod_hashtag
      seats_taken
      no_of_spots
      host_names
      club_slug
      place_label
      locality
    }
  }
`;

export const POD_BY_ID = gql`
  query AskDuncitPod($id: ID!) {
    pod(pod_doc_id: $id) {
      id
      pod_id
      pod_title
      pod_date_time
      pod_end_date_time
      pod_type
      pod_amount
      pod_mode
      pod_hashtag
      seats_taken
      no_of_spots
      host_names
      club_slug
      place_label
      place_detail
      locality
      pod_description
      pod_info
      what_this_pod_offers
      available_perks
      payment_terms
      is_active
    }
  }
`;

export const POD_BY_SLUGS = gql`
  query AskDuncitPodBySlugs($club: String!, $pod: String!) {
    podBySlugs(club_slug: $club, pod_slug: $pod) {
      id
      pod_id
      pod_title
      pod_date_time
      pod_end_date_time
      pod_type
      pod_amount
      pod_mode
      pod_hashtag
      seats_taken
      no_of_spots
      host_names
      club_slug
      place_label
      place_detail
      locality
      pod_description
      pod_info
      what_this_pod_offers
      available_perks
      payment_terms
      is_active
    }
  }
`;

export const MY_BOOKINGS = gql`
  query AskDuncitMyBookings {
    myPodMemberships(status: JOINED) {
      id
      seats
      status
      pod {
        id
        pod_id
        pod_title
        pod_date_time
        pod_end_date_time
        pod_type
        pod_amount
        pod_mode
        pod_hashtag
        seats_taken
        no_of_spots
        host_names
        club_slug
        place_label
        locality
      }
    }
  }
`;

export const CLUBS = gql`
  query AskDuncitClubs($filter: ClubFilterInput) {
    clubs(filter: $filter) {
      id
      club_id
      club_name
      club_description
      locality
      followers_count
      is_verified
    }
  }
`;

export const MY_PROFILE = gql`
  query AskDuncitMyProfile {
    me {
      first_name
      last_name
      username
      email
      is_email_verified
      phone_extension
      phone_number
      is_phone_verified
      dob
      gender
      city
      state
      locale
      bio
      profile_visibility
      followers_count
      following_count
      created_at
    }
  }
`;

/** Never the phone or email: those are read only when the person asks (my_profile). */
export const SNAPSHOT_PROFILE = gql`
  query AskDuncitSnapshotProfile {
    me {
      username
      city
      state
      roles
      selected_location_id
      is_email_verified
      is_phone_verified
      profile_visibility
      followers_count
      following_count
    }
  }
`;

export const SNAPSHOT_COINS = gql`
  query AskDuncitSnapshotCoins {
    myCoinBalance {
      balance
    }
  }
`;

export const SNAPSHOT_HEALTH = gql`
  query AskDuncitSnapshotHealth {
    myAccountHealth {
      total_score
      band
    }
  }
`;

export const SNAPSHOT_UNREAD = gql`
  query AskDuncitSnapshotUnread {
    myUnreadNotificationCount
  }
`;

export const CURRENCY = gql`
  query AskDuncitCurrency {
    publicFinanceSettings {
      currency_symbol
    }
  }
`;

export const CITY = gql`
  query AskDuncitCity($id: ID!) {
    location(location_doc_id: $id) {
      id
      location_name
      city
    }
  }
`;
