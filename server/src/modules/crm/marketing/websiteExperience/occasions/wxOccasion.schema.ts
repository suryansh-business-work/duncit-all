/** Marketing › Occasions › Website Occasions. The apps' own looks are App Occasions (occasions/). */
export const websiteOccasionTypeDefs = /* GraphQL */ `
  enum WebsiteOccasionComponentType {
    GREETING_STRIP
    FESTIVE_BAR
    HEADER_GARLAND
    HEADER_ARTWORK
    BACKGROUND
    FOOTER_DECORATION
    CORNER_DECORATION
    CONFETTI
    FLOATING_ELEMENTS
    FESTIVE_ICONS
    SEASONAL_ILLUSTRATION
    THEME_OVERRIDE
    ACCENT_COLORS
    LOGO_VARIANT
    HERO_ARTWORK
    GREETING_TEXT
    SEASONAL_BANNER
    OCCASION_BADGE
    GREETING_POPUP
    CELEBRATION_CARD
    OCCASION_COUNTDOWN
    OCCASION_CTA
    CELEBRATION_PAGE
  }

  enum WebsiteOccasionRecurrence {
    "Once, between starts_at and ends_at."
    NONE
    "Every year on the same dates. Refused for an occasion whose date moves (Diwali, Holi, Eid)."
    ANNUAL
    "The dates of each year, given one by one in windows."
    CUSTOM
  }

  "Kinds of occasion, and whether the calendar date moves from year to year."
  type WebsiteOccasionType {
    key: String!
    name: String!
    movable: Boolean!
  }

  type WebsiteOccasionWindow {
    starts_at: String!
    ends_at: String!
  }

  input WebsiteOccasionWindowInput {
    starts_at: String!
    ends_at: String!
  }

  type WebsiteOccasionComponent {
    id: String!
    type: WebsiteOccasionComponentType!
    enabled: Boolean!
    placement: WebsiteExperiencePlacement!
    values: WebsiteComponentValues!
    site_overrides: [WebsiteComponentOverride!]!
    pages: [String!]!
    exclude_pages: [String!]!
    devices: [WebsiteExperienceDevice!]!
    trigger: WebsiteExperienceTrigger!
    delay_seconds: Int!
    scroll_percent: Int!
    frequency: WebsiteExperienceFrequency!
    frequency_hours: Int!
    max_views: Int!
    dismissible: Boolean!
    dismiss_hours: Int!
  }

  input WebsiteOccasionComponentInput {
    "Keep it when changing a component, so its figures stay with it. Left out for a new one."
    id: String
    type: WebsiteOccasionComponentType!
    "Only enabled components show. true when left out."
    enabled: Boolean
    "Where it goes; the component's first place when left out."
    placement: WebsiteExperiencePlacement
    values: WebsiteComponentValuesInput!
    site_overrides: [WebsiteComponentOverrideInput!]
    "Paths (/about) or patterns (/blog/*). Empty shows on every page of the occasion."
    pages: [String!]
    exclude_pages: [String!]
    devices: [WebsiteExperienceDevice!]
    trigger: WebsiteExperienceTrigger
    "DELAY only: 1 to 600."
    delay_seconds: Int
    "SCROLL only: 1 to 100."
    scroll_percent: Int
    frequency: WebsiteExperienceFrequency
    "ONCE_PER_PERIOD only: 1 to 2160."
    frequency_hours: Int
    max_views: Int
    dismissible: Boolean
    "How long a closed component stays away, 1 to 2160."
    dismiss_hours: Int
  }

  type WebsiteOccasion {
    id: ID!
    name: String!
    "A key of websiteOccasionTypes."
    occasion_type: String!
    description: String!
    sites: [WebsiteNavSite!]!
    components: [WebsiteOccasionComponent!]!
    pages: [String!]!
    exclude_pages: [String!]!
    starts_at: String
    ends_at: String
    timezone: String!
    recurrence: WebsiteOccasionRecurrence!
    windows: [WebsiteOccasionWindow!]!
    "The window showing now, or the next one. Null when there is none ahead."
    current_window: WebsiteOccasionWindow
    "0 to 100; the higher one wins a place two occasions want."
    priority: Int!
    "Off keeps it ready but shows nothing."
    enabled: Boolean!
    status: WebsiteExperienceStatus!
    "The saved version. Send it back as expected_version."
    version: Int!
    live_version: Int
    has_unpublished_changes: Boolean!
    has_history: Boolean!
    created_by: String!
    created_at: String!
    updated_by: String!
    updated_at: String!
    published_at: String
  }

  type WebsiteOccasionTablePage {
    rows: [WebsiteOccasion!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Every field left out of a change keeps its value; components and windows are replaced as whole lists."
  input WebsiteOccasionInput {
    name: String
    occasion_type: String
    description: String
    sites: [WebsiteNavSite!]
    components: [WebsiteOccasionComponentInput!]
    "Paths (/about) or patterns (/blog/*) the whole occasion is kept to. Empty shows everywhere."
    pages: [String!]
    exclude_pages: [String!]
    "ISO 8601."
    starts_at: String
    "ISO 8601."
    ends_at: String
    "An IANA zone, such as Asia/Kolkata."
    timezone: String
    recurrence: WebsiteOccasionRecurrence
    windows: [WebsiteOccasionWindowInput!]
    priority: Int
  }

  type WebsiteOccasionTemplate {
    key: String!
    name: String!
    description: String!
    occasion_type: String!
    components: [WebsiteOccasionComponent!]!
  }

  type WebsiteOccasionOverview {
    draft: Int!
    scheduled: Int!
    active: Int!
    paused: Int!
    expired: Int!
    archived: Int!
    eligible_visits_30d: Int!
    impressions_30d: Int!
    interactions_30d: Int!
    running: [WebsiteOccasion!]!
    upcoming: [WebsiteOccasion!]!
  }

  "Counts of one slice. Only visitors who allowed analytics are counted."
  type WebsiteOccasionFigures {
    key: String!
    label: String!
    eligible_visits: Int!
    impressions: Int!
    unique_impressions: Int!
    interactions: Int!
    cta_clicks: Int!
    dismissals: Int!
  }

  type WebsiteOccasionAnalytics {
    from: String!
    to: String!
    totals: WebsiteOccasionFigures!
    by_occasion: [WebsiteOccasionFigures!]!
    by_site: [WebsiteOccasionFigures!]!
    by_device: [WebsiteOccasionFigures!]!
    by_component: [WebsiteOccasionFigures!]!
    by_day: [WebsiteOccasionFigures!]!
    "Hours each occasion was showing in these days."
    durations: [WebsiteOccasionDuration!]!
  }

  type WebsiteOccasionDuration {
    id: ID!
    name: String!
    hours: Float!
  }

  extend type Query {
    "Website occasions, newest first. Filter by status, sites or occasion_type; search reads the name and the description."
    websiteOccasionsTable(query: TableQueryInput): WebsiteOccasionTablePage!
    websiteOccasion(id: ID!): WebsiteOccasion
    websiteOccasionOverview: WebsiteOccasionOverview!
    "Every day an occasion shows between two days (yyyy-mm-dd), repeats included."
    websiteOccasionCalendar(from: String!, to: String!): [WebsiteExperienceCalendarEntry!]!
    websiteOccasionTypes: [WebsiteOccasionType!]!
    websiteOccasionTemplates: [WebsiteOccasionTemplate!]!
    "Checks an occasion as it would be saved, without saving it."
    validateWebsiteOccasion(id: ID, input: WebsiteOccasionInput): WebsiteExperienceValidation!
    websiteOccasionAnalytics(input: WebsiteExperienceAnalyticsInput): WebsiteOccasionAnalytics!
    websiteOccasionVersions(id: ID!): [WebsiteExperienceVersion!]!
    "Who did what, newest first. Filter by entity_id, action, source or actor_id."
    websiteOccasionLogsTable(query: TableQueryInput): WebsiteExperienceLogPage!
  }

  extend type Mutation {
    "A new draft. client_key makes a retry safe: the same key from the same person returns the same draft."
    createWebsiteOccasion(input: WebsiteOccasionInput!, template: String, client_key: String): WebsiteOccasion!
    "Saves the working copy. Visitors keep seeing the live one until it is published again."
    updateWebsiteOccasion(id: ID!, expected_version: Int!, input: WebsiteOccasionInput!): WebsiteOccasion!
    duplicateWebsiteOccasion(id: ID!, name: String): WebsiteOccasion!
    "Puts the saved version on the websites for its dates."
    publishWebsiteOccasion(id: ID!, expected_version: Int!, accept_conflicts: Boolean): WebsiteOccasion!
    "Sets the dates and publishes."
    scheduleWebsiteOccasion(id: ID!, expected_version: Int!, starts_at: String!, ends_at: String!, accept_conflicts: Boolean): WebsiteOccasion!
    "Off takes it off the websites and keeps its dates; on lets it show again."
    setWebsiteOccasionEnabled(id: ID!, expected_version: Int!, enabled: Boolean!): WebsiteOccasion!
    pauseWebsiteOccasion(id: ID!, expected_version: Int!): WebsiteOccasion!
    resumeWebsiteOccasion(id: ID!, expected_version: Int!): WebsiteOccasion!
    archiveWebsiteOccasion(id: ID!, expected_version: Int!): WebsiteOccasion!
    "Brings a saved version back as the working copy; a running occasion goes live with it."
    rollbackWebsiteOccasion(id: ID!, expected_version: Int!, to_version: Int!): WebsiteOccasion!
    "Deletes a draft that was never published and has no figures."
    deleteWebsiteOccasionDraft(id: ID!): Boolean!
  }
`;
