export const marketingTypeDefs = /* GraphQL */ `
  "Email is the only campaign channel; WhatsApp campaigns were removed."
  enum MarketingCampaignChannel {
    EMAIL
  }

  enum MarketingCampaignAudience {
    ALL_USERS
    NEWSLETTER_SUBSCRIBERS
    "Everybody currently matching a saved audience list."
    AUDIENCE_LIST
  }

  enum MarketingCampaignStatus {
    DRAFT
    SCHEDULED
    SENDING
    SENT
    FAILED
  }

  enum MarketingCampaignCardType {
    POD
    CLUB
  }

  type MarketingCampaignCard {
    type: MarketingCampaignCardType
    ref_id: String
    title: String
    description: String
    image_url: String
    cta_url: String
  }

  type MarketingCampaign {
    campaign_id: ID!
    name: String!
    channel: MarketingCampaignChannel!
    audience: MarketingCampaignAudience!
    "AUDIENCE_LIST audience only — recipients are recomputed at send time."
    audience_list_id: ID
    subject: String!
    mjml: String!
    rendered_html: String
    card: MarketingCampaignCard
    scheduled_at: String
    sent_at: String
    status: MarketingCampaignStatus!
    recipient_count: Int!
    "Times the open pixel loaded — a total, not a headcount."
    open_count: Int!
    "Times an image in the email was fetched. Survives a blocked pixel."
    image_load_count: Int!
    "Times a tracked link in the email was followed."
    click_count: Int!
    "First evidence anyone opened it — pixel, image load or click."
    first_opened_at: String
    last_opened_at: String
    tracked_links: [TrackedLink!]!
    tracked_images: [TrackedImage!]!
    delivery: CampaignDelivery
    error: String
    created_at: String!
    updated_at: String!
  }

  "Server-side table page for the shared table engine (marketingCampaignsTable)."
  type MarketingCampaignTablePage {
    rows: [MarketingCampaign!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  enum TrackedLinkKind {
    LINK
    "A link MJML rendered as a button."
    CTA
    "An opt-out, kept apart so it never reads as ordinary engagement."
    UNSUBSCRIBE
  }

  type TrackedLink {
    url: String!
    kind: TrackedLinkKind!
    click_count: Int!
  }

  type TrackedImage {
    url: String!
    load_count: Int!
  }

  """
  What the SMTP server said at handover. Acceptance, not inbox delivery — a
  mailbox that accepts and then bounces is invisible from here.
  """
  type CampaignDelivery {
    accepted: Int!
    rejected: Int!
    rejected_addresses: [String!]!
  }

  "A placeholder a campaign may use, e.g. {{app_name}}."
  type MarketingCampaignVariable {
    name: String!
    description: String!
    "What this variable renders to right now."
    sample: String!
  }

  type MarketingCampaignPreviewCard {
    id: ID!
    type: MarketingCampaignCardType!
    title: String!
    description: String
    image_url: String
    cta_url: String
    meta: String
  }

  input MarketingCampaignInput {
    name: String!
    channel: MarketingCampaignChannel!
    audience: MarketingCampaignAudience!
    "Required when audience is AUDIENCE_LIST."
    audience_list_id: ID
    subject: String!
    mjml: String!
    card_type: MarketingCampaignCardType
    card_ref_id: ID
    scheduled_at: String
    send_now: Boolean
  }

  input MarketingCampaignPreviewInput {
    subject: String!
    mjml: String!
    card_type: MarketingCampaignCardType
    card_ref_id: ID
  }

  type MarketingCampaignRender {
    subject: String!
    html: String!
    errors: [String!]!
    detected_variables: [String!]!
  }

  """
  One targetable person. Deliberately narrower than the admin User type: a
  campaign tool has no business with payout percentages, postal addresses or
  raw birthdates, so this carries the derived age instead of the date of birth
  and omits the rest.
  """
  type AudienceMember {
    id: ID!
    full_name: String!
    email: String
    phone: String
    "Derived from the date of birth. Null when the account never supplied one."
    age: Int
    city: String
    state: String
    zone: String
    pincode: String
    country: String
    locale: String
    status: String
    roles: [String!]!
    email_verified: Boolean!
    phone_verified: Boolean!
    "True when the WhatsApp number on the account has been verified."
    whatsapp_reachable: Boolean!
    """
    Push platforms this person can currently be reached on (ANDROID / IOS /
    WEB). Empty when they have never granted push or have since logged out —
    this is reachability, not an inventory of the devices they own.
    """
    push_platforms: [String!]!
    last_login_provider: String
    last_login_at: String
    created_at: String
  }

  "Server-side table page for the shared table engine (audienceTable)."
  type AudienceTablePage {
    rows: [AudienceMember!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A category at least one person has picked as an interest."
  type AudienceInterestOption {
    id: ID!
    name: String!
  }

  "One saved criterion, in the shared table-filter shape."
  type AudienceListFilter {
    field: String!
    op: String!
    value: String
    values: [String!]!
  }

  input AudienceListFilterInput {
    field: String!
    op: String!
    value: String
    values: [String!]
  }

  """
  A saved audience list, of Duncit accounts or of CRM leads. A LIVE list stores
  the filter CRITERIA, not the people — opening it re-runs them, so the
  membership and the count are always current. A FIXED list holds whoever
  matched when it was saved, and a GROWING one everybody who ever has. On an
  IN_APP list people added by hand are unioned on top, and people removed by
  hand are subtracted; a FIXED list takes neither.
  """
  type AudienceList {
    id: ID!
    "Who it holds. Lists saved before CRM audiences are IN_APP."
    kind: AudienceListKind!
    mode: AudienceListMode!
    "CRM only."
    lead_types: [AudienceLeadType!]!
    "CRM only: how the groups below are joined."
    crm_match: AudienceRuleMatch!
    crm_groups: [CrmAudienceGroup!]!
    "FIXED: when its members were taken. GROWING: when new matches were last added. Null on a LIVE list."
    members_synced_at: String
    name: String!
    description: String!
    owner: String!
    owner_user_id: ID
    filters: [AudienceListFilter!]!
    "The free text saved with the filters; whoever is in the list matches it as well. Empty when there is none."
    search: String!
    "How many people were added to this list by hand."
    manual_member_count: Int!
    "How many people were taken out of this list by hand."
    excluded_member_count: Int!
    """
    How many people are in the list right now: everyone matching the criteria,
    plus everyone added by hand. Somebody who is both is counted once.
    """
    member_count: Int!
    created_at: String
    updated_at: String
  }

  input AudienceListInput {
    name: String!
    description: String
    owner: String!
    "The account behind the owner name, when picked from the portal-access list."
    owner_user_id: ID
    filters: [AudienceListFilterInput!]
    "Free text, up to 200 characters: what audienceTable was searched for. Saved with the filters."
    search: String
    "LIVE by default. It cannot be changed later."
    mode: AudienceListMode
  }

  "Somebody who can open the Marketing portal, and so can own a list."
  type AudienceListOwner {
    id: ID!
    name: String!
    email: String!
    "True for a SUPER_ADMIN, who reaches every portal."
    is_admin: Boolean!
  }

  "Server-side table page for the shared table engine (audienceListsTable)."
  type AudienceListTablePage {
    rows: [AudienceList!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Dropdown values for the audience filters whose options are data, not a fixed list."
  type AudienceFilterOptions {
    interests: [AudienceInterestOption!]!
    "Role keys actually held by somebody in the audience."
    roles: [String!]!
  }

  type MarketingDashboardPoint {
    label: String!
    count: Int!
  }

  type MarketingDashboardDaily {
    date: String!
    count: Int!
  }

  type MarketingDashboardTopLink {
    id: ID!
    label: String!
    code: String!
    clicks: Int!
    revenue: Float!
  }

  type MarketingDashboardLinks {
    total_clicks: Int!
    unique_visitors: Int!
    conversions: Int!
    revenue: Float!
    conversion_rate: Float!
    daily: [MarketingDashboardDaily!]!
    platforms: [MarketingDashboardPoint!]!
    countries: [MarketingDashboardPoint!]!
    "Links accepting traffic right now."
    active: Int!
    total: Int!
    top: [MarketingDashboardTopLink!]!
  }

  type MarketingDashboardRecentCampaign {
    campaign_id: ID!
    name: String!
    sent_at: String
    recipient_count: Int!
    open_count: Int!
    click_count: Int!
    open_rate: Float!
  }

  type MarketingDashboardCampaigns {
    sent: Int!
    scheduled: Int!
    failed: Int!
    recipients: Int!
    opens: Int!
    clicks: Int!
    open_rate: Float!
    click_rate: Float!
    recent: [MarketingDashboardRecentCampaign!]!
  }

  type MarketingDashboardAudience {
    lists: Int!
  }

  type MarketingDashboardAds {
    live: Int!
    pending: Int!
  }

  type MarketingDashboardSocial {
    "Accounts whose token still works."
    connected: Int!
    "Accounts that expired or errored and need reconnecting."
    attention: Int!
    "Posts the networks reported in the window, across every account."
    posts: Int!
    engagement: Int!
    views: Int!
    "Engagement per network, busiest first; a network with none is left out."
    by_platform: [MarketingDashboardPoint!]!
    "Posts written here that went out in the window, even to only some of their networks."
    published: Int!
    "Posts waiting for their slot."
    upcoming: Int!
    "Posts that failed on at least one network and need a look."
    failed: Int!
  }

  type MarketingDashboardLeads {
    "Leads the searches turned up in the window."
    found: Int!
    "Of those, the ones the AI scored at or above qualified_score."
    qualified: Int!
    qualified_score: Int!
    "The whole pipeline by stage, in pipeline order; an empty stage is left out."
    by_status: [MarketingDashboardPoint!]!
  }

  type MarketingDashboardRuns {
    awaiting_approval: Int!
    running: Int!
    "Runs started in the window that completed."
    completed: Int!
    "Runs that failed, or only partly completed, in the window."
    failed: Int!
    "What the AI steps of the window's runs cost, in US dollars — the AI portal's rate card prices every model in dollars."
    spend: Float!
  }

  "What is waiting in the Inbox right now, comments and DMs together — the Inbox's All tab cards. Not windowed."
  type MarketingDashboardInbox {
    "Open comments and DMs."
    open: Int!
    "Open ones the AI review flagged."
    flagged: Int!
    "Open ones nobody is assigned to."
    unassigned: Int!
    "Open ones assigned to the person asking."
    mine: Int!
    "Open DM conversations."
    open_dms: Int!
  }

  "Everything the Marketing console opens on, in one round trip."
  type MarketingDashboard {
    "The window the activity figures cover, in days."
    days: Int!
    links: MarketingDashboardLinks!
    campaigns: MarketingDashboardCampaigns!
    audience: MarketingDashboardAudience!
    ads: MarketingDashboardAds!
    social: MarketingDashboardSocial!
    leads: MarketingDashboardLeads!
    runs: MarketingDashboardRuns!
    "The Inbox's workload for the person asking; worked out only when asked for."
    inbox: MarketingDashboardInbox!
  }

  "One lead a campaign was sent to. The address is masked unless the viewer may read the CRM."
  type MarketingCampaignRecipient {
    id: ID!
    name: String!
    email: String!
    lead_type: AudienceLeadType!
    lead_id: ID!
    "SENDING, SENT, SKIPPED (left out) or FAILED."
    status: String!
    reason: String!
    opened_at: String
    clicked_at: String
    created_at: String!
  }

  type MarketingCampaignRecipientPage {
    rows: [MarketingCampaignRecipient!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    marketingDashboard(days: Int): MarketingDashboard!
    """
    The marketing Target Audience list. Soft-deleted accounts are always
    excluded. Besides the account's plain fields ('gender' and 'platform_used'
    among them), these are resolved server-side: 'age' (a date-of-birth range),
    'whatsapp', 'push_platform', 'interest_category', 'has_booked',
    'last_booked_at' and 'pods_attended'.
    is_true / is_false: 'has_email', 'has_phone', 'has_whatsapp_number',
    'email_opted_out', 'whatsapp_opted_out' (marketing), 'is_host',
    'is_venue_owner', 'is_ecomm_partner'.
    How long ago, in days: 'last_active', 'campaign_received',
    'campaign_opened', 'campaign_clicked' — lte N (in the last N days), gte N
    (not in them, or never), is_true (ever), is_false (never).
    """
    audienceTable(query: TableQueryInput): AudienceTablePage!
    "Dropdown values for the audience filters that are driven by data."
    audienceFilterOptions: AudienceFilterOptions!
    "Saved audience lists of one kind. IN_APP when left out."
    audienceListsTable(query: TableQueryInput, kind: AudienceListKind): AudienceListTablePage!
    """
    Who is in one saved list right now — the criteria re-run, plus everyone
    added by hand. The union is resolved here so a list's detail page can never
    show a membership that differs from what the next send reaches.
    """
    audienceListMembersTable(list_id: ID!, query: TableQueryInput): AudienceTablePage!
    """
    Who may still be ADDED to one saved list — the whole audience minus whoever
    the list already holds. Derived from the same membership the query above
    renders, so the Add-user picker cannot offer somebody already in the list.
    """
    audienceListCandidatesTable(list_id: ID!, query: TableQueryInput): AudienceTablePage!
    "One saved list, with its member count recomputed."
    audienceList(id: ID!): AudienceList
    "Everybody who can open this portal — the assignable owners for a list."
    audienceListOwners: [AudienceListOwner!]!
    """
    Every saved list, for the audience dropdowns. Each carries its live reach.
    Only IN_APP lists unless kinds names more: a CRM list can be sent an email or
    a WhatsApp message, and nothing that needs an account.
    """
    audienceLists(kinds: [AudienceListKind!]): [AudienceList!]!
    marketingCampaigns: [MarketingCampaign!]!
    "One campaign in full, including its rendered HTML — powers the View dialog."
    marketingCampaign(campaign_id: ID!): MarketingCampaign!
    "Every variable a campaign may use, with a live sample of its value."
    marketingCampaignVariables: [MarketingCampaignVariable!]!
    marketingCampaignsTable(query: TableQueryInput): MarketingCampaignTablePage!
    "What happened to each lead a campaign to a CRM audience was sent to. Empty for every other campaign."
    marketingCampaignRecipientsTable(campaign_id: ID!, query: TableQueryInput): MarketingCampaignRecipientPage! @deprecated(reason: "Use campaignRecipientsTable, which has everybody a campaign was for.")
    marketingCampaignPreviewCards(type: MarketingCampaignCardType!): [MarketingCampaignPreviewCard!]!
    renderMarketingCampaign(input: MarketingCampaignPreviewInput!): MarketingCampaignRender!
  }

  extend type Mutation {
    createAudienceList(input: AudienceListInput!): AudienceList!
    """
    A FIXED copy of a list: whoever it holds right now, for good. The original
    is left as it is. Works for IN_APP and CRM lists alike.
    """
    duplicateAudienceListAsFixed(id: ID!, name: String!): AudienceList!
    """
    Add hand-picked people to a saved list, on top of its criteria. Adding
    somebody already in the list is a no-op, and ids of closed accounts are
    dropped rather than stored.
    """
    addAudienceListMembers(id: ID!, user_ids: [ID!]!): AudienceList!
    """
    Take one person out of a saved list. A list stores criteria, not people, so
    this records a removal rather than deleting a row: the person stays out as
    the criteria re-run, and is offered by the picker again if they should
    return. Removing somebody the list never held succeeds quietly.
    """
    removeAudienceListMember(id: ID!, user_id: ID!): AudienceList!
    deleteAudienceList(id: ID!): Boolean!
    createMarketingCampaign(input: MarketingCampaignInput!): MarketingCampaign!
    sendMarketingCampaign(campaign_id: ID!): MarketingCampaign!
    """
    Delete a campaign. A scheduled one has its pending send cancelled with it;
    a campaign that is sending right now is refused.
    """
    deleteMarketingCampaign(campaign_id: ID!): Boolean!
  }
`;