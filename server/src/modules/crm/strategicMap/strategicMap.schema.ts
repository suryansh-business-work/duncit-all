export const strategicMapTypeDefs = /* GraphQL */ `
  "Who a nearby list can hold."
  enum StrategicNearbyType {
    HOST
    VENUE
    CREATOR
    COMMUNITY
  }

  "Who a nearby list can be made around. A seller can be the centre of one, never a result."
  enum StrategicNearbyAnchorType {
    HOST
    VENUE
    CREATOR
    COMMUNITY
    ECOMM
  }

  "NEVER: not mapped yet. UNRESOLVED: no address could be placed, so location verification is required."
  enum StrategicNearbyStatus {
    NEVER
    READY
    UNRESOLVED
  }

  "Where an address on offer comes from."
  enum StrategicNearbyCentreGroup {
    ONBOARDING
    EVENT
    CRM
    INSTAGRAM
  }

  enum StrategicNearbyCentreSource {
    REGISTERED_ADDRESS
    EVENT_VENUE
    CRM_PIN
    CRM_ADDRESS
    CRM_AREA
    INSTAGRAM_BIO
    INSTAGRAM_POST
  }

  "NONE: the record names no account. READ: its posts were read. UNREADABLE: Instagram did not answer for it."
  enum StrategicNearbyInstagramStatus {
    NONE
    READ
    UNREADABLE
  }

  "How a record was recognised in a PDF."
  enum StrategicNearbyMatchedBy {
    REFERENCE
    PHONE
    EMAIL
    INSTAGRAM
    NAME
  }

  "One CRM lead or onboarded partner."
  type StrategicNearbyRecord {
    id: ID!
    entity_type: StrategicNearbyAnchorType!
    name: String!
    category: String!
    city: String!
    area: String!
    onboarding_status: StrategicOnboardingStatus!
    partner_id: ID
    partner_url: String
    crm_lead_id: ID
    "Opens the CRM lead."
    crm_url: String
    "Opens this record's map in the Onboarding portal; null when it is not an onboarded partner."
    onboarding_url: String
    "The published CRM Lead Quality Score; null when it was never scored."
    quality_score: Float
  }

  "An address a list can be measured from."
  type StrategicNearbyCentre {
    key: ID!
    group: StrategicNearbyCentreGroup!
    source: StrategicNearbyCentreSource!
    "The partner, venue, lead or account it was read from."
    label: String!
    "Empty for a private address the reader may not see."
    address: String!
    city: String!
    "Pods held there, or posts that name it."
    uses: Int!
    last_used_at: String
    source_url: String!
    "A person's own address. Never exported, and only its neighbourhood is shown to people who may not open contacts."
    is_private: Boolean!
    "Null until the address has been placed on the map."
    lat: Float
    lng: Float
    precision: StrategicLocationPrecision
    "True for the address the current list is measured from."
    selected: Boolean!
  }

  type StrategicNearbyInstagram {
    handle: String!
    status: StrategicNearbyInstagramStatus!
    "Why it could not be read, when it could not."
    message: String!
  }

  type StrategicNearbyCentres {
    anchor: StrategicNearbyRecord!
    options: [StrategicNearbyCentre!]!
    instagram: StrategicNearbyInstagram!
  }

  type StrategicNearbyCentreAnswer {
    anchor: StrategicNearbyRecord!
    "False means location verification is required; nothing is guessed."
    resolved: Boolean!
    centre: StrategicNearbyCentre
  }

  """
  How ready the zone inside the radius is: level 1 to 12, decided by the weakest of onboarded hosts, onboarded venues and members against their targets.
  """
  type StrategicNearbyArea {
    level: Int!
    levels: Int!
    "Onboarded hosts inside the radius, the record itself included when it is one."
    hosts: Int!
    venues: Int!
    "Hosts inside the radius who are not onboarded yet."
    host_leads: Int!
    venue_leads: Int!
    "Members who booked inside the radius or picked an area inside it, each counted once."
    users: Int!
    booked_users: Int!
    selected_users: Int!
    "Members who picked the city but no area, so they are not counted as nearby."
    city_only_users: Int!
    city_only_city: String!
    target_hosts: Int!
    target_venues: Int!
    target_users: Int!
    counted_at: String!
  }

  "A member counted in a zone. No phone, email or birthday is returned."
  type StrategicNearbyAreaUser {
    id: ID!
    name: String!
    username: String!
    city: String!
    "The area picked in the app; empty when none was."
    area: String!
    "Has booked a pod held inside the radius."
    booked: Boolean!
    "Has picked an area inside the radius."
    selected: Boolean!
    "Bookings of pods held inside the radius."
    bookings: Int!
    last_booked_at: String
  }

  type StrategicNearbyAreaUserPage {
    rows: [StrategicNearbyAreaUser!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One record's nearby list as it stands: where it is measured from, how far it reaches and what is on it."
  type StrategicNearbyMap {
    anchor: StrategicNearbyRecord!
    status: StrategicNearbyStatus!
    "False means location verification is required before a list can be made or trusted."
    location_verified: Boolean!
    centre: StrategicNearbyCentre
    radius_km: Float!
    types: [StrategicNearbyType!]!
    category_ids: [ID!]!
    total: Int!
    hosts: Int!
    venues: Int!
    creators: Int!
    communities: Int!
    "Records somebody is working on in the CRM right now."
    in_progress: Int!
    "CRM statuses on this list, for its filter."
    crm_statuses: [String!]!
    categories: [String!]!
    "True when more records are inside the radius than a list keeps; the nearest are kept."
    truncated: Boolean!
    refreshed_at: String
    attempted_at: String
    refreshed_by: String!
    "When the scheduler makes this list again; null while it is switched off."
    next_refresh_at: String
    "Whether the person asking may search, save, import, export and open contacts here. False: they may only read."
    can_manage: Boolean!
    "Null until a list made since the benchmark has counted the zone."
    area: StrategicNearbyArea
  }

  type StrategicNearbyAnchor {
    record: StrategicNearbyRecord!
    status: StrategicNearbyStatus!
    location_verified: Boolean!
    centre_label: String!
    centre_source: StrategicNearbyCentreSource
    radius_km: Float
    total: Int!
    "Zone readiness, 1 to 12; null until counted."
    level: Int
    "Members in the zone; null until counted."
    users: Int
    refreshed_at: String
  }

  type StrategicNearbyAnchorPage {
    rows: [StrategicNearbyAnchor!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One record near the centre. Its CRM side is read live, never copied."
  type StrategicNearbyMatch {
    id: ID!
    record_id: ID!
    entity_type: StrategicNearbyType!
    name: String!
    category: String!
    city: String!
    area: String!
    address: String!
    lat: Float!
    lng: Float!
    location_precision: StrategicLocationPrecision!
    directions_url: String!
    "Straight line from the centre."
    distance_km: Float!
    "True when either end is only known to its locality."
    distance_approximate: Boolean!
    "By road, from Google; null until it is measured."
    driving: StrategicRoute
    walking: StrategicRoute
    "The published CRM Lead Quality Score; null when it was never scored."
    quality_score: Float
    "Out of 100, by fixed rules: category, distance, quality, past events, capacity, onboarding and CRM status."
    compatibility_score: Float!
    breakdown: [StrategicScoreFactor!]!
    rules_version: Int!
    onboarding_status: StrategicOnboardingStatus!
    "The lead's stage in the CRM now; empty when it is not a CRM lead."
    crm_status: String!
    "The colour that stage has in the CRM."
    crm_tone: String!
    assigned_to: String!
    last_activity_at: String
    next_follow_up_at: String
    "Somebody is working on this lead: its stage is open and it is assigned, was contacted in the last 14 days or has a follow-up planned."
    in_progress: Boolean!
    crm_lead_id: ID
    crm_url: String
    partner_id: ID
    partner_url: String
    "Other CRM leads that are the same business and so are not listed again."
    other_leads: Int!
    has_contact: Boolean!
    first_seen_at: String!
    last_seen_at: String!
  }

  type StrategicNearbyMatchPage {
    rows: [StrategicNearbyMatch!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StrategicNearbyPin {
    record_id: ID!
    entity_type: StrategicNearbyType!
    name: String!
    category: String!
    lat: Float!
    lng: Float!
    distance_km: Float!
    compatibility_score: Float!
    crm_status: String!
    onboarding_status: StrategicOnboardingStatus!
  }

  type StrategicNearbyPins {
    anchor: StrategicNearbyRecord!
    centre: StrategicNearbyCentre
    radius_km: Float!
    pins: [StrategicNearbyPin!]!
    total: Int!
  }

  type StrategicNearbyMeasured {
    matches: [StrategicNearbyMatch!]!
    "Why a route is missing, when one is."
    notes: [String!]!
  }

  type StrategicNearbyScore {
    anchor: StrategicNearbyRecord!
    record: StrategicNearbyRecord!
    distance_km: Float!
    distance_approximate: Boolean!
    inside_radius: Boolean!
    score: Float!
    breakdown: [StrategicScoreFactor!]!
    rules_version: Int!
  }

  "Opening this is written to the audit log."
  type StrategicNearbyContact {
    match: StrategicNearbyMatch!
    contacts: [StrategicContactRow!]!
    website: String!
    instagram_url: String!
  }

  type StrategicNearbyShortlist {
    id: ID!
    name: String!
    anchor_id: ID!
    note: String!
    records: [StrategicNearbyRecord!]!
    created_by: String!
    created_at: String!
  }

  "A record a PDF names that Duncit already has."
  type StrategicNearbyPdfRow {
    record: StrategicNearbyRecord!
    matched_by: StrategicNearbyMatchedBy!
    "Null when its place or the list's centre is not known."
    distance_km: Float
    inside_radius: Boolean!
    in_list: Boolean!
  }

  "What a PDF names. Nothing is saved, and no lead is ever added from it."
  type StrategicNearbyPdf {
    rows: [StrategicNearbyPdfRow!]!
    "Phones, emails, accounts and references in the file that belong to nobody Duncit has."
    unmatched: [String!]!
    unmatched_total: Int!
  }

  "How often every list is made again from the CRM, and the radius a new one starts with."
  type StrategicNearbySettings {
    auto_refresh: Boolean!
    every_days: Int!
    "HH:mm in the time zone set in Admin."
    run_time: String!
    default_radius_km: Float!
    "What a zone needs to be fully ready."
    target_hosts: Int!
    target_venues: Int!
    target_users: Int!
    next_run_at: String
    running: Boolean!
    last_started_at: String
    last_finished_at: String
    last_mapped: Int!
    last_failed: Int!
    updated_by: String!
  }

  "What to look for around a record. Leave a field out to keep what its list used last."
  input StrategicNearbyInput {
    anchor_id: ID!
    "An address key from strategicNearbyCentres. Left out, the last one is used, or the first that can be placed."
    centre_key: ID
    "0.5 to 50 km. 5 unless the settings say otherwise."
    radius_km: Float
    types: [StrategicNearbyType!]
    category_ids: [ID!]
  }

  input StrategicNearbyShortlistInput {
    "Leave out to make a new shortlist."
    id: ID
    name: String!
    anchor_id: ID!
    record_ids: [ID!]!
    note: String
  }

  input StrategicNearbySettingsInput {
    auto_refresh: Boolean!
    "1 to 90."
    every_days: Int!
    "HH:mm, 24-hour."
    run_time: String!
    default_radius_km: Float!
    "1 to 100000. Left out, the saved target stays."
    target_hosts: Int
    target_venues: Int
    target_users: Int
  }

  extend type Query {
    "Onboarded hosts, venues or communities with how their nearby list stands."
    strategicNearbyAnchorsTable(type: StrategicType!, query: TableQueryInput): StrategicNearbyAnchorPage!
    "One record's nearby list: its centre, radius, counts and when it was last made."
    strategicNearbyMap(anchor_id: ID!): StrategicNearbyMap!
    "The nearby list of a CRM lead. Reading it looks for nothing new."
    strategicNearbyForLead(lead_type: CrmEntityType!, lead_id: ID!): StrategicNearbyMap!
    "Every address the list can be measured from: onboarding, past event venues, CRM and Instagram. Every read is audited."
    strategicNearbyCentres(anchor_id: ID!, refresh: Boolean): StrategicNearbyCentres!
    "Filters: record_id, entity_type, category, city, area, crm_status, onboarding_status, in_progress, has_contact, assigned_to, distance_km, quality_score, compatibility_score."
    strategicNearbyMatchesTable(anchor_id: ID!, query: TableQueryInput): StrategicNearbyMatchPage!
    "The same matches as strategicNearbyMatchesTable, for the map."
    strategicNearbyMapPins(anchor_id: ID!, query: TableQueryInput): StrategicNearbyPins!
    "The members counted in a list's zone. Managers only; every read is audited. Filters: city, area, booked, selected, bookings, last_booked_at."
    strategicNearbyAreaUsersTable(anchor_id: ID!, query: TableQueryInput): StrategicNearbyAreaUserPage!
    "Contact details of one listed record. Every read is audited."
    strategicNearbyContact(anchor_id: ID!, record_id: ID!): StrategicNearbyContact!
    "The rule-based compatibility of one record with the centre, from the CRM as it is now."
    strategicNearbyScore(anchor_id: ID!, record_id: ID!): StrategicNearbyScore!
    "The list as a file. It holds contact details, so it is audited and never gets a public link."
    strategicNearbyExport(anchor_id: ID!, query: TableQueryInput, format: StrategicExportFormat!): StrategicExport!
    "Shortlists kept around one record, creators included."
    strategicNearbyShortlists(anchor_id: ID!): [StrategicNearbyShortlist!]!
    "How often every list is made again, and how the last run went."
    strategicNearbySettings: StrategicNearbySettings!
  }

  extend type Mutation {
    "Find the CRM leads and onboarded partners inside a radius. Doing it again updates the same list; no lead is ever added."
    findStrategicNearby(input: StrategicNearbyInput!): StrategicNearbyMap!
    "Make the list again with the same centre, radius and filters."
    refreshStrategicNearby(anchor_id: ID!): StrategicNearbyMap!
    "Place one address, or the first that can be placed, without changing the list."
    resolveStrategicNearbyCentre(anchor_id: ID!, centre_key: ID): StrategicNearbyCentreAnswer!
    "Driving and walking distance to up to 25 listed records, from Google Routes. Kept for 30 days."
    measureStrategicNearby(anchor_id: ID!, record_ids: [ID!]!): StrategicNearbyMeasured!
    "Read a PDF and say which of the people in it Duncit already has. Nothing is saved."
    readStrategicNearbyPdf(anchor_id: ID!, base64: String!): StrategicNearbyPdf!
    "Keep chosen records as a named shortlist, or replace an existing one. Delete one with deleteStrategicShortlist."
    saveStrategicNearbyShortlist(input: StrategicNearbyShortlistInput!): StrategicNearbyShortlist!
    "How often every list is made again, at what time, and the radius a new one starts with."
    updateStrategicNearbySettings(input: StrategicNearbySettingsInput!): StrategicNearbySettings!
  }
`;
