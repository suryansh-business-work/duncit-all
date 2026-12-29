export const marketingConsentTypeDefs = /* GraphQL */ `
  enum MarketingChannel {
    EMAIL
    WHATSAPP
    "Offers and news as phone or browser notifications. Booking updates and messages are not marketing."
    PUSH
  }

  "Where the signed-in person stands on marketing on one channel, and whether they ever said yes."
  type MarketingConsent {
    channel: MarketingChannel!
    "False when there is no address or number to write to."
    reachable: Boolean!
    "Whether marketing reaches them on this channel today."
    enabled: Boolean!
    "Whether they said yes themselves. False on a channel that was simply on from before they were asked."
    agreed: Boolean!
    agreed_at: String
    "Where they said yes: MWEB, NATIVE, WEBSITE or PORTAL. Empty when not agreed or not recorded."
    source: String!
    "The words they said yes to, as they read that day. Empty when it was not recorded."
    wording: String!
    "Fingerprint of those words."
    wording_version: String!
  }

  "The channels where a yes belongs to an address or a number, account or not."
  enum ConsentAddressChannel {
    EMAIL
    WHATSAPP
  }

  "How somebody gave the team their answer."
  enum ConsentProofSource {
    FORM
    EVENT
    IN_PERSON
    PHONE_CALL
    CHAT
    EMAIL_REPLY
    OTHER
  }

  "One yes or no on record."
  type AddressConsentEntry {
    agreed: Boolean!
    "What happened: SIGNUP, SETTINGS, REPLY_KEYWORD, TEAM_RECORDED and the like. Empty when not recorded."
    trigger: String!
    source: String!
    "The words they were shown. Empty for a reply or a team record."
    wording: String!
    "Only on an answer the team recorded."
    proof_source: ConsentProofSource
    proof: String!
    recorded_by_name: String!
    created_at: String!
  }

  "Where one email address or WhatsApp number stands on marketing."
  type AddressConsent {
    channel: ConsentAddressChannel!
    address: String!
    "Their last answer is yes, and nothing since stops marketing to them."
    agreed: Boolean!
    "They asked to stop. Only they can turn it back on."
    opted_out: Boolean!
    "WhatsApp: the CRM flagged the number do not campaign."
    do_not_campaign: Boolean!
    "Newest first."
    history: [AddressConsentEntry!]!
  }

  input RecordConsentInput {
    channel: ConsentAddressChannel!
    "An email address, or a WhatsApp number with its country code."
    address: String!
    agreed: Boolean!
    proof_source: ConsentProofSource!
    "How you know: where, when and what they said. 10 to 500 characters."
    proof: String!
  }

  extend type Query {
    "The signed-in person's marketing choices, one row per channel."
    myMarketingConsents: [MarketingConsent!]!
    "Marketing team: where an address or number stands, and every answer on record."
    addressConsent(channel: ConsentAddressChannel!, address: String!): AddressConsent!
  }

  extend type Mutation {
    "Say yes or no to marketing on one channel, for the signed-in person only."
    setMyMarketingConsent(channel: MarketingChannel!, agreed: Boolean!): [MarketingConsent!]!
    "Marketing team: write down a yes or no somebody gave, with the proof. A yes is refused for anybody who asked to stop."
    recordAddressConsent(input: RecordConsentInput!): AddressConsent!
  }
`;
