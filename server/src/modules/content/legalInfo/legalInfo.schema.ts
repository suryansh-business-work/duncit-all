export const legalInfoTypeDefs = /* GraphQL */ `
  """
  The company behind Duncit, as the law wants it published. Readable by anyone.
  A field nobody has filled in is blank, never guessed.
  """
  type LegalInfo {
    "The name it is registered under."
    legal_name: String!
    "Private limited company, LLP, sole proprietorship."
    entity_type: String!
    "CIN, LLPIN, Udyam or shop registration number."
    registration_no: String!
    "Blank while it is not GST registered."
    gstin: String!
    registered_address: String!
    "Where it works from, when that is not the registered address."
    business_address: String!
    support_email: String!
    support_phone: String!
    updated_at: String
  }

  input LegalInfoInput {
    legal_name: String!
    entity_type: String
    registration_no: String
    gstin: String
    registered_address: String!
    business_address: String
    support_email: String!
    support_phone: String!
  }

  extend type Query {
    "Public: who runs Duncit."
    legalInfo: LegalInfo!
  }

  extend type Mutation {
    "Legal: publish the company details shown on duncit.com and in the apps."
    saveLegalInfo(input: LegalInfoInput!): LegalInfo!
  }
`;
