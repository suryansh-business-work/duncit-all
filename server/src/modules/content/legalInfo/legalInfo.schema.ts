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
    dark_pattern_audit: DarkPatternAudit!
    updated_at: String
  }

  "Duncit's yearly self-audit for dark patterns, as the E-Commerce Rules ask for."
  type DarkPatternAudit {
    "yyyy-MM-dd; blank until an audit is recorded."
    audited_on: String!
    certified_by: String!
    "True for a year from the day of the audit. Only then do the apps show the certificate."
    current: Boolean!
  }

  input DarkPatternAuditInput {
    "yyyy-MM-dd, not in the future."
    audited_on: String!
    "Name and designation of the person who signs that the platform is free of dark patterns."
    certified_by: String!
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
    "Legal: record the yearly dark-pattern self-audit, which publishes its certificate in the apps."
    saveDarkPatternAudit(input: DarkPatternAuditInput!): LegalInfo!
  }
`;
