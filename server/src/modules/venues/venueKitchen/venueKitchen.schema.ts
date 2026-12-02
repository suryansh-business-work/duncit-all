export const venueKitchenTypeDefs = /* GraphQL */ `
  "A venue's staff order screen. Each has its own link, its own sign-in and its own powers."
  enum VenueKitchenRole {
    "Every order with money and phone numbers, every step, and today's sales."
    OWNER
    "Every order with money and phone numbers, every step up to served."
    MANAGER
    "Dishes only; accepts, starts and readies orders."
    CHEF
    "Dishes only, display only — for the kitchen TV."
    KITCHEN
  }

  "One role's screen login of a venue. The password is never sent back."
  type VenueKitchenLogin {
    role: VenueKitchenRole!
    "Empty until the owner sets this role's login."
    email: String!
    configured: Boolean!
    last_sign_in_at: String
  }

  "What a screen link's sign-in shows before anybody signs in."
  type VenueKitchenScreen {
    venue_id: ID!
    venue_name: String!
    role: VenueKitchenRole!
    "False until the owner sets this role's login."
    ready: Boolean!
  }

  "A signed-in screen. Keep the session on the device; the board's calls take it."
  type VenueKitchenSession {
    session: String!
    expires_at: String!
    venue_name: String!
    role: VenueKitchenRole!
  }

  type VenueKitchenOrderLine {
    name: String!
    diet: VenueFoodDiet!
    quantity: Int!
    "Rupees; null for a role that does not see money."
    line_total: Float
  }

  "A paid order still with the kitchen, as one role's screen sees it."
  type VenueKitchenOrder {
    id: ID!
    order_no: String!
    status: VenueFoodOrderStatus!
    table_label: String!
    note: String!
    customer_name: String!
    "Null for a role that does not see phone numbers."
    customer_phone: String
    items: [VenueKitchenOrderLine!]!
    "Rupees; null for a role that does not see money."
    total: Float
    currency_symbol: String!
    "When the money arrived — what the wait is counted from."
    paid_at: String
    created_at: String!
  }

  "Today's paid orders in the admin's time zone. Revenue leaves out cancelled orders."
  type VenueKitchenToday {
    orders: Int!
    served: Int!
    "Rupees."
    revenue: Float!
    currency_symbol: String!
  }

  type VenueKitchenBoard {
    venue_name: String!
    role: VenueKitchenRole!
    "The server's clock, so a screen counts waits right even when its own clock drifts."
    server_time: String!
    "Oldest first; at most 100."
    orders: [VenueKitchenOrder!]!
    "The steps this screen's role may move an order to; empty for a display-only screen. The screen draws a button only for these."
    moves_to: [VenueFoodOrderStatus!]!
    "Null unless the role sees today's numbers."
    today: VenueKitchenToday
  }

  input SetVenueKitchenLoginInput {
    venue_id: ID!
    role: VenueKitchenRole!
    "Up to 254 characters. Stored lower case."
    email: String!
    "8 to 100 characters."
    password: String!
  }

  input SignInVenueKitchenInput {
    venue_id: ID!
    role: VenueKitchenRole!
    email: String!
    password: String!
  }

  extend type Query {
    "Venue owner / venues console: the four screen logins of one venue."
    venueKitchenLogins(venue_id: ID!): [VenueKitchenLogin!]!
    "Public: the venue and role a screen link names, for its sign-in. Null for a venue that does not exist."
    venueKitchenScreen(venue_id: ID!, role: VenueKitchenRole!): VenueKitchenScreen
    "A signed-in screen: its venue's paid orders still with the kitchen. KITCHEN_SESSION_ENDED once it is signed out."
    venueKitchenBoard(session: String!): VenueKitchenBoard!
  }

  extend type Mutation {
    "Venue owner / venues console: set or change one role's screen login. Every screen of that role signs out."
    setVenueKitchenLogin(input: SetVenueKitchenLoginInput!): VenueKitchenLogin!
    "Venue owner / venues console: remove one role's screen login. Every screen of that role signs out."
    removeVenueKitchenLogin(venue_id: ID!, role: VenueKitchenRole!): VenueKitchenLogin!
    "Public: sign a screen in with the role's e-mail and password. Rate-limited."
    signInVenueKitchen(input: SignInVenueKitchenInput!): VenueKitchenSession!
    "A signed-in screen: move one of its venue's paid orders a step forward, if its role may."
    moveVenueKitchenOrder(session: String!, order_id: ID!, status: VenueFoodOrderStatus!): VenueKitchenOrder!
  }
`;
