/** Marketing › Campaigns › Website Campaigns. */
export const websiteCampaignTypeDefs = /* GraphQL */ `
  enum WebsiteCampaignComponentType {
    ANNOUNCEMENT_BAR
    HERO_BANNER
    PROMO_POPUP
    EXIT_INTENT_POPUP
    FLOATING_CTA
    INLINE_BANNER
    COUNTDOWN_BANNER
    STICKY_BOTTOM_BAR
    LEAD_FORM
    SLIDE_IN_CARD
    VIDEO_BANNER
    TAKEOVER
    LANDING_PAGE
  }

  enum WebsiteCampaignObjective {
    APP_DOWNLOADS
    POD_BOOKINGS
    REFERRALS
    USER_ACQUISITION
    CITY_LAUNCH
    OFFER
    FEATURE_ANNOUNCEMENT
    HOST_ONBOARDING
    CREATOR_ACQUISITION
    COMMUNITY_ONBOARDING
    ADVERTISER_ACQUISITION
    BRAND_PARTNERSHIP
    VENUE_ONBOARDING
    SUBSCRIPTION_OFFER
    DEMO_BOOKING
    LEAD_GENERATION
    OTHER
  }

  "What counts as a conversion."
  enum WebsiteCampaignGoal {
    "A form that was sent."
    LEAD
    "A press on a button."
    CTA_CLICK
  }

  type WebsiteCampaignComponent {
    id: String!
    type: WebsiteCampaignComponentType!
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
    suppress_after_conversion: Boolean!
  }

  input WebsiteCampaignComponentInput {
    "Keep it when changing a component, so its figures stay with it. Left out for a new one."
    id: String
    type: WebsiteCampaignComponentType!
    "true when left out."
    enabled: Boolean
    "Where it goes; the component's first place when left out."
    placement: WebsiteExperiencePlacement
    values: WebsiteComponentValuesInput!
    "What differs on one website."
    site_overrides: [WebsiteComponentOverrideInput!]
    "Paths (/about) or patterns (/blog/*). Empty shows on every page that has the place."
    pages: [String!]
    exclude_pages: [String!]
    "Every device the component supports when left out."
    devices: [WebsiteExperienceDevice!]
    trigger: WebsiteExperienceTrigger
    "DELAY only: 1 to 600."
    delay_seconds: Int
    "SCROLL only: 1 to 100."
    scroll_percent: Int
    frequency: WebsiteExperienceFrequency
    "ONCE_PER_PERIOD only: 1 to 2160."
    frequency_hours: Int
    "Most times one visitor sees it in all, 0 to 100. 0 for no limit."
    max_views: Int
    dismissible: Boolean
    "How long a closed component stays away, 1 to 2160."
    dismiss_hours: Int
    "Stop showing it to a visitor who converted."
    suppress_after_conversion: Boolean
  }

  type WebsiteCampaignVariantOverride {
    component_id: String!
    values: WebsiteComponentValues!
  }

  "One version of the campaign in an A/B test. The first is the control and changes nothing."
  type WebsiteCampaignVariant {
    key: String!
    name: String!
    weight: Int!
    overrides: [WebsiteCampaignVariantOverride!]!
  }

  input WebsiteCampaignVariantOverrideInput {
    component_id: String!
    "Only words, pictures and buttons: what the component is cannot change."
    values: WebsiteComponentValuesInput!
  }

  input WebsiteCampaignVariantInput {
    "A, B, C or D. A is the control."
    key: String!
    name: String!
    "Its share of visitors, 1 to 100. All weights add up to 100."
    weight: Int!
    overrides: [WebsiteCampaignVariantOverrideInput!]
  }

  type WebsiteCampaign {
    id: ID!
    name: String!
    description: String!
    objective: WebsiteCampaignObjective!
    sites: [WebsiteNavSite!]!
    components: [WebsiteCampaignComponent!]!
    variants: [WebsiteCampaignVariant!]!
    "The variant everybody now gets. Null while the test runs, or without one."
    winner_variant: String
    "Null starts it as it is published."
    starts_at: String
    "Null keeps it running until it is paused."
    ends_at: String
    timezone: String!
    "0 to 100; the higher one wins a place two campaigns want."
    priority: Int!
    "The utm_campaign its buttons carry to Duncit pages."
    utm_campaign: String!
    goal: WebsiteCampaignGoal!
    status: WebsiteExperienceStatus!
    "The saved version. Send it back as expected_version."
    version: Int!
    "The version visitors see. Null before the first publish."
    live_version: Int
    "There are saved changes visitors do not see yet."
    has_unpublished_changes: Boolean!
    "Who it is live for right now, when it differs from the working copy."
    live_starts_at: String
    live_ends_at: String
    "It has figures or leads, so it is archived instead of deleted."
    has_history: Boolean!
    created_by: String!
    created_at: String!
    updated_by: String!
    updated_at: String!
    published_at: String
  }

  type WebsiteCampaignTablePage {
    rows: [WebsiteCampaign!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Every field left out of a change keeps its value; components and variants are replaced as whole lists."
  input WebsiteCampaignInput {
    name: String
    description: String
    objective: WebsiteCampaignObjective
    sites: [WebsiteNavSite!]
    components: [WebsiteCampaignComponentInput!]
    variants: [WebsiteCampaignVariantInput!]
    "ISO 8601. null starts it as it is published."
    starts_at: String
    "ISO 8601. null keeps it running until it is paused."
    ends_at: String
    "An IANA zone, such as Asia/Kolkata."
    timezone: String
    priority: Int
    utm_campaign: String
    goal: WebsiteCampaignGoal
  }

  "A starting point: the components a kind of campaign usually has, ready to edit."
  type WebsiteCampaignTemplate {
    key: String!
    name: String!
    description: String!
    objective: WebsiteCampaignObjective!
    sites: [WebsiteNavSite!]!
    components: [WebsiteCampaignComponent!]!
  }

  type WebsiteCampaignOverview {
    draft: Int!
    scheduled: Int!
    active: Int!
    paused: Int!
    expired: Int!
    archived: Int!
    impressions_30d: Int!
    clicks_30d: Int!
    conversions_30d: Int!
    "Active campaigns, newest first."
    running: [WebsiteCampaign!]!
    "The next to start."
    upcoming: [WebsiteCampaign!]!
    "The next to end."
    ending: [WebsiteCampaign!]!
  }

  type WebsiteExperienceCalendarEntry {
    id: ID!
    name: String!
    sites: [WebsiteNavSite!]!
    status: WebsiteExperienceStatus!
    starts_at: String!
    "Null runs on."
    ends_at: String
  }

  input WebsiteExperienceAnalyticsInput {
    "One record. Left out for all of them."
    id: ID
    sites: [WebsiteNavSite!]
    "First day, yyyy-mm-dd. 29 days before the last one when left out."
    from: String
    "Last day, yyyy-mm-dd. Today when left out."
    to: String
  }

  "Counts of one slice. Only visitors who allowed analytics are counted."
  type WebsiteCampaignFigures {
    "What the slice is: a website, a page, a device, a component, a variant or a day."
    key: String!
    label: String!
    impressions: Int!
    unique_impressions: Int!
    clicks: Int!
    cta_clicks: Int!
    dismissals: Int!
    submissions: Int!
    conversions: Int!
    "Clicks for every 100 impressions. Null without impressions."
    ctr: Float
    "Conversions for every 100 unique impressions. Null without any."
    conversion_rate: Float
  }

  type WebsiteCampaignAnalytics {
    from: String!
    to: String!
    totals: WebsiteCampaignFigures!
    by_campaign: [WebsiteCampaignFigures!]!
    by_site: [WebsiteCampaignFigures!]!
    by_page: [WebsiteCampaignFigures!]!
    by_device: [WebsiteCampaignFigures!]!
    by_component: [WebsiteCampaignFigures!]!
    by_variant: [WebsiteCampaignFigures!]!
    by_day: [WebsiteCampaignFigures!]!
  }

  enum WebsiteCampaignLeadOutcome {
    "A new CRM lead."
    CREATED
    "The CRM already had this person or business; the enquiry is on that lead."
    DUPLICATE
    "A contact enquiry."
    CONTACT
    "Kept here; the CRM refused it. failure says why."
    FAILED
  }

  "A form somebody sent. Contacts are masked unless the reader may open the CRM."
  type WebsiteCampaignLead {
    id: ID!
    campaign_id: String!
    campaign_name: String!
    component_id: String!
    variant: String
    site: WebsiteNavSite!
    path: String!
    device: WebsiteExperienceDevice!
    lead_type: WebsiteExperienceLeadType!
    name: String!
    email: String!
    phone: String!
    city: String!
    message: String!
    outcome: WebsiteCampaignLeadOutcome!
    "The CRM lead. Null for a contact enquiry."
    crm_lead_id: String
    crm_url: String
    failure: String!
    utm_source: String!
    utm_medium: String!
    utm_campaign: String!
    created_at: String!
  }

  type WebsiteCampaignLeadPage {
    rows: [WebsiteCampaignLead!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input WebsiteCampaignLeadInput {
    campaign_id: ID!
    component_id: String!
    variant: String
    site: WebsiteNavSite!
    path: String!
    device: WebsiteExperienceDevice!
    name: String!
    email: String
    phone: String
    city: String
    address: String
    organisation: String
    instagram: String
    message: String
    "The box was ticked."
    consent: Boolean!
    utm_source: String
    utm_medium: String
    utm_campaign: String
    "Human check, required when nobody is signed in. See the captchaChallenge query."
    captcha_token: String
    captcha_answer: String
  }

  type WebsiteCampaignLeadResult {
    ok: Boolean!
    message: String!
  }

  extend type Query {
    "Website campaigns, newest first. Filter by status, sites, objective or component_type; search reads the name and the description."
    websiteCampaignsTable(query: TableQueryInput): WebsiteCampaignTablePage!
    websiteCampaign(id: ID!): WebsiteCampaign
    websiteCampaignOverview: WebsiteCampaignOverview!
    "Campaigns that run between two days (yyyy-mm-dd)."
    websiteCampaignCalendar(from: String!, to: String!): [WebsiteExperienceCalendarEntry!]!
    websiteCampaignTemplates(site: WebsiteNavSite): [WebsiteCampaignTemplate!]!
    "Checks a campaign as it would be saved, without saving it: every mistake, and everything it would meet on the websites."
    validateWebsiteCampaign(id: ID, input: WebsiteCampaignInput): WebsiteExperienceValidation!
    websiteCampaignAnalytics(input: WebsiteExperienceAnalyticsInput): WebsiteCampaignAnalytics!
    "The forms people sent, newest first. Filter by campaign_id, site, lead_type or outcome."
    websiteCampaignLeadsTable(query: TableQueryInput): WebsiteCampaignLeadPage!
    websiteCampaignVersions(id: ID!): [WebsiteExperienceVersion!]!
    "Who did what, newest first. Filter by entity_id, action, source or actor_id."
    websiteCampaignLogsTable(query: TableQueryInput): WebsiteExperienceLogPage!
  }

  extend type Mutation {
    "A new draft. client_key makes a retry safe: the same key from the same person returns the same draft."
    createWebsiteCampaign(input: WebsiteCampaignInput!, template: String, client_key: String): WebsiteCampaign!
    "Saves the working copy. Visitors keep seeing the live one until it is published again."
    updateWebsiteCampaign(id: ID!, expected_version: Int!, input: WebsiteCampaignInput!): WebsiteCampaign!
    duplicateWebsiteCampaign(id: ID!, name: String): WebsiteCampaign!
    "Puts the saved version on the websites, at its start. Warnings about other campaigns must be accepted."
    publishWebsiteCampaign(id: ID!, expected_version: Int!, accept_conflicts: Boolean): WebsiteCampaign!
    "Sets the dates and publishes."
    scheduleWebsiteCampaign(id: ID!, expected_version: Int!, starts_at: String!, ends_at: String, accept_conflicts: Boolean): WebsiteCampaign!
    "Takes it off the websites within a minute."
    pauseWebsiteCampaign(id: ID!, expected_version: Int!): WebsiteCampaign!
    resumeWebsiteCampaign(id: ID!, expected_version: Int!): WebsiteCampaign!
    archiveWebsiteCampaign(id: ID!, expected_version: Int!): WebsiteCampaign!
    "Brings a saved version back as the working copy; a running campaign goes live with it."
    rollbackWebsiteCampaign(id: ID!, expected_version: Int!, to_version: Int!): WebsiteCampaign!
    "Everybody gets this variant from now on; null runs the test again. A running campaign changes at once."
    setWebsiteCampaignWinner(id: ID!, expected_version: Int!, variant: String): WebsiteCampaign!
    "Deletes a draft that was never published and has no figures."
    deleteWebsiteCampaignDraft(id: ID!): Boolean!
    "Sent by a campaign's form on a website."
    submitWebsiteCampaignLead(input: WebsiteCampaignLeadInput!): WebsiteCampaignLeadResult!
  }
`;
