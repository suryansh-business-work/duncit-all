export const strategicTypeDefs = /* GraphQL */ `
  enum StrategicType {
    HOST
    VENUE
    COMMUNITY
  }

  enum StrategicResearchStatus {
    NEVER
    RUNNING
    COMPLETED
    FAILED
    CANCELLED
  }

  enum StrategicOnboardingStatus {
    ONBOARDED
    IN_PROGRESS
    NOT_ONBOARDED
  }

  "NEW: added to the CRM by the research being looked at. EXISTING: already a CRM lead. ONBOARDED: a Duncit partner. PENDING: not proven enough to be in the CRM."
  enum StrategicCrmStatus {
    NEW
    EXISTING
    ONBOARDED
    PENDING
  }

  "EXACT: a pin or a full street address. AREA: the centre of a locality."
  enum StrategicLocationPrecision {
    EXACT
    AREA
  }

  "What the research centre is."
  enum StrategicCentreKind {
    PERMANENT
    VERIFIED_VENUE
    HISTORICAL_EVENT
    APPROXIMATE
  }

  "Where the location was found, in the order the resolver tries."
  enum StrategicLocationSource {
    BUSINESS_COORDINATES
    PARTNER_ADDRESS
    CRM_ADDRESS
    GOOGLE_MAPS
    WEBSITE
    INSTAGRAM
    EVENT_VENUE
    LOCALITY
  }

  "One host, venue or community, read from its partner record, CRM lead or research candidate."
  type StrategicEntity {
    id: ID!
    entity_type: StrategicType!
    name: String!
    category: String!
    topics: [String!]!
    city: String!
    area: String!
    address: String!
    district: String!
    state: String!
    postal_code: String!
    lat: Float
    lng: Float
    location_precision: StrategicLocationPrecision
    location_source: StrategicLocationSource
    centre_kind: StrategicCentreKind
    "The venue or listing the location was read from."
    location_label: String!
    location_verified_at: String
    directions_url: String
    onboarding_status: StrategicOnboardingStatus!
    crm_status: StrategicCrmStatus!
    partner_id: ID
    partner_url: String
    crm_lead_id: ID
    "Opens the CRM lead."
    crm_url: String
    "Opens this record in the Onboarding portal's Strategic Onboarding."
    onboarding_url: String
    "True while another record shares its website or Instagram at a different place."
    identity_pending: Boolean!
    identity_note: String!
    "The published CRM Lead Quality Score; null when it was never scored."
    quality_score: Float
    qualification: String!
    research_status: StrategicResearchStatus!
    last_researched_at: String
    last_job_id: ID
    "Strategic connections known so far."
    connections: Int!
  }

  type StrategicEntityPage {
    rows: [StrategicEntity!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StrategicRoute {
    distance_km: Float!
    minutes: Float!
    at: String!
  }

  "One part of the compatibility score. reason is a code the screens translate; verified is false when nothing proved it and no points were given."
  type StrategicScoreFactor {
    factor: String!
    points: Float!
    max: Float!
    reason: String!
    detail: String!
    verified: Boolean!
  }

  "How well one record suits the other, out of 100. It belongs to the pair and the direction, unlike the quality score."
  type StrategicCompatibility {
    score: Float!
    breakdown: [StrategicScoreFactor!]!
    rules_version: Int!
    weights_version: Int!
    calculated_at: String!
  }

  "COMPLETED: proven to have happened. UPCOMING: announced. UNCONFIRMED: listed, with nothing proving it took place."
  enum StrategicEventState {
    COMPLETED
    UPCOMING
    UNCONFIRMED
  }

  type StrategicEvent {
    title: String!
    date: String
    place: String!
    price: Float
    state: StrategicEventState!
    source_url: String!
    "The words on the page that say so."
    quote: String!
  }

  "Prices in rupees; null when no source states them."
  type StrategicPricing {
    ticket_price: Float
    per_person_price: Float
    session_cost: Float
    hourly_charge: Float
    minimum_spend: Float
    budget_max: Float
  }

  type StrategicCapacity {
    min: Int
    max: Int
  }

  "One record found around an anchor."
  type StrategicResult {
    id: ID!
    entity: StrategicEntity!
    "Events proven to have happened."
    past_events: Int!
    events: [StrategicEvent!]!
    pricing: StrategicPricing!
    capacity: StrategicCapacity!
    member_count: Int
    booking_links: [String!]!
    has_contact: Boolean!
    "Straight line between the two coordinates; null until both places are known."
    distance_km: Float
    "True when either place is only known to its locality."
    distance_approximate: Boolean!
    "From the routing provider; null when it gave no route."
    walking: StrategicRoute
    driving: StrategicRoute
    compatibility: StrategicCompatibility
    matching_topics: [String!]!
    evidence_count: Int!
  }

  type StrategicResultPage {
    rows: [StrategicResult!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StrategicMapNode {
    entity: StrategicEntity!
    distance_km: Float
    compatibility_score: Float
  }

  type StrategicMapNetwork {
    anchor: StrategicEntity!
    nodes: [StrategicMapNode!]!
    "Every match, on the map or not."
    total: Int!
    "Matches with no known place, so not drawn."
    unplaced: Int!
    "True when there are more matches than the map draws."
    truncated: Boolean!
  }

  type StrategicJobConfig {
    radius_km: Float!
    targets: [StrategicType!]!
    category_ids: [ID!]!
    keywords: String!
    min_quality_score: Float
    min_compatibility_score: Float
    require_contact: Boolean!
    require_events: Boolean!
    min_capacity: Int
    max_capacity: Int
    max_price: Float
    include_crm: Boolean!
    include_new: Boolean!
    include_onboarded: Boolean!
  }

  type StrategicJobStats {
    searches: Int!
    from_partners: Int!
    from_crm: Int!
    discovered: Int!
    outside_radius: Int!
    unconfirmed_location: Int!
    verified: Int!
    duplicates: Int!
    crm_created: Int!
    crm_enriched: Int!
    pending: Int!
    connections: Int!
  }

  "A source that refused or ran dry during a research."
  type StrategicJobNote {
    source: String!
    message: String!
    at: String!
  }

  "One research around one anchor. It runs on the server and goes on after the browser closes."
  type StrategicJob {
    id: ID!
    anchor_id: ID!
    anchor_type: StrategicType!
    anchor_name: String!
    status: StrategicResearchStatus!
    "LOCATE, INTERNAL, PLAN, DISCOVER, SYNC, ENRICH, ROUTE, SCORE or DONE."
    phase: String!
    "0 to 100."
    progress: Int!
    "Estimated minutes left; null until there is a pace to go by."
    minutes_left: Int
    "Set when only one result was refreshed."
    only_entity_id: ID
    config: StrategicJobConfig!
    stats: StrategicJobStats!
    notes: [StrategicJobNote!]!
    error_message: String!
    retries: Int!
    requested_by: String!
    scheduled: Boolean!
    ai_tokens: Int!
    ai_cost_usd: Float!
    created_at: String!
    finished_at: String
  }

  type StrategicLocationAnswer {
    entity: StrategicEntity!
    "False when no source gave a place; nothing is invented."
    resolved: Boolean!
    "What each source answered."
    notes: [String!]!
  }

  type StrategicContactRow {
    name: String!
    role: String!
    phone: String!
    email: String!
    whatsapp: String!
    whatsapp_verified: Boolean!
    "PARTNER, CRM or RESEARCH."
    source: String!
    source_url: String!
  }

  "Opening this is written to the audit log."
  type StrategicContact {
    entity: StrategicEntity!
    contacts: [StrategicContactRow!]!
    website: String!
    instagram_url: String!
    booking_links: [String!]!
    last_verified_at: String!
  }

  type StrategicEvidence {
    field: String!
    value: String!
    quote: String!
    source_url: String!
    source_type: String!
    read_at: String!
  }

  "Both scores of one connection with everything behind them."
  type StrategicScoreEvidence {
    anchor: StrategicEntity!
    target: StrategicEntity!
    distance_km: Float
    distance_approximate: Boolean!
    walking: StrategicRoute
    driving: StrategicRoute
    "How well the target suits the anchor."
    forward: StrategicCompatibility
    "How well the anchor suits the target."
    backward: StrategicCompatibility
    matching_topics: [String!]!
    "What public pages proved about the target."
    evidence: [StrategicEvidence!]!
  }

  type StrategicRouteAnswer {
    distance_km: Float
    distance_approximate: Boolean!
    walking: StrategicRoute
    driving: StrategicRoute
    "Why a route is missing, when one is."
    notes: [String!]!
  }

  type StrategicWeights {
    category: Float!
    proximity: Float!
    events: Float!
    pricing: Float!
    capacity: Float!
    contact: Float!
    version: Int!
  }

  type StrategicSchedule {
    id: ID!
    anchor_id: ID!
    anchor_name: String!
    every_days: Int!
    next_run_at: String!
    last_job_id: ID
    last_error: String!
    created_by: String!
  }

  type StrategicShortlist {
    id: ID!
    name: String!
    anchor_id: ID!
    note: String!
    entities: [StrategicEntity!]!
    created_by: String!
    created_at: String!
  }

  "outcome: CREATED, LINKED, PENDING, REVIEW or FAILED."
  type StrategicCrmSync {
    entity: StrategicEntity!
    outcome: String!
    message: String!
  }

  enum StrategicExportFormat {
    PDF
    XLSX
  }

  type StrategicExport {
    filename: String!
    mime_type: String!
    base64: String!
    "Connections in the file."
    count: Int!
    "Connections the same filters match."
    total: Int!
  }

  "What to look for around an anchor. The anchor's own place is found on the server: never type an address or a distance."
  input StrategicResearchInput {
    "0.5 to 50 km, 5 when left out."
    radius_km: Float
    targets: [StrategicType!]!
    category_ids: [ID!]
    keywords: String
    min_quality_score: Float
    min_compatibility_score: Float
    "Only records with a phone or email."
    require_contact: Boolean
    "Only records proven to have hosted an event."
    require_events: Boolean
    min_capacity: Int
    max_capacity: Int
    "Rupees per person, or per session for a venue that charges by the session."
    max_price: Float
    include_crm: Boolean
    include_new: Boolean
    include_onboarded: Boolean
  }

  input StrategicWeightsInput {
    category: Float!
    proximity: Float!
    events: Float!
    pricing: Float!
    capacity: Float!
    contact: Float!
  }

  input StrategicShortlistInput {
    "Leave out to make a new shortlist."
    id: ID
    name: String!
    anchor_id: ID!
    entity_ids: [ID!]!
    note: String
  }

  extend type Query {
    "Onboarded (or partly onboarded) hosts, venues or communities to research around."
    strategicAnchorsTable(type: StrategicType!, query: TableQueryInput): StrategicEntityPage!
    "One host, venue or community with its place, both its statuses and its links."
    strategicEntity(id: ID!): StrategicEntity!
    "One research with its progress, counts, notes and AI cost."
    strategicResearchJob(id: ID!): StrategicJob!
    "Researches around one anchor, newest first."
    strategicResearchJobs(anchor_id: ID!, limit: Int): [StrategicJob!]!
    "Everything connected to an anchor. With job_id, only what that research found."
    strategicResultsTable(anchor_id: ID!, job_id: ID, query: TableQueryInput): StrategicResultPage!
    "The same matches as strategicResultsTable, for the map."
    strategicMapNetwork(anchor_id: ID!, job_id: ID, query: TableQueryInput): StrategicMapNetwork!
    "Contact details with their sources. Every read is audited."
    strategicContact(id: ID!): StrategicContact!
    "The compatibility breakdown of one pair both ways, with the facts and pages behind it."
    strategicScoreEvidence(anchor_id: ID!, target_id: ID!): StrategicScoreEvidence!
    "The strategic record behind a CRM lead. Reading it starts no research."
    strategicLeadNetwork(type: StrategicType!, lead_id: ID!): StrategicEntity!
    "The hosts, venues and communities a Duncit account stands behind."
    strategicUserNetwork(user_id: ID!): [StrategicEntity!]!
    "The compatibility weights in use, with their version."
    strategicSettings: StrategicWeights!
    "Every repeating research: how often, when it runs next and why the last run failed, if it did."
    strategicSchedules: [StrategicSchedule!]!
    "Results picked out for onboarding around one anchor."
    strategicShortlists(anchor_id: ID!): [StrategicShortlist!]!
    "Would this record be a duplicate in the CRM or the research queue?"
    strategicDuplicates(type: StrategicType!, input: CrmLeadCandidateInput!): CrmLeadDuplicateCheck!
    "The report as a file. It holds contact details, so it is audited and never gets a public link."
    strategicExport(anchor_id: ID!, job_id: ID, query: TableQueryInput, format: StrategicExportFormat!): StrategicExport!
  }

  extend type Mutation {
    "Find where a record is, from verified sources only. Reuses a recent answer unless refresh is true."
    resolveStrategicLocation(id: ID!, refresh: Boolean): StrategicLocationAnswer!
    "Start AI research around each anchor. An anchor already being researched answers with that research."
    startStrategicResearch(anchor_ids: [ID!]!, input: StrategicResearchInput!): [StrategicJob!]!
    "Stop after the step in hand. What was found stays."
    cancelStrategicResearch(id: ID!): StrategicJob!
    "Carry on a failed or cancelled research from where it stopped."
    retryStrategicResearch(id: ID!): StrategicJob!
    "Research again with the last request. With target_id, only that result is read again."
    refreshStrategicResearch(anchor_id: ID!, target_id: ID): StrategicJob!
    "Repeat a research every 7, 14, 30 or 90 days. One schedule per anchor."
    scheduleStrategicResearch(anchor_id: ID!, every_days: Int!, input: StrategicResearchInput!): StrategicSchedule!
    "Stop a repeating research. Researches already done stay."
    deleteStrategicSchedule(id: ID!): Boolean!
    "Score one pair both ways now, with the current weights."
    calculateStrategicCompatibility(anchor_id: ID!, target_id: ID!): StrategicScoreEvidence!
    "Walking and driving distance and time for one pair, from the routing provider."
    refreshStrategicRoute(anchor_id: ID!, target_id: ID!): StrategicRouteAnswer!
    "Put one record in step with the CRM: link it, add it if the published quality score qualifies it, fill proven blanks."
    syncStrategicCrm(id: ID!): StrategicCrmSync!
    "Keep chosen results as a named shortlist for onboarding, or replace an existing one."
    saveStrategicShortlist(input: StrategicShortlistInput!): StrategicShortlist!
    "Delete a shortlist. The records on it are not touched."
    deleteStrategicShortlist(id: ID!): Boolean!
    "Compatibility weights. They must add up to 100 and apply to the next scoring."
    updateStrategicSettings(input: StrategicWeightsInput!): StrategicWeights!
  }
`;
