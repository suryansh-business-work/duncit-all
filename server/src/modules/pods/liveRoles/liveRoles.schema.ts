export const liveRolesTypeDefs = /* GraphQL */ `
  "Someone to reach about a live pod."
  type LiveContact {
    user_id: ID
    name: String!
    photo_url: String
    "Only sent to the pod's host, venue and club admin. Null for a plain attendee."
    phone: String
  }

  "One pod that is on now (or, for a ticket holder, about to start)."
  type LivePodSummary {
    pod_id: ID!
    title: String!
    image_url: String
    venue_name: String
    space_name: String
    starts_at: String!
    ends_at: String
    "People booked in (seats)."
    guest_count: Int!
    "People marked present (seats)."
    attended_count: Int!
    "Who is booked in. Empty in the attending list."
    guest_names: [String!]!
    host: LiveContact
    venue: LiveContact
    club_admin: LiveContact
  }

  "The signed-in person's live pods, one list per part they play."
  type MyLiveRoles {
    "Pods running now that they host."
    hosting: [LivePodSummary!]!
    "Pods running now at venues they own."
    venue: [LivePodSummary!]!
    "Pods running now in clubs they administer."
    club_admin: [LivePodSummary!]!
    "Pods they hold a ticket for, from 5 hours before the start until the end."
    attending: [LivePodSummary!]!
  }

  extend type Query {
    "What is live for the signed-in person right now, as host, venue, club admin and ticket holder."
    myLiveRoles: MyLiveRoles!
  }
`;
