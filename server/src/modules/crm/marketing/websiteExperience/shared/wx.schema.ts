/**
 * What Website Campaigns and Website Occasions share in the API: the websites
 * with their pages and placements, the component registry, the preview, the
 * safeguards and switches, and the two calls the websites themselves make.
 */
export const websiteExperienceTypeDefs = /* GraphQL */ `
  "The two systems. They share where things go on a website; their records are never mixed."
  enum WebsiteExperienceKind {
    "Promotional, aimed at a conversion."
    CAMPAIGN
    "Seasonal, festive or celebratory."
    OCCASION
  }

  "Who a website figure is about: a campaign, an occasion, or a Website portal banner."
  enum WebsiteExperienceEventKind {
    CAMPAIGN
    OCCASION
    "A Website portal banner (a top strip or a page banner)."
    BANNER
  }

  "Worked out from what a person decided and the clock."
  enum WebsiteExperienceStatus {
    "Never published. Nobody outside sees it."
    DRAFT
    "Published, and its start is still ahead."
    SCHEDULED
    "Showing on its websites."
    ACTIVE
    "Taken off by a person; it can be resumed."
    PAUSED
    "Its end has passed."
    EXPIRED
    "Put away. Its figures stay."
    ARCHIVED
  }

  "A place on a website a component can go."
  enum WebsiteExperiencePlacement {
    "Above the header."
    TOP_BAR
    "In or around the header."
    HEADER
    "The home page's opening banner."
    HERO
    "Between sections, in the upper half of the home page."
    INLINE_PRIMARY
    "Between sections, in the lower half of the home page."
    INLINE_SECONDARY
    "In or above the footer."
    FOOTER
    "A corner of the screen."
    FLOATING
    "A dialog over the page."
    POPUP
    "Behind or over the whole page, never taking a click."
    OVERLAY
    "A bar along the bottom of the screen."
    STICKY_BOTTOM
    "A page of its own."
    PAGE
    "Website portal Banners: below the header of any page."
    PAGE_TOP
    "Website portal Banners: between the sections of any page."
    PAGE_MIDDLE
    "Website portal Banners: above the footer of any page."
    PAGE_BOTTOM
  }

  enum WebsiteExperienceDevice {
    DESKTOP
    TABLET
    MOBILE
  }

  "What makes a component appear."
  enum WebsiteExperienceTrigger {
    "As the page opens."
    IMMEDIATE
    "After delay_seconds."
    DELAY
    "Once scroll_percent of the page has been scrolled."
    SCROLL
    "When the pointer leaves the top of the page (desktop only)."
    EXIT_INTENT
  }

  enum WebsiteExperienceFrequency {
    EVERY_VISIT
    ONCE_PER_SESSION
    "Once in frequency_hours."
    ONCE_PER_PERIOD
  }

  "How a component takes space."
  enum WebsiteExperienceLayer {
    FLOW
    FLOATING
    BLOCKING
    DECORATION
    THEME
    PAGE
  }

  enum WebsiteExperienceCategory {
    PROMOTION
    DECORATIVE
    BRANDING
    INTERACTIVE
  }

  enum WebsiteExperienceFieldType {
    TEXT
    LONG_TEXT
    LINK
    IMAGE
    VIDEO
    COLOR
    COLORS
    NUMBER
    BOOLEAN
    DATETIME
    ENUM
    ENUM_LIST
    SLUG
    SECTIONS
  }

  enum WebsiteExperienceFieldGroup {
    CONTENT
    ACTION
    MEDIA
    APPEARANCE
    COUNTDOWN
    FORM
    EFFECT
    PAGE
  }

  enum WebsiteExperienceTheme {
    "The website's own colours."
    SITE
    LIGHT
    DARK
    "Duncit red."
    BRAND
    "background_color, text_color and button_color."
    CUSTOM
  }

  enum WebsiteExperienceAlign {
    LEFT
    CENTER
    RIGHT
  }

  enum WebsiteExperienceSize {
    SMALL
    MEDIUM
    LARGE
  }

  enum WebsiteExperienceCorner {
    BOTTOM_RIGHT
    BOTTOM_LEFT
  }

  enum WebsiteExperienceScreenCorner {
    TOP_LEFT
    TOP_RIGHT
    BOTTOM_LEFT
    BOTTOM_RIGHT
  }

  enum WebsiteExperienceImagePosition {
    LEFT
    RIGHT
    TOP
    BACKGROUND
  }

  enum WebsiteExperienceCountdownEnd {
    HIDE
    SHOW_TEXT
  }

  enum WebsiteExperienceIntensity {
    LOW
    MEDIUM
    HIGH
  }

  enum WebsiteExperienceSide {
    LEFT
    RIGHT
    BOTH
  }

  "What somebody who sends a campaign's form becomes."
  enum WebsiteExperienceLeadType {
    "A contact enquiry for Support."
    GENERAL
    VENUE_LEAD
    HOST_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
    ECOMM_LEAD
  }

  "What a form asks besides the name."
  enum WebsiteExperienceFormField {
    EMAIL
    PHONE
    CITY
    ADDRESS
    ORGANISATION
    INSTAGRAM
    MESSAGE
  }

  "A block of a landing page."
  type WebsiteComponentSection {
    heading: String!
    body: String!
    image_url: String!
  }

  input WebsiteComponentSectionInput {
    heading: String
    body: String
    image_url: String
  }

  "The values of a component. Only the ones its type takes are filled in (websiteExperienceComponents)."
  type WebsiteComponentValues {
    eyebrow: String
    heading: String
    body: String
    badge: String
    cta_label: String
    cta_url: String
    secondary_cta_label: String
    secondary_cta_url: String
    image_desktop: String
    image_mobile: String
    image_alt: String
    image_position: WebsiteExperienceImagePosition
    video_url: String
    video_poster: String
    video_loop: Boolean
    video_transcript: String
    theme: WebsiteExperienceTheme
    background_color: String
    text_color: String
    button_color: String
    align: WebsiteExperienceAlign
    size: WebsiteExperienceSize
    position: WebsiteExperienceCorner
    sticky: Boolean
    show_countdown: Boolean
    countdown_to: String
    countdown_end: WebsiteExperienceCountdownEnd
    countdown_end_text: String
    show_form: Boolean
    lead_type: WebsiteExperienceLeadType
    form_fields: [WebsiteExperienceFormField!]
    form_submit_label: String
    form_consent: String
    form_success_heading: String
    form_success_body: String
    page_slug: String
    page_seo_title: String
    page_seo_description: String
    sections: [WebsiteComponentSection!]
    shapes: [OccasionShape!]
    colors: [String!]
    motion: OccasionMotion
    intensity: WebsiteExperienceIntensity
    garland_style: OccasionGarlandStyle
    overlay_style: OccasionOverlayStyle
    overlay_color: String
    side: WebsiteExperienceSide
    corners: [WebsiteExperienceScreenCorner!]
    light_primary: String
    dark_primary: String
    light_background: String
    dark_background: String
    logo_light: String
    logo_dark: String
  }

  "The values of a component. A value its type does not take is refused; websiteExperienceComponents says which it takes, which it needs and their limits."
  input WebsiteComponentValuesInput {
    eyebrow: String
    heading: String
    body: String
    badge: String
    cta_label: String
    cta_url: String
    secondary_cta_label: String
    secondary_cta_url: String
    image_desktop: String
    image_mobile: String
    image_alt: String
    image_position: WebsiteExperienceImagePosition
    video_url: String
    video_poster: String
    video_loop: Boolean
    video_transcript: String
    theme: WebsiteExperienceTheme
    background_color: String
    text_color: String
    button_color: String
    align: WebsiteExperienceAlign
    size: WebsiteExperienceSize
    position: WebsiteExperienceCorner
    sticky: Boolean
    show_countdown: Boolean
    countdown_to: String
    countdown_end: WebsiteExperienceCountdownEnd
    countdown_end_text: String
    show_form: Boolean
    lead_type: WebsiteExperienceLeadType
    form_fields: [WebsiteExperienceFormField!]
    form_submit_label: String
    form_consent: String
    form_success_heading: String
    form_success_body: String
    page_slug: String
    page_seo_title: String
    page_seo_description: String
    sections: [WebsiteComponentSectionInput!]
    shapes: [OccasionShape!]
    colors: [String!]
    motion: OccasionMotion
    intensity: WebsiteExperienceIntensity
    garland_style: OccasionGarlandStyle
    overlay_style: OccasionOverlayStyle
    overlay_color: String
    side: WebsiteExperienceSide
    corners: [WebsiteExperienceScreenCorner!]
    light_primary: String
    dark_primary: String
    light_background: String
    dark_background: String
    logo_light: String
    logo_dark: String
  }

  "What differs on one website: words, pictures, where a button goes."
  type WebsiteComponentOverride {
    site: WebsiteNavSite!
    values: WebsiteComponentValues!
  }

  input WebsiteComponentOverrideInput {
    site: WebsiteNavSite!
    values: WebsiteComponentValuesInput!
  }

  "One value a component takes."
  type WebsiteExperienceField {
    key: String!
    type: WebsiteExperienceFieldType!
    group: WebsiteExperienceFieldGroup!
    required: Boolean!
    max_length: Int
    "The smallest number, or fewest entries."
    min: Float
    "The largest number, or most entries."
    max: Float
    "The values an ENUM or ENUM_LIST takes."
    options: [String!]!
    "Asked for only while this other field holds one of depends_on_values (a star stands for anything)."
    depends_on_field: String
    depends_on_values: [String!]!
    "The value it starts with, as JSON. Null for none."
    default_json: String
    help: String!
  }

  "A component of either system: where it may go, how it behaves, which values it takes."
  type WebsiteExperienceComponent {
    type: String!
    kind: WebsiteExperienceKind!
    category: WebsiteExperienceCategory!
    layer: WebsiteExperienceLayer!
    placements: [WebsiteExperiencePlacement!]!
    "Only one component of a group shows at a time. Null shows beside anything."
    group: String
    "Interrupts the visitor, so it counts against the safeguards."
    intrusive: Boolean!
    dismissible: Boolean!
    triggers: [WebsiteExperienceTrigger!]!
    devices: [WebsiteExperienceDevice!]!
    fields: [WebsiteExperienceField!]!
    help: String!
  }

  type WebsiteExperiencePage {
    "An exact path, or a pattern ending in /* that stands for many pages."
    path: String!
    label: String!
    dynamic: Boolean!
  }

  type WebsiteExperienceSitePlacement {
    placement: WebsiteExperiencePlacement!
    "The pages the place exists on."
    pages: [String!]!
    "The components that can go there."
    components: [String!]!
  }

  type WebsiteExperienceSite {
    site: WebsiteNavSite!
    name: String!
    url: String!
    pages: [WebsiteExperiencePage!]!
    placements: [WebsiteExperienceSitePlacement!]!
  }

  "Something running, waiting or drafted in the same place at the same time."
  type WebsiteExperienceConflict {
    "BLOCKING cannot be published; WARNING can, once accepted."
    severity: WebsiteExperienceConflictSeverity!
    site: WebsiteNavSite!
    placement: WebsiteExperiencePlacement!
    "The component of the record that was checked."
    component_id: String!
    other_kind: WebsiteExperienceKind!
    other_id: String!
    other_name: String!
    other_component_id: String!
    other_component_type: String!
    "Which of the two visitors see: the record that was checked, the other one, or whichever a tie falls to."
    winner: WebsiteExperienceConflictWinner!
    "Why they meet and who wins."
    reason: String!
    "What would resolve it."
    suggestion: String!
  }

  enum WebsiteExperienceConflictSeverity {
    WARNING
    BLOCKING
  }

  enum WebsiteExperienceConflictWinner {
    THIS
    OTHER
  }

  "One thing to fix, and where."
  type WebsiteExperienceIssue {
    "The field, as a path: components[0].values.heading."
    path: String!
    message: String!
  }

  type WebsiteExperienceValidation {
    ok: Boolean!
    issues: [WebsiteExperienceIssue!]!
    conflicts: [WebsiteExperienceConflict!]!
  }

  "A saved version: who saved it and whether it went live."
  type WebsiteExperienceVersion {
    version: Int!
    name: String!
    note: String!
    published: Boolean!
    saved_by: String!
    saved_at: String!
  }

  enum WebsiteExperienceSource {
    PORTAL
    MCP
  }

  "One line of the activity log."
  type WebsiteExperienceLog {
    id: ID!
    kind: WebsiteExperienceKind!
    entity_id: String!
    entity_name: String!
    action: String!
    actor_id: String!
    actor_name: String!
    source: WebsiteExperienceSource!
    sites: [WebsiteNavSite!]!
    status: WebsiteExperienceStatus
    version: Int
    "The fields that changed, before and after, as JSON objects."
    before_json: String!
    after_json: String!
    created_at: String!
  }

  type WebsiteExperienceLogPage {
    rows: [WebsiteExperienceLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "The emergency switch of one system."
  type WebsiteExperienceSwitch {
    enabled: Boolean!
    "Why it was turned off."
    reason: String!
    changed_by: String!
    changed_at: String
  }

  type WebsiteExperienceSettings {
    campaigns: WebsiteExperienceSwitch!
    occasions: WebsiteExperienceSwitch!
    "Seconds between two interrupting components for one visitor."
    cooldown_seconds: Int!
    "Most interrupting components one visitor sees in a session."
    max_intrusive: Int!
    updated_at: String
  }

  input WebsiteExperienceSafeguardsInput {
    "0 to 600."
    cooldown_seconds: Int!
    "0 to 10. 0 shows none."
    max_intrusive: Int!
  }

  "What the signed-in person may do."
  enum WebsiteExperiencePermission {
    CAMPAIGN_VIEW
    CAMPAIGN_CREATE
    CAMPAIGN_EDIT
    CAMPAIGN_PUBLISH
    CAMPAIGN_ANALYTICS
    OCCASION_VIEW
    OCCASION_CREATE
    OCCASION_EDIT
    OCCASION_PUBLISH
    OCCASION_ANALYTICS
    EMERGENCY_SWITCH
  }

  "A link that shows drafts on the real website, to whoever holds it, until it expires."
  type WebsiteExperiencePreview {
    url: String!
    token: String!
    site: WebsiteNavSite!
    path: String!
    "The website's origin: what the console's preview frame talks to."
    origin: String!
    expires_at: String!
    "What the page will show, as the exact JSON the website is sent."
    config_json: String!
  }

  input WebsiteExperiencePreviewInput {
    site: WebsiteNavSite!
    "The page to open; the home page when left out."
    path: String
    "Saved campaigns to show as they are drafted."
    campaign_ids: [ID!]
    "Saved occasions to show as they are drafted."
    occasion_ids: [ID!]
    "Also show what is live there now. true when left out."
    include_active: Boolean
  }

  "Unsaved work to draw in the console's preview."
  input WebsiteExperienceDraftInput {
    site: WebsiteNavSite!
    path: String
    campaign: WebsiteCampaignInput
    "The saved record the draft belongs to, so its live copy is not shown beside it."
    campaign_id: ID
    occasion: WebsiteOccasionInput
    occasion_id: ID
    "Other saved records to show together with it."
    campaign_ids: [ID!]
    occasion_ids: [ID!]
    include_active: Boolean
  }

  "A slot a website reported, or should have."
  type WebsiteExperienceSlotHealth {
    placement: WebsiteExperiencePlacement!
    "When a page that showed something last reported it. Null when none did in the last 7 days."
    last_seen_at: String
  }

  type WebsiteExperienceHealth {
    site: WebsiteNavSite!
    "Pages that showed something and reported today. Only visitors who allowed analytics report."
    loads_today: Int!
    "Components that failed to draw today."
    render_errors_today: Int!
    last_error: String!
    last_error_at: String
    slots: [WebsiteExperienceSlotHealth!]!
  }

  enum WebsiteExperienceEventType {
    "Could have shown on this page."
    ELIGIBLE
    IMPRESSION
    "A press anywhere on it, its buttons included."
    CLICK
    "A press on a button; sent beside CLICK."
    CTA_CLICK
    DISMISS
    INTERACTION
    RENDER_ERROR
  }

  input WebsiteExperienceEventInput {
    type: WebsiteExperienceEventType!
    kind: WebsiteExperienceEventKind!
    entity_id: ID!
    component_id: String!
    variant: String
    "The first of its type for this component in this browser."
    first: Boolean
    "RENDER_ERROR only."
    message: String
  }

  input WebsiteExperienceEventsInput {
    "Made up by the page for this batch; a batch sent twice counts once."
    batch_id: String!
    site: WebsiteNavSite!
    path: String!
    device: WebsiteExperienceDevice!
    "The slots the page has."
    slots: [WebsiteExperiencePlacement!]
    events: [WebsiteExperienceEventInput!]!
  }

  extend type Query {
    "The four websites: address, pages, and what can go where."
    websiteExperienceSites: [WebsiteExperienceSite!]!
    "The components of one system, with every value each one takes, its limits and when it is asked for."
    websiteExperienceComponents(kind: WebsiteExperienceKind!, type: String): [WebsiteExperienceComponent!]!
    "What a page of a website is sent at this moment, as JSON: every campaign and occasion that could show there, the winners first."
    websiteExperienceActive(site: WebsiteNavSite!, path: String): String!
    "Everything that would meet on the websites, across campaigns and occasions."
    websiteExperienceConflicts(site: WebsiteNavSite, include_drafts: Boolean): [WebsiteExperienceConflict!]!
    "A short-lived preview link for saved campaigns and occasions, together or alone. Changes nothing for visitors."
    websiteExperiencePreview(input: WebsiteExperiencePreviewInput!): WebsiteExperiencePreview!
    "The configuration of unsaved work, for the console's preview frame."
    websiteExperienceDraft(input: WebsiteExperienceDraftInput!): String!
    "Whether the websites ask, answer and draw as they should."
    websiteExperienceHealth: [WebsiteExperienceHealth!]!
    websiteExperienceSettings: WebsiteExperienceSettings!
    "What the signed-in person may do here."
    websiteExperiencePermissions: [WebsiteExperiencePermission!]!
  }

  extend type Mutation {
    "The emergency switch: off takes every campaign, or every occasion, off all four websites within a minute. Nothing is unpublished."
    setWebsiteExperienceSwitch(kind: WebsiteExperienceKind!, enabled: Boolean!, reason: String!): WebsiteExperienceSettings!
    "How often visitors may be interrupted, on every website."
    updateWebsiteExperienceSafeguards(input: WebsiteExperienceSafeguardsInput!): WebsiteExperienceSettings!
    "Counts what a page showed. Sent by the websites, only for visitors who allowed analytics."
    recordWebsiteExperienceEvents(input: WebsiteExperienceEventsInput!): Boolean!
  }
`;
