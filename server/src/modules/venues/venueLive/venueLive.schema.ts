export const venueLiveTypeDefs = /* GraphQL */ `
  "How a venue's live camera pictures may travel from the camera phone to whoever watches."
  enum VenueLiveMode {
    "Straight over the venue's Wi-Fi when both phones are on it, else through Duncit. The default."
    AUTO
    "Only between phones on the venue's own Wi-Fi. No picture goes through Duncit."
    LOCAL_ONLY
    "Nobody can watch live. Counting goes on."
    OFF
  }

  "A venue's live view setting. Pictures are never stored, whichever way they travel."
  type VenueLiveSettings {
    venue_id: ID!
    mode: VenueLiveMode!
    "Who chose it: Owner, Duncit staff or the manager device's name; empty while it is the default."
    changed_by: String!
    updated_at: String
  }

  extend type Query {
    "Venue owner, a manager device or Duncit staff: how the venue's live camera pictures may travel."
    venueLiveSettings(venue_id: ID!, deviceSession: String): VenueLiveSettings!
  }

  extend type Mutation {
    "Venue owner, a manager device or Duncit staff: choose how live camera pictures may travel. Anyone watching follows it at once. Only the owner and manager devices can watch; Duncit staff cannot."
    setVenueLiveMode(venue_id: ID!, mode: VenueLiveMode!, deviceSession: String): VenueLiveSettings!
  }
`;
