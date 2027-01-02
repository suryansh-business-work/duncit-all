export const externalVenueTypeDefs = /* GraphQL */ `
  "A place hosts have used that Duncit has not onboarded, across all their pods there."
  type ExternalVenueRow {
    "Opens this venue in externalVenue; one of its pods' document ids."
    id: ID!
    "The venue's name as the latest host typed it."
    name: String!
    "The address as typed; empty when the host only picked the Google place."
    address: String!
    city_name: String!
    google_place_id: String
    pods_count: Int!
    hosts_count: Int!
    "Seats booked across its pods."
    booked_seats: Int!
    "Seats checked in across its pods."
    attended_seats: Int!
    "Review status of the latest pod sent there."
    latest_status: HostVenueReviewStatus!
    first_used_at: String!
    last_used_at: String!
  }

  type ExternalVenueTable {
    rows: [ExternalVenueRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One external venue in full."
  type ExternalVenue {
    row: ExternalVenueRow!
    landmark: String!
    "Opens the place in Google Maps."
    maps_url: String!
    "Photos its hosts uploaded."
    image_urls: [String!]!
  }

  "A pod held at an external venue."
  type ExternalVenuePodRow {
    "The pod's document id."
    id: ID!
    pod_code: String!
    pod_title: String!
    host_name: String!
    club_name: String!
    club_admin_names: [String!]!
    pod_date_time: String!
    booked_seats: Int!
    attended_seats: Int!
    review_status: HostVenueReviewStatus!
    cancelled: Boolean!
  }

  type ExternalVenuePodTable {
    rows: [ExternalVenuePodRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "Venues console: places hosts use that are not onboarded, one row per place."
    externalVenuesTable(query: TableQueryInput): ExternalVenueTable!
    "Venues console: one external venue's details and totals."
    externalVenue(id: ID!): ExternalVenue!
    "Venues console: the pods held at one external venue, with host, club admins and attendance."
    externalVenuePodsTable(id: ID!, query: TableQueryInput): ExternalVenuePodTable!
  }
`;
