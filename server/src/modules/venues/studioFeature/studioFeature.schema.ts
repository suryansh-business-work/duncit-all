export const studioFeatureTypeDefs = /* GraphQL */ `
  extend type Query {
    "Signed-in venue owner: the keys of the Venue Studio options they switched off. Empty = every option shows."
    myHiddenVenueOptions: [String!]!
  }

  extend type Mutation {
    """
    Signed-in venue owner: show or hide one optional Venue Studio option (posters, rented items, the food desk, Venue Smart).
    It only tidies the owner's own menu on every app; nothing stops working. Setup, bookings, requests and money always show, so those are refused.
    Answers with the options now hidden.
    """
    setMyVenueOption(option_key: String!, shown: Boolean!): [String!]!
  }
`;
