export const campaignTypeDefs = /* GraphQL */ `
  "How a campaign goes out."
  enum CampaignChannel {
    EMAIL
    WHATSAPP
    NOTIFICATION
    POPUP
    STATUS
    INSTAGRAM
    FACEBOOK
    THREADS
    YOUTUBE
    LINKEDIN
    X
  }

  enum CampaignState {
    DRAFT
    SCHEDULED
    "Going out now."
    SENDING
    "Stopped part-way; whoever is left can still be reached."
    PAUSED
    SENT
    "A post that went out on some accounts only."
    PARTIAL
    "Reached nobody."
    FAILED
    CANCELLED
    "A popup or a status that is being shown."
    LIVE
    "A popup or a status that is no longer shown."
    ENDED
  }

  enum CampaignAudienceKind {
    "A saved audience list."
    LIST
    "Every active Duncit account."
    ALL_USERS
    "Everybody subscribed to the newsletter."
    SUBSCRIBERS
    "Accounts picked one by one."
    PEOPLE
    "Typed-in numbers, which may belong to nobody."
    NUMBERS
    "Whoever follows the account a post is published on."
    FOLLOWERS
  }

  "A device an app campaign is shown on. WEB is the mobile website."
  enum CampaignDevice {
    WEB
    ANDROID
    IOS
  }

  "Who a recipient is."
  enum CampaignPersonType {
    USER
    "A newsletter address with no account behind it."
    SUBSCRIBER
    "A typed-in number."
    CONTACT
    VENUE_LEAD
    HOST_LEAD
    ECOMM_LEAD
    CREATOR_LEAD
    COMMUNITY_LEAD
    WA_USER_LEAD
  }

  enum CampaignRecipientStatus {
    PENDING
    SENDING
    SENT
    "In the audience, and left out for the reason given."
    SKIPPED
    FAILED
  }

  "Why somebody in the audience is left out."
  enum CampaignSkipReason {
    NO_EMAIL
    INVALID_EMAIL
    NO_NUMBER
    INVALID_NUMBER
    NOT_ON_WHATSAPP
    NO_NAME
    "A variable of the message would be empty for them."
    MISSING_VARIABLE
    "Somebody else in the audience has the same address, number or account."
    DUPLICATE
    OPTED_OUT
    "Has not said yes to marketing, while the campaign settings require it."
    NO_CONSENT
    "Flagged in the CRM as not to be put in campaigns."
    DO_NOT_CAMPAIGN
    "Already had this week's marketing messages."
    WEEKLY_CAP
    "Already had as many campaign emails as the settings allow."
    RECENTLY_MESSAGED
    "Reached by an earlier run of a repeating campaign."
    EARLIER_RUN
    "Has no Duncit account, and an app campaign only reaches accounts."
    NO_ACCOUNT
    ACCOUNT_INACTIVE
    "Uses none of the chosen devices."
    NO_DEVICE
    "In a list this campaign leaves out."
    EXCLUDED
    "Taken out of this campaign by hand."
    REMOVED
    "The campaign was cancelled before their turn."
    CANCELLED
  }

  enum CampaignEventKind {
    DELIVERED
    OPENED
    VIEWED
    CLICKED
    DISMISSED
    REPLIED
    UNSUBSCRIBED
  }

  "What can be done with a campaign as it stands."
  enum CampaignAction {
    EDIT
    LAUNCH
    PAUSE
    RESUME
    CANCEL
    RETRY
    END
    DELETE
    DUPLICATE
  }

  "Which of a campaign's people are asked for."
  enum CampaignRecipientFilter {
    ALL
    PENDING
    SENT
    DELIVERED
    OPENED
    NOT_OPENED
    CLICKED
    NOT_CLICKED
    REPLIED
    UNSUBSCRIBED
    DISMISSED
    CONVERTED
    SKIPPED
    FAILED
  }

  enum CampaignWhen {
    "Keep it as a draft."
    DRAFT
    "Start now."
    NOW
    "Start at the time given."
    LATER
  }

  enum EmailBodyMode {
    "MJML, typed or designed."
    MJML
    "Rich text from the editor."
    RICH
    "Plain text."
    TEXT
  }

  input CampaignContactInput {
    name: String!
    extension: String!
    number: String!
  }

  input CampaignAudienceInput {
    kind: CampaignAudienceKind!
    "For LIST: the saved audience."
    list_id: ID
    "Saved audiences whose people are left out, at most 20."
    exclude_list_ids: [ID!]
    "People taken out by hand: their keys from campaignAudiencePeople, at most 1000."
    removed: [ID!]
    "People put back by hand over the reason that left them out, by key, at most 1000. Whoever asked not to be written to, or has nothing to be written to on, stays left out."
    forced: [ID!]
    "For PEOPLE: the accounts."
    people: [ID!]
    "For NUMBERS: at most what one WhatsApp send allows."
    numbers: [CampaignContactInput!]
  }

  input CampaignScheduleInput {
    when: CampaignWhen!
    "For LATER: an ISO time in the future."
    at: String
  }

  type CampaignSkipCount {
    reason: CampaignSkipReason!
    count: Int!
  }

  type CampaignDeviceCount {
    device: CampaignDevice!
    count: Int!
  }

  "What one channel makes of an audience, before anything is sent. The send is made from the same plan."
  type CampaignVariableCount {
    "The variable, as it stands between the braces."
    name: String!
    count: Int!
  }

  type CampaignAudienceCheck {
    list_id: ID
    list_name: String!
    list_kind: AudienceListKind
    list_mode: AudienceListMode
    "Email and WhatsApp: of the people reached, how many have said yes to marketing."
    consented: Int!
    "Email and WhatsApp: how many of them have not."
    without_consent: Int!
    "Everybody in the audience."
    total: Int!
    "Whoever this channel will reach."
    reachable: Int!
    "Of them, how many were put back by hand. Nothing says that it gets to them."
    forced: Int!
    skips: [CampaignSkipCount!]!
    "Email and WhatsApp: how many of the people reached lack an address or number of their own, and are reached on one the contact mapping found, by where it was."
    found: [FoundContactSourceCount!]!
    "App campaigns: how many different Duncit accounts are in the audience."
    accounts: Int!
    "App campaigns: how many people in it have no account, and are never touched."
    no_account: Int!
    "App campaigns: how many of the people reached each chosen device can push to."
    push: [CampaignDeviceCount!]!
    "App campaigns: reached without a push, when they open the app."
    without_push: Int!
    "WhatsApp: how many of the people reached have a name on record."
    named: Int!
    "WhatsApp: how many of them have none. Nobody, unless include_unnamed is set."
    unnamed: Int!
    "WhatsApp: how many of them get a fallback for something they have nothing for."
    fallbacks: Int!
    "WhatsApp: how many have each variable, of the people reached and those only an empty variable leaves out."
    variables: [CampaignVariableCount!]!
    checked_at: String!
  }

  "Which people of an audience are asked for."
  enum CampaignAudiencePart {
    "Whoever the campaign will reach."
    REACHED
    "Whoever it leaves out."
    LEFT_OUT
  }

  "One person of an audience, before anything is sent. A lead's address is masked unless the viewer may read the CRM."
  type CampaignAudiencePerson {
    "This row of this answer."
    id: ID!
    "What removed and forced name them by. Empty for somebody who cannot be picked by hand."
    key: String!
    person_type: CampaignPersonType!
    name: String!
    "Where they are written to; empty for an app campaign."
    address: String!
    "Why they are left out; null for somebody it reaches."
    reason: CampaignSkipReason
    "Put back by hand."
    forced: Boolean!
    "Left out for a reason they may be put back over, with no promise that it gets to them."
    can_force: Boolean!
  }

  type CampaignAudiencePeoplePage {
    rows: [CampaignAudiencePerson!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CampaignAudience {
    kind: CampaignAudienceKind!
    list_id: ID
    "The list's name when the campaign launched."
    name: String!
    list_kind: AudienceListKind
    list_mode: AudienceListMode
  }

  type CampaignStats {
    "Everybody in the audience when it was prepared."
    total: Int!
    reachable: Int!
    "Not written to yet."
    pending: Int!
    sent: Int!
    delivered: Int!
    "People who opened, read or saw it."
    opened: Int!
    "People who followed a link."
    clicked: Int!
    replied: Int!
    dismissed: Int!
    unsubscribed: Int!
    skipped: Int!
    failed: Int!
    "Times it was opened, by everybody together."
    opens: Int!
    "Times a link was followed, by everybody together."
    clicks: Int!
    "Opened by a mail server on its own; never counted as a person."
    machine_opens: Int!
    "Bookings, payments and sign-ups by people who followed a link, inside the attribution window."
    conversions: Int!
    revenue: Float!
    cost: Float!
    currency: String!
  }

  "A campaign of any channel, as the tables list it."
  type Campaign {
    id: ID!
    channel: CampaignChannel!
    name: String!
    description: String!
    state: CampaignState!
    audience: CampaignAudience!
    scheduled_at: String
    started_at: String
    "When it finished."
    sent_at: String
    ends_at: String
    created_at: String!
    updated_at: String!
    created_by: String!
    error: String
    "Waiting until then."
    hold_until: String
    "QUIET_HOURS when it waits for them to end, APPROVAL when a reviewer must say yes first."
    hold_reason: String!
    stats: CampaignStats!
    actions: [CampaignAction!]!
  }

  type CampaignPage {
    rows: [Campaign!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CampaignExcludedList {
    list_id: ID!
    name: String!
  }

  "The audience as it was when the campaign launched, filters and all."
  type CampaignAudienceSnapshot {
    list_id: ID
    name: String!
    kind: AudienceListKind
    mode: AudienceListMode
    lead_types: [AudienceLeadType!]!
    search: String!
    filters: [CrmAudienceRule!]!
    crm_match: AudienceRuleMatch!
    crm_groups: [CrmAudienceGroup!]!
    excluded: [CampaignExcludedList!]!
  }

  type CampaignLink {
    index: Int!
    url: String!
    "LINK, CTA, UNSUBSCRIBE, BUTTON or TEXT."
    kind: String!
    clicks: Int!
    "Different people who followed it."
    people: Int!
    last_at: String
  }

  "One hour or day of a campaign, in the admin's time zone."
  type CampaignPoint {
    at: String!
    opened: Int!
    clicked: Int!
    delivered: Int!
  }

  type CampaignLabelCount {
    label: String!
    count: Int!
  }

  "Where and on what a campaign was opened and clicked, by people."
  type CampaignWhere {
    devices: [CampaignLabelCount!]!
    systems: [CampaignLabelCount!]!
    browsers: [CampaignLabelCount!]!
    countries: [CampaignLabelCount!]!
    cities: [CampaignLabelCount!]!
    platforms: [CampaignLabelCount!]!
  }

  "When people open and click: weekday 1 is Sunday."
  type CampaignHeatCell {
    weekday: Int!
    hour: Int!
    count: Int!
  }

  "The audience a saved campaign is set to."
  type CampaignAudienceChoice {
    kind: CampaignAudienceKind!
    list_id: ID
    exclude_list_ids: [ID!]!
    "People taken out by hand, by key."
    removed: [ID!]!
    "People put back by hand, by key."
    forced: [ID!]!
  }

  type EmailCampaignContent {
    subject: String!
    preheader: String!
    reply_to: String!
    body_mode: EmailBodyMode!
    "What was typed, in its own mode."
    body: String!
    "The email as it was sent; empty until it is."
    html: String!
    ignore_quiet: Boolean!
    audience: CampaignAudienceChoice!
  }

  type CampaignDetail {
    campaign: Campaign!
    "Null for a campaign sent before audiences were kept with it."
    audience: CampaignAudienceSnapshot
    skips: [CampaignSkipCount!]!
    links: [CampaignLink!]!
    "HOUR or DAY."
    timeline_unit: String!
    timeline: [CampaignPoint!]!
    where: CampaignWhere!
    heatmap: [CampaignHeatCell!]!
    email: EmailCampaignContent
  }

  "One person a campaign was for. A lead's address is masked unless the viewer may read the CRM."
  type CampaignRecipient {
    id: ID!
    campaign_id: ID!
    person_type: CampaignPersonType!
    person_id: ID
    name: String!
    address: String!
    "Set when the address is not on their own record: what the contact mapping matched on, and where it found it."
    found_via: FoundContactVia
    found_source: FoundContactSource
    status: CampaignRecipientStatus!
    reason_code: CampaignSkipReason
    reason: String!
    sent_at: String
    delivered_at: String
    opened_at: String
    open_count: Int!
    clicked_at: String
    click_count: Int!
    replied_at: String
    dismissed_at: String
    unsubscribed_at: String
    conversions: Int!
    revenue: Float!
    cost: Float!
    created_at: String!
  }

  type CampaignRecipientPage {
    rows: [CampaignRecipient!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One thing one person did with a campaign."
  type CampaignEvent {
    id: ID!
    kind: CampaignEventKind!
    "PIXEL, IMAGE, LINK, APP, AISENSY, MAIL_APP or PAGE."
    source: String!
    at: String!
    link_index: Int
    url: String!
    "WEB, ANDROID or IOS for an app campaign."
    platform: String!
    device_type: String!
    os: String!
    browser: String!
    country: String!
    region: String!
    city: String!
    recipient_id: ID
  }

  type CampaignRecipientDetail {
    recipient: CampaignRecipient!
    "Everything they did, oldest first."
    events: [CampaignEvent!]!
  }

  type EmailCampaignPreview {
    subject: String!
    html: String!
    errors: [String!]!
    "The variables it uses."
    variables: [String!]!
    "Variables nothing fills: they would be sent as they are."
    unknown_variables: [String!]!
    size_kb: Float!
  }

  type CampaignVariable {
    name: String!
    sample: String!
  }

  type CampaignFigures {
    campaigns: Int!
    reachable: Int!
    sent: Int!
    delivered: Int!
    opened: Int!
    clicked: Int!
    replied: Int!
    unsubscribed: Int!
    skipped: Int!
    failed: Int!
    conversions: Int!
    revenue: Float!
    cost: Float!
    "Each rate is 0 to 1, of the people written to. Posts on a network are seen rather than sent: they are left out of the rates, or on their own have a click_rate of whoever they reached."
    delivery_rate: Float!
    open_rate: Float!
    click_rate: Float!
    unsubscribe_rate: Float!
    conversion_rate: Float!
  }

  type CampaignChannelFigures {
    channel: CampaignChannel!
    campaigns: Int!
    reachable: Int!
    sent: Int!
    delivered: Int!
    opened: Int!
    clicked: Int!
    replied: Int!
    unsubscribed: Int!
    skipped: Int!
    failed: Int!
    conversions: Int!
    revenue: Float!
    cost: Float!
    delivery_rate: Float!
    open_rate: Float!
    click_rate: Float!
    unsubscribe_rate: Float!
    conversion_rate: Float!
  }

  type CampaignDashboard {
    currency: String!
    totals: CampaignFigures!
    "The same length of time just before."
    previous: CampaignFigures!
    by_channel: [CampaignChannelFigures!]!
    timeline: [CampaignPoint!]!
    heatmap: [CampaignHeatCell!]!
    top: [Campaign!]!
    upcoming: [Campaign!]!
    running: [Campaign!]!
    "Paused or failed: waiting for somebody."
    attention: [Campaign!]!
    drafts: Int!
  }

  type CampaignSettings {
    "Email and WhatsApp campaigns go only to those who said yes."
    require_consent: Boolean!
    "Hold marketing messages between these times, in the admin's time zone."
    quiet_enabled: Boolean!
    quiet_from: String!
    quiet_to: String!
    "How many days after a click a booking, payment or sign-up still counts."
    attribution_days: Int!
    "Tag links to Duncit pages with utm_source, utm_medium and utm_campaign."
    utm_enabled: Boolean!
    email_per_minute: Int!
    "At most this many campaign emails per address in email_cap_days; 0 is no limit."
    email_cap_count: Int!
    email_cap_days: Int!
    email_reply_to: String!
    email_test_to: [String!]!
    whatsapp_per_minute: Int!
    "Refuse to start a send the AiSensy wallet cannot pay for."
    whatsapp_block_low_wallet: Boolean!
    "Warn when the wallet is at or below this; 0 is no warning."
    whatsapp_low_wallet: Float!
    app_per_minute: Int!
    app_devices: [CampaignDevice!]!
    "How many days a popup or a status is shown unless the campaign says otherwise."
    popup_days: Int!
    social_sync_hours: Int!
    "How many days after publishing a post's figures keep being read."
    social_insight_days: Int!
  }

  "Every field is optional: one left out keeps its value."
  input CampaignSettingsInput {
    require_consent: Boolean
    quiet_enabled: Boolean
    quiet_from: String
    quiet_to: String
    attribution_days: Int
    utm_enabled: Boolean
    email_per_minute: Int
    email_cap_count: Int
    email_cap_days: Int
    email_reply_to: String
    email_test_to: [String!]
    whatsapp_per_minute: Int
    whatsapp_block_low_wallet: Boolean
    whatsapp_low_wallet: Float
    app_per_minute: Int
    app_devices: [CampaignDevice!]
    popup_days: Int
    social_sync_hours: Int
    social_insight_days: Int
  }

  input EmailCampaignInput {
    "Set to change a saved campaign that has not started."
    id: ID
    name: String!
    description: String
    audience: CampaignAudienceInput!
    subject: String
    "What a mail app shows after the subject."
    preheader: String
    reply_to: String
    "MJML by default."
    body_mode: EmailBodyMode
    "May use {{first_name}}, {{full_name}}, {{city}} and the others from emailCampaignVariables, with a fallback as {{first_name|there}}."
    body: String
    "Send inside quiet hours too."
    ignore_quiet: Boolean
    schedule: CampaignScheduleInput!
  }

  input EmailPreviewInput {
    subject: String
    preheader: String
    body_mode: EmailBodyMode
    body: String
    reply_to: String
  }

  "One campaign one person was part of."
  type PersonCampaign {
    "The person's own row in the campaign."
    id: ID!
    channel: CampaignChannel!
    campaign_id: ID!
    "Null for a campaign since deleted, or a message sent before there were campaigns."
    campaign: Campaign
    title: String!
    recipient: CampaignRecipient!
    "Everything they did with it, oldest first: each open and each link, with the time and the device."
    events: [CampaignEvent!]!
  }

  type PersonCampaignPage {
    rows: [PersonCampaign!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CampaignChannelCount {
    channel: CampaignChannel!
    count: Int!
  }

  "A person's campaigns in a few figures."
  type PersonCampaignSummary {
    campaigns: Int!
    sent: Int!
    opened: Int!
    clicked: Int!
    unsubscribed: Int!
    conversions: Int!
    revenue: Float!
    last_at: String
    by_channel: [CampaignChannelCount!]!
  }

  extend type Query {
    "What a channel makes of an audience before anything is sent: how many it reaches, how many it leaves out and why."
    campaignAudienceCheck(channel: CampaignChannel!, audience: CampaignAudienceInput!, devices: [CampaignDevice!], template_params: [String!], campaign_id: ID, include_unnamed: Boolean): CampaignAudienceCheck!
    "One page of the people a channel reaches in an audience, or leaves out and why, before anything is sent: the check's own answer, person by person."
    campaignAudiencePeople(channel: CampaignChannel!, audience: CampaignAudienceInput!, part: CampaignAudiencePart!, devices: [CampaignDevice!], template_params: [String!], campaign_id: ID, include_unnamed: Boolean, query: TableQueryInput): CampaignAudiencePeoplePage!
    "One page of campaigns, of the channels asked for or of every channel the viewer works with. list_id keeps the ones sent to one saved audience; deleted_only keeps the ones with a post taken down on its network that nobody has marked as seen."
    campaignsTable(channels: [CampaignChannel!], list_id: ID, query: TableQueryInput, deleted_only: Boolean): CampaignPage!
    "One campaign in full: its audience as it was, its links, when and on what it was opened, and its content."
    campaignDetail(channel: CampaignChannel!, id: ID!): CampaignDetail!
    "One page of the people a campaign was for, with what each of them did."
    campaignRecipientsTable(channel: CampaignChannel!, id: ID!, which: CampaignRecipientFilter, query: TableQueryInput): CampaignRecipientPage!
    "One person of a campaign, with every open, click and reply of theirs."
    campaignRecipient(channel: CampaignChannel!, id: ID!, recipient_id: ID!): CampaignRecipientDetail!
    "Everybody a campaign was for, as a CSV file's text."
    campaignRecipientsCsv(channel: CampaignChannel!, id: ID!, which: CampaignRecipientFilter): String!
    "What campaigns did between two ISO times, against the same length of time before, and what needs somebody now."
    campaignDashboard(from: String!, to: String!, channels: [CampaignChannel!]): CampaignDashboard!
    "How campaigns run: quiet hours, speeds, limits, attribution and link tags."
    campaignSettings: CampaignSettings!
    "An email as somebody would read it, with what it uses and what nothing fills."
    previewEmailCampaign(input: EmailPreviewInput!): EmailCampaignPreview!
    "Everything an email campaign may say about the person it is written to, and about Duncit."
    emailCampaignVariables: [CampaignVariable!]!
    "Every campaign a Duncit account was part of, newest first, on every channel or the ones asked for."
    userCampaigns(user_id: ID!, channels: [CampaignChannel!], query: TableQueryInput): PersonCampaignPage!
    "A Duncit account's campaigns in a few figures."
    userCampaignSummary(user_id: ID!): PersonCampaignSummary!
    "Everything a Duncit account did with one campaign of theirs, oldest first. recipient_id is the id of its row in userCampaigns."
    userCampaignEvents(user_id: ID!, recipient_id: ID!): [CampaignEvent!]!
    "Every campaign a CRM lead was part of, newest first, on every channel or the ones asked for."
    leadCampaigns(lead_type: AudienceLeadType!, lead_id: ID!, channels: [CampaignChannel!], query: TableQueryInput): PersonCampaignPage!
    "A CRM lead's campaigns in a few figures."
    leadCampaignSummary(lead_type: AudienceLeadType!, lead_id: ID!): PersonCampaignSummary!
    "Everything a CRM lead did with one campaign of theirs, oldest first. recipient_id is the id of its row in leadCampaigns."
    leadCampaignEvents(lead_type: AudienceLeadType!, lead_id: ID!, recipient_id: ID!): [CampaignEvent!]!
  }

  extend type Mutation {
    "Save an email campaign, and start it now, schedule it or keep it as a draft."
    saveEmailCampaign(input: EmailCampaignInput!): Campaign!
    "Send an email to a few addresses to see it first. Nothing is tracked and the campaign is not started. Answers how many went out."
    sendEmailCampaignTest(input: EmailPreviewInput!, to: [String!]): Int!
    "Start a saved campaign now, or at the time given."
    launchCampaign(channel: CampaignChannel!, id: ID!, schedule: CampaignScheduleInput!): Campaign!
    "Stop a campaign that is going out; it can be resumed."
    pauseCampaign(channel: CampaignChannel!, id: ID!): Campaign!
    "Carry on with a paused campaign's remaining people."
    resumeCampaign(channel: CampaignChannel!, id: ID!): Campaign!
    "Call a campaign off: whoever has not been reached never is."
    cancelCampaign(channel: CampaignChannel!, id: ID!): Campaign!
    "Stop showing a popup or a status that is live."
    endCampaign(channel: CampaignChannel!, id: ID!): Campaign!
    "Try the people a finished campaign failed to reach again. Nobody is written to twice."
    retryCampaign(channel: CampaignChannel!, id: ID!): Campaign!
    "Delete a draft, or a campaign that reached nobody."
    deleteCampaign(channel: CampaignChannel!, id: ID!): Boolean!
    "Save a fixed audience out of a campaign's people, such as everybody who clicked or did not open it."
    createAudienceFromCampaign(channel: CampaignChannel!, id: ID!, which: CampaignRecipientFilter!, name: String!): AudienceList!
    "Change how campaigns run."
    updateCampaignSettings(input: CampaignSettingsInput!): CampaignSettings!
  }
`;
