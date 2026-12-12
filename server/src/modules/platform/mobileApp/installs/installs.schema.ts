import gql from 'graphql-tag';

export const mobileInstallTypeDefs = gql`
  "One build a store hands out now."
  type MobileStoreBuild {
    version: String!
    "CFBundleVersion on Apple, the version code on Google Play."
    build_number: String!
    "Google Play's track (production, internal, alpha, beta…), testflight, or app_store."
    track: String!
    "A staged Google Play rollout, 0–100. Null when not staged."
    rollout_pct: Int
    "Our build with the same build number (DUN-BLD-…); empty when none matches."
    build_no: String!
  }

  "What one store hands out now for one application, read live from Google Play or App Store Connect and kept five minutes."
  type MobileStorePresence {
    app: AppBuildApp!
    platform: AppBuildPlatform!
    "False when the store is not connected for this application."
    configured: Boolean!
    "Why the store could not be read; empty when it was."
    error: String!
    fetched_at: String!
    "Live in production: the version on sale on the App Store; on Google Play a completed release and any staged rollout beside it."
    live: [MobileStoreBuild!]!
    "With testers and not live: Google Play testing tracks, or valid TestFlight builds."
    testing: [MobileStoreBuild!]!
    "The newest version everyone can update to. Null when the store has none live or could not be read."
    live_version: String
    "The public store page, which an update notice opens."
    store_url: String!
  }

  """
  Where an installed version stands against the store's live version. NOT_REPORTED: a build from before
  versions were sent. UNCOMPARED: the live version is not known.
  """
  enum InstalledVersionState {
    LIVE
    NEWER
    OUTDATED
    NOT_REPORTED
    UNCOMPARED
  }

  "One version and how many signed-in devices and accounts run it."
  type InstalledVersionRow {
    "Empty for NOT_REPORTED."
    version: String!
    state: InstalledVersionState!
    devices: Int!
    users: Int!
    last_seen_at: String!
  }

  "One update notice sent to everybody on an older version."
  type AppUpdateNotice {
    id: ID!
    app: AppBuildApp!
    platform: AppBuildPlatform!
    "The store version people were asked to update to."
    live_version: String!
    "SENDING, SENT or FAILED."
    status: String!
    "Accounts it was for."
    users: Int!
    "Pushes the phones took, and pushes refused."
    delivered: Int!
    failed: Int!
    error: String!
    sent_by: String!
    created_at: String!
  }

  "Which versions of one application people run on one platform, against the version its store hands out now."
  type InstalledVersions {
    app: AppBuildApp!
    platform: AppBuildPlatform!
    "Only devices seen within this many days are counted."
    active_days: Int!
    store: MobileStorePresence!
    "Newest version first; NOT_REPORTED last."
    rows: [InstalledVersionRow!]!
    devices: Int!
    users: Int!
    outdated_devices: Int!
    "Accounts on an older version and on none at the live one: whom notifyOutdatedAppUsers would reach."
    outdated_users: Int!
    not_reported_devices: Int!
    "Whether this application's phones can be sent an update notice. False for Duncit CRM, which has no push."
    can_notify: Boolean!
    "The latest update notices for this application and platform, newest first."
    recent_notices: [AppUpdateNotice!]!
  }

  input AppUpdateNoticeInput {
    "The push title, 1–65 characters."
    title: String!
    "The push text, 1–240 characters."
    body: String!
    "Count devices seen within this many days, 1–365. Left out, 30."
    active_days: Int
    "A fresh key per press (8–100 letters, digits, - or _): the same key sends once."
    idempotency_key: String!
  }

  extend type Query {
    "Which builds of one application each store hands out now: live and with testers. Read-only. Tech/Super admin only."
    mobileStorePresence(
      "Which application: any AppBuildApp."
      app: AppBuildApp!
      platform: AppBuildPlatform!
      "Read the store again now instead of the answer kept for five minutes."
      refresh: Boolean
    ): MobileStorePresence!
    """
    Which versions of one application signed-in people run on one platform, counted by device and account, each
    against the store's live version. Read-only. Tech/Super admin only.
    """
    installedAppVersions(
      "Which application: any AppBuildApp."
      app: AppBuildApp!
      platform: AppBuildPlatform!
      "Count devices seen within this many days, 1–365. Left out, 30."
      active_days: Int
      "Read the store again now instead of the answer kept for five minutes."
      refresh: Boolean
    ): InstalledVersions!
  }

  extend type Mutation {
    """
    Send everybody on an older version of one application and platform an update notice: an inbox row and a push to
    that application's phones, opening its store page. Once per live version a day; refused for Duncit CRM, which has no
    push. Tech/Super admin only.
    """
    notifyOutdatedAppUsers(
      "Any app but CRM: every public app has push."
      app: AppBuildApp!
      platform: AppBuildPlatform!
      input: AppUpdateNoticeInput!
    ): AppUpdateNotice!
  }
`;
