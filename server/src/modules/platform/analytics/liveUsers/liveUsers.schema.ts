export const liveUsersTypeDefs = /* GraphQL */ `
  "The period a Real-Time Users reading covers, on the admin's time zone. TODAY is compared with yesterday up to the same time."
  enum LiveUsersRange {
    TODAY
    LAST_24_HOURS
    LAST_7_DAYS
    LAST_30_DAYS
    ALL_TIME
  }

  "The member platforms the dashboard filters by. MWEB is the member web (mWeb and the native web build)."
  enum LiveUsersPlatform {
    ANDROID
    IOS
    MWEB
  }

  "The one platform an account signed up on. OTHER: created by staff or a tool. UNKNOWN: created before it was recorded and not yet inferred."
  enum LiveUsersSignupPlatform {
    ANDROID
    IOS
    MWEB
    OTHER
    UNKNOWN
  }

  "HOUR for today and the last 24 hours, DAY for 7 and 30 days, MONTH for all time."
  enum LiveUsersGranularity {
    HOUR
    DAY
    MONTH
  }

  "Country, State and City (a Location id) narrow each other; platform and range apply to every figure. Every field is optional."
  input LiveUsersFilter {
    range: LiveUsersRange
    country: String
    state: String
    location_id: ID
    platform: LiveUsersPlatform
  }

  """
  Registered members, each counted once (by sign-up platform). total: every live account (all time, inside the place and platform filter).
  in_range: registered in the period. today: registered since midnight. previous: registered in the period before (null for all time).
  growth_pct: in_range against previous, in percent (null when there is nothing to compare). unknown_platform: of total, accounts with no recorded sign-up platform.
  """
  type LiveUsersRegistrations {
    total: Int!
    in_range: Int!
    today: Int!
    previous: Int
    growth_pct: Float
    unknown_platform: Int!
  }

  "Registrations per sign-up platform (always every platform, so the split shows the whole) and people active on it now (null for OTHER and UNKNOWN)."
  type LiveUsersPlatformRow {
    platform: LiveUsersSignupPlatform!
    total: Int!
    in_range: Int!
    today: Int!
    active_now: Int
  }

  """
  People with an app or member-web session in the last window_minutes (only clients with analytics consent report sessions, so it is a floor).
  people: signed-in members by account plus signed-out visitors by device, each once. visitors_included is false when the reading is narrowed
  to a place: visitors have none and are left out.
  """
  type LiveUsersActiveNow {
    people: Int!
    devices: Int!
    window_minutes: Int!
    visitors_included: Boolean!
  }

  "One step of the growth line: new registrations in the bucket starting at 'at' (ISO instant) and the running total of registered members."
  type LiveUsersGrowthPoint {
    at: String!
    new_users: Int!
    cumulative: Int!
  }

  """
  One city (a Location; location_id null = members with no selected city). android/ios/mweb/other/unknown: registrations per sign-up platform,
  all time. total/in_range/previous/growth_pct follow the platform filter. active_now: signed-in members active now.
  """
  type LiveUsersLocationRow {
    location_id: ID
    city: String!
    state: String!
    country: String!
    country_code: String!
    lat: Float
    lng: Float
    total: Int!
    android: Int!
    ios: Int!
    mweb: Int!
    other: Int!
    unknown: Int!
    in_range: Int!
    previous: Int!
    growth_pct: Float
    active_now: Int!
  }

  "A Location the Country, State and City filters can pick."
  type LiveUsersLocationOption {
    location_id: ID!
    country: String!
    state: String!
    city: String!
  }

  """
  The stores' OFFICIAL downloads (App Downloads), delayed one to three days and always with their state. range: per platform over the period's
  store days, with store downloads by country. today: today's figure (almost always NOT_YET_REPORTED) and each store's newest published day.
  Never added to registrations or active users.
  """
  type LiveUsersDownloads {
    range: PlatformDownloadBreakdown!
    today: TodayDownloads!
  }

  """
  One reading of the Real-Time Users dashboard. Registrations and active users are real time; downloads come from the stores with a delay
  and are null when the reader is held to a place (City / Zonal Admin) or the platform filter is MWEB.
  """
  type LiveUsersDashboard {
    generated_at: String!
    zone: String!
    range: LiveUsersRange!
    granularity: LiveUsersGranularity!
    "True when the reader only sees their own city or zones."
    scoped: Boolean!
    "Start of the period (ISO instant); null for all time."
    window_from: String
    registrations: LiveUsersRegistrations!
    platforms: [LiveUsersPlatformRow!]!
    active_now: LiveUsersActiveNow!
    growth: [LiveUsersGrowthPoint!]!
    "Cities by registered members, largest first (at most 200)."
    locations: [LiveUsersLocationRow!]!
    downloads: LiveUsersDownloads
    options: [LiveUsersLocationOption!]!
  }

  "PUBLIC: anyone with the link. PASSWORD: anyone with the link and its password. SIGNED_IN: staff signed in with a dashboard role."
  enum LiveLinkAccess {
    PUBLIC
    PASSWORD
    SIGNED_IN
  }

  enum LiveLinkState {
    ACTIVE
    EXPIRED
    REVOKED
  }

  type LiveLinkFilter {
    range: LiveUsersRange!
    country: String
    state: String
    location_id: ID
    platform: LiveUsersPlatform
  }

  "A share link to the Real-Time Users dashboard. It only ever opens totals, never a person."
  type LiveDashboardLink {
    id: ID!
    label: String!
    access: LiveLinkAccess!
    filter: LiveLinkFilter!
    url: String!
    "The duncit.com short link; null when it could not be made (the url still works)."
    short_url: String
    state: LiveLinkState!
    expires_at: String!
    revoked_at: String
    created_at: String!
    created_by: ID!
    view_count: Int!
    last_viewed_at: String
  }

  "What a screen needs to open a link before any figure is shown."
  type LiveDashboardLinkInfo {
    access: LiveLinkAccess!
    label: String!
    filter: LiveLinkFilter!
    state: LiveLinkState!
    expires_at: String!
  }

  "A pass for a PASSWORD link, sent with each reading until expires_at."
  type LiveDashboardPass {
    pass: String!
    expires_at: String!
  }

  """
  label: 1-80 characters. password: 8-100 characters, only (and always) for PASSWORD. expires_in_days: 1-90.
  filter: the filters the link opens with (the viewer can still change them). PUBLIC needs SUPER_ADMIN.
  """
  input LiveDashboardLinkInput {
    label: String!
    access: LiveLinkAccess!
    password: String
    expires_in_days: Int!
    filter: LiveUsersFilter
  }

  extend type Query {
    "Real-Time Users dashboard: registrations by platform and city, active users now, the growth line and store downloads. SUPER_ADMIN, ANALYTICS_MANAGER, or CITY/ZONAL_ADMIN (their place only)."
    liveUsersDashboard(filter: LiveUsersFilter): LiveUsersDashboard!
    "Share links to the Real-Time Users dashboard, newest first (at most 100). SUPER_ADMIN or ANALYTICS_MANAGER."
    liveDashboardLinks: [LiveDashboardLink!]!
    "How a dashboard share link opens (access, label, filters, state) — no figures. Public: the token is the key."
    liveDashboardLinkInfo(token: String!): LiveDashboardLinkInfo!
    "The dashboard through a share link. pass: from unlockLiveDashboard for PASSWORD links. SIGNED_IN links need a session with a dashboard role."
    sharedLiveUsersDashboard(token: String!, pass: String, filter: LiveUsersFilter): LiveUsersDashboard!
  }

  extend type Mutation {
    "Make a share link to the Real-Time Users dashboard (with a duncit.com short link). SUPER_ADMIN or ANALYTICS_MANAGER; PUBLIC only SUPER_ADMIN."
    createLiveDashboardLink(input: LiveDashboardLinkInput!): LiveDashboardLink!
    "Turn a dashboard share link off at once, on every screen using it. SUPER_ADMIN or ANALYTICS_MANAGER."
    revokeLiveDashboardLink(id: ID!): LiveDashboardLink!
    "Exchange a PASSWORD link's password for a pass. Ten wrong tries per 15 minutes per address."
    unlockLiveDashboard(token: String!, password: String!): LiveDashboardPass!
  }
`;
