export const clubTypeDefs = /* GraphQL */ `
  type ClubMedia {
    url: String!
    type: CategoryMediaType!
  }

  input ClubMediaInput {
    url: String!
    type: CategoryMediaType
  }

  type ClubActor {
    id: ID!
    name: String!
    avatar_url: String
    """
    Contact details lifted from the person's profile. Only a club's assigned
    admins carry these — they are the club's point of contact. Null on hosts,
    and null for any field the profile leaves empty.
    """
    email: String
    """
    Dialable number with its extension when stored (e.g. "+91 9876543210").
    """
    phone: String
    """
    WhatsApp number with its extension — the client strips non-digits to build
    the wa.me link. Null when the admin has no WhatsApp number on file.
    """
    whatsapp: String
  }

  type ClubFaq {
    question: String!
    answer: String!
  }

  input ClubFaqInput {
    question: String!
    answer: String!
  }

  type ClubRating {
    id: ID!
    user_id: ID!
    user_name: String
    user_photo: String
    stars: Int!
    comment: String
    created_at: String!
  }

  type Club {
    id: ID!
    club_id: String!
    club_name: String!
    club_description: String
    club_feature_images_and_videos: [ClubMedia!]!
    club_whats_app_community_link: String
    club_whats_app_announcement_link: String
    club_whats_app_group_link: String
    club_moments: [ClubMedia!]!
    "Admin-authored Club Detail page content, each rendered as bullets."
    who_we_are: [String!]!
    what_we_do: [String!]!
    perks: [String!]!
    values: [String!]!
    faqs: [ClubFaq!]!
    "Deprecated hand-picked venue links; venues now auto-match by location + category."
    meetup_venues_id: [String!]!
    "City the club operates in (ref Location)."
    location_id: ID
    "Optional locality/zone within the club's city."
    locality: String!
    "APPROVED, active venues that match this club by location + Super/Sub category."
    matched_venues: [Venue!]!
    "How many venues auto-match this club (location + category)."
    matched_venues_count: Int!
    "Open (AVAILABLE, not yet started) slots across the matched venues; 0 means a physical pod cannot be booked here yet."
    available_slots_count: Int!
    "Hosts explicitly linked by an admin (Bug 5)."
    host_ids: [ID!]!
    "Resolved host profiles — linked hosts, or the hosts of the club's pods as a fallback."
    hosts: [ClubActor!]!
    "Users who administer this club (assigned by an admin) — the CLUB_ADMIN scope."
    admin_user_ids: [ID!]!
    "Resolved profiles of the club's assigned admins."
    club_admins: [ClubActor!]!
    "How many users follow this club."
    followers_count: Int!
    category_id: ID
    super_category_id: ID
    "True when the club is on something the caller picked in the sign-up survey."
    matches_interests: Boolean!
    "Verified badge for official clubs (explore item 15)."
    is_verified: Boolean!
    is_active: Boolean!
    """
    An admin took this club — and every pod in it — off every member-facing
    surface. Distinct from is_active, the Draft flag.
    """
    is_hidden: Boolean!
    "Why the club was hidden. Consoles only — every other audience reads null."
    hidden_reason: String
    hidden_at: String
    "Average star rating (1-5) across all user ratings. 0 when no ratings yet."
    rating: Float!
    "Total number of user ratings submitted."
    ratings_count: Int!
    created_at: String!
    updated_at: String!
  }

  "Server-side table page for the shared table engine (clubsTable)."
  type ClubTablePage {
    rows: [Club!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input ClubFilterInput {
    search: String
    category_id: ID
    super_category_id: ID
    location_id: ID
    "Narrow to a locality/zone within the city."
    locality: String
    is_verified: Boolean
    is_active: Boolean
  }

  input CreateClubInput {
    club_id: String
    club_name: String!
    club_description: String
    club_feature_images_and_videos: [ClubMediaInput!]
    club_whats_app_community_link: String
    club_whats_app_announcement_link: String
    club_whats_app_group_link: String
    club_moments: [ClubMediaInput!]
    who_we_are: [String!]
    what_we_do: [String!]
    perks: [String!]
    values: [String!]
    faqs: [ClubFaqInput!]
    meetup_venues_id: [String!]
    location_id: ID
    locality: String
    host_ids: [ID!]
    admin_user_ids: [ID!]
    category_id: ID
    super_category_id: ID
    is_verified: Boolean
    is_active: Boolean
  }

  input UpdateClubInput {
    club_name: String
    club_description: String
    club_feature_images_and_videos: [ClubMediaInput!]
    club_whats_app_community_link: String
    club_whats_app_announcement_link: String
    club_whats_app_group_link: String
    club_moments: [ClubMediaInput!]
    who_we_are: [String!]
    what_we_do: [String!]
    perks: [String!]
    values: [String!]
    faqs: [ClubFaqInput!]
    meetup_venues_id: [String!]
    location_id: ID
    locality: String
    host_ids: [ID!]
    admin_user_ids: [ID!]
    category_id: ID
    super_category_id: ID
    is_verified: Boolean
    is_active: Boolean
  }

  extend type Query {
    clubs(filter: ClubFilterInput): [Club!]!
    clubsTable(query: TableQueryInput): ClubTablePage!
    club(club_doc_id: ID!): Club
    clubBySlug(club_slug: String!): Club
    clubRatings(club_doc_id: ID!): [ClubRating!]!
    """
    People who follow this club — the list behind followers_count, so the count
    on the club page can open the members it is counting.
    """
    clubFollowers(club_doc_id: ID!): [PublicProfile!]!
  }

  extend type Mutation {
    createClub(input: CreateClubInput!): Club!
    updateClub(club_doc_id: ID!, input: UpdateClubInput!): Club!
    deleteClub(club_doc_id: ID!): Boolean!
    """
    Hide a club from every member-facing surface, or show it again. A reason is
    required to hide. Every pod of the club is hidden and shown with it; a pod an
    admin hid on its own stays hidden when the club comes back.
    """
    setClubHidden(club_doc_id: ID!, hidden: Boolean!, reason: String): Club!
    "Submit or update a star rating (1-5) on a club. Requires authentication."
    addClubRating(club_doc_id: ID!, stars: Int!, comment: String): Club!
  }
`;
