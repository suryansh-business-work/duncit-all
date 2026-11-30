export const crmAudienceTypeDefs = /* GraphQL */ `
  "Who a saved audience list holds."
  enum AudienceListKind {
    "Duncit accounts."
    IN_APP
    "Leads worked in the CRM."
    CRM
  }

  "How a list's membership moves after it is saved. Never changes later."
  enum AudienceListMode {
    "The filters re-run on every read: matches join, non-matches leave."
    LIVE
    "Whoever matched when it was saved: nobody joins or leaves."
    FIXED
    "New matches join and nobody ever leaves."
    GROWING
  }

  enum AudienceRuleMatch {
    ALL
    ANY
  }

  "A kind of lead a CRM audience can hold."
  enum AudienceLeadType {
    VENUE_LEAD
    HOST_LEAD
    ECOMM_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
    "A WhatsApp lead, from CRM › User Leads. It has a number and no email address."
    WA_USER_LEAD
  }

  "One question of a CRM audience's filters."
  type CrmAudienceRule {
    field: String!
    op: String!
    value: String
    values: [String!]!
  }

  type CrmAudienceGroup {
    match: AudienceRuleMatch!
    rules: [CrmAudienceRule!]!
  }

  input CrmAudienceRuleInput {
    "A key from crmAudienceFields."
    field: String!
    "One of that field's ops."
    op: String!
    value: String
    values: [String!]
  }

  input CrmAudienceGroupInput {
    "ALL by default."
    match: AudienceRuleMatch
    rules: [CrmAudienceRuleInput!]!
  }

  "Which leads a CRM audience holds."
  input CrmAudienceDefinitionInput {
    "At least one of VENUE_LEAD, HOST_LEAD, ECOMM_LEAD, CREATOR_LEAD, COMMUNITY_LEAD, WA_USER_LEAD."
    lead_types: [AudienceLeadType!]!
    """
    Free text, up to 200 characters, a lead has to carry besides matching the
    groups: in its name, a contact's name, its city or area, or its handle or
    website where it has one. Never in an email address or a number.
    """
    search: String
    "How the groups are joined. ALL by default."
    match: AudienceRuleMatch
    "At most 10 groups of at most 20 filters. None means every lead of those types."
    groups: [CrmAudienceGroupInput!]
  }

  input CrmAudienceListInput {
    name: String!
    description: String
    owner: String!
    "The account behind the owner name, when picked from the portal-access list."
    owner_user_id: ID
    "LIVE by default. It cannot be changed later."
    mode: AudienceListMode
    definition: CrmAudienceDefinitionInput!
  }

  "One lead of an audience, by kind and id."
  input CrmAudienceMemberRefInput {
    lead_type: AudienceLeadType!
    id: ID!
  }

  "Which leads of a saved audience: ticked ones, rows of the members table, or all it matches."
  input CrmAudienceMemberSelectionInput {
    "The ticked leads."
    members: [CrmAudienceMemberRefInput!]
    "Every lead query matches."
    all_matching: Boolean
    "The members table's query: search, filters and sort."
    query: TableQueryInput
    "With row_to: rows row_from to row_to of query, counted from 1 in its sort order."
    row_from: Int
    "The last row of the range, itself included."
    row_to: Int
  }

  type CrmAudienceFieldOption {
    value: String!
    "The stored name. A fixed value's label is the value itself; '__none__' means nothing is set."
    label: String!
    "The lead types that can have it. Null when every lead type of the field can."
    lead_types: [AudienceLeadType!]
  }

  "One thing a CRM audience can be filtered by."
  type CrmAudienceField {
    key: String!
    "The section it is shown under: CONTACT, EMAIL_QUALITY, CONSENT, PIPELINE, LOCATION, CATEGORY, QUALITY, ACTIVITY, DATES, ACCOUNT, CAMPAIGNS, CLEANUP, VENUE, HOST, CREATOR, COMMUNITY, ECOMM, WHATSAPP or CUSTOM."
    group: String!
    "BOOLEAN, ENUM, TEXT, NUMBER, DATE, ACTIVITY, FOLLOW_UP or NEAR."
    kind: String!
    """
    What it can be asked. is_true/is_false take no value; in/not_in take values;
    contains/not_contains, gte, lte and the *_days ops take value; between takes
    two values (yyyy-MM-dd for dates); near takes values [city, area, km]; set,
    not_set, ever, never, today and overdue take none.
    """
    ops: [String!]!
    "The lead types that have it. Other types in the same list are not narrowed by it."
    lead_types: [AudienceLeadType!]!
    "Only for a custom CRM field: its own label."
    label: String!
    options: [CrmAudienceFieldOption!]!
  }

  type CrmAudienceTypeCount {
    lead_type: AudienceLeadType!
    count: Int!
  }

  "How big a CRM audience is, and how many of it can be written to."
  type CrmAudienceCounts {
    total: Int!
    by_type: [CrmAudienceTypeCount!]!
    with_email: Int!
    with_whatsapp: Int!
    "Different addresses, across every contact of every lead."
    unique_emails: Int!
  }

  "One lead in a CRM audience. Email and phone are masked unless the viewer may read the CRM."
  type CrmAudienceLead {
    id: ID!
    lead_type: AudienceLeadType!
    name: String!
    city: String!
    area: String!
    lead_status: String!
    priority: String!
    lead_source: String!
    assigned_to: String!
    quality_score: Float
    email: String!
    phone: String!
    last_activity_at: String
    created_at: String
  }

  type CrmAudienceLeadPage {
    rows: [CrmAudienceLead!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "Everything a CRM audience can be filtered by, with the values each can be asked for."
    crmAudienceFields: [CrmAudienceField!]!
    "How many leads a definition would hold, before it is saved."
    crmAudiencePreview(definition: CrmAudienceDefinitionInput!): CrmAudienceCounts!
    "The leads a definition would hold, before it is saved."
    crmAudiencePreviewTable(definition: CrmAudienceDefinitionInput!, query: TableQueryInput): CrmAudienceLeadPage!
    "The leads a saved CRM list holds now."
    crmAudienceMembersTable(list_id: ID!, query: TableQueryInput): CrmAudienceLeadPage!
    "How big a saved CRM list is, and how many of it can be written to."
    crmAudienceCounts(list_id: ID!): CrmAudienceCounts!
  }

  extend type Mutation {
    "Save a list of CRM leads."
    createCrmAudienceList(input: CrmAudienceListInput!): AudienceList!
    """
    Remove leads from a LIVE or GROWING CRM audience and return how many. The leads stay in the CRM;
    the list stops holding them. expected is the number that was confirmed; when the selection no longer
    holds exactly that many, nothing is removed. A FIXED list never changes.
    """
    removeCrmAudienceMembers(list_id: ID!, selection: CrmAudienceMemberSelectionInput!, expected: Int!): Int!
  }
`;
