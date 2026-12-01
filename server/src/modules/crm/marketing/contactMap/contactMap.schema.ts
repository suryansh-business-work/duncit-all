export const contactMapTypeDefs = /* GraphQL */ `
  "What another record added to a person of an audience."
  enum FoundContactKind {
    EMAIL
    "A WhatsApp number."
    NUMBER
    INSTAGRAM
    "The Duncit account they have."
    ACCOUNT
  }

  "What the person and the other record have in common. A shared name is never enough."
  enum FoundContactVia {
    NUMBER
    EMAIL
    INSTAGRAM
  }

  "Where the other record is, the most trusted first."
  enum FoundContactSource {
    "A Duncit account, from User Management."
    USER
    VENUE_LEAD
    HOST_LEAD
    ECOMM_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
    "A lead of Marketing › Leads."
    MARKETING_LEAD
    "A profile of Marketing › Instagram Leads."
    INSTAGRAM_LEAD
    "An Instagram chat the person wrote the contact in."
    INSTAGRAM_CHAT
    HOST
    "The owner of a venue."
    VENUE
  }

  """
  One contact somebody in an audience was missing, found in another record of
  the same person. Email addresses and numbers are masked unless the viewer may
  read the CRM.
  """
  type FoundContact {
    id: ID!
    "USER, or the kind of lead they are."
    member_type: String!
    member_id: ID!
    name: String!
    found: FoundContactKind!
    "An address, a number with its country code, an Instagram handle, or the id of an account."
    value: String!
    via: FoundContactVia!
    source: FoundContactSource!
    "The other record. Null, and its name empty, when it is a CRM lead and the viewer has no CRM audience."
    source_id: ID
    source_name: String!
    found_at: String!
  }

  type FoundContactPage {
    rows: [FoundContact!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type FoundContactKindCount {
    found: FoundContactKind!
    count: Int!
  }

  type FoundContactSourceCount {
    source: FoundContactSource!
    count: Int!
  }

  """
  What the contact mapping found for a saved audience: people who lacked an
  email address, a WhatsApp number, an Instagram or an account, and have one in
  another record. A campaign to the list uses a found address or number as if it
  were the person's own; everybody who opted out is still left out.
  """
  type AudienceContactMap {
    list_id: ID!
    "When everybody in the list was last looked up. Null when they never were."
    checked_at: String
    "How many people gained something."
    people: Int!
    "How many of them since somebody last marked the mapping as seen."
    new_people: Int!
    found: [FoundContactKindCount!]!
    sources: [FoundContactSourceCount!]!
  }

  extend type AudienceList {
    "What the contact mapping has found for this list so far. It is not looked up again for this."
    contact_map: AudienceContactMap!
  }

  extend type AudienceMember {
    "What the contact mapping found for this person. Only on the members of a saved list."
    found_contacts: [FoundContact!]
  }

  extend type CrmAudienceLead {
    "What the contact mapping found for this lead. Only on the members of a saved list."
    found_contacts: [FoundContact!]
  }

  extend type Query {
    "What the contact mapping found for a saved list, looked up again first when it is more than an hour old."
    audienceContactMap(list_id: ID!): AudienceContactMap!
    "Every contact the mapping found for a saved list."
    audienceContactsTable(list_id: ID!, query: TableQueryInput): FoundContactPage!
  }

  extend type Mutation {
    "Look up everybody in a saved list again, now. Changes no account and no lead."
    refreshAudienceContacts(list_id: ID!): AudienceContactMap!
    "Say that what the mapping newly found for a list has been read."
    markAudienceContactsSeen(list_id: ID!): AudienceContactMap!
  }
`;
