import gql from 'graphql-tag';

export const storeListingTypeDefs = gql`
  """
  Everything a store asks for when an app is listed, kept once per app and
  platform and applied on every push from Tech → Mobile Applications. Apple reads name, subtitle, description,
  keywords, what's new, URLs, copyright, category, review contact and the
  iPhone/iPad screenshots; Google Play reads name (title), short description,
  description, what's new (release notes), contact details and the phone/tablet
  screenshots, feature graphic and icon.
  """
  type StoreListing {
    locale: String!
    name: String!
    subtitle: String!
    short_description: String!
    description: String!
    keywords: String!
    whats_new: String!
    promotional_text: String!
    copyright: String!
    primary_category: String!
    privacy_policy_url: String!
    support_url: String!
    marketing_url: String!
    contact_email: String!
    contact_phone: String!
    review_first_name: String!
    review_last_name: String!
    demo_account_name: String!
    "Always blank: the password is write-only."
    demo_account_password: String! @deprecated(reason: "Never returned any more. Read has_demo_password.")
    "Whether a password is saved for the account Apple's reviewers sign in with. The password itself is never returned."
    has_demo_password: Boolean!
    demo_account_required: Boolean!
    review_notes: String!
    iphone_screenshots: [String!]!
    ipad_screenshots: [String!]!
    android_phone_screenshots: [String!]!
    android_tablet_7_screenshots: [String!]!
    android_tablet_10_screenshots: [String!]!
    "Raw app screens the websites' app phone plays — never sent to a store."
    website_screenshots: [String!]!
    android_feature_graphic: String!
    android_icon: String!
    updated_by: String!
    updated_at: String
  }

  enum StoreAssetStatus {
    "Found in the repository and not yet in the Store Listing."
    READY
    "Uploaded to the Store Listing just now."
    UPLOADED
    "Already in the Store Listing."
    SYNCED
    "Nothing in the repository for it. Real images are needed; none are generated."
    MISSING
  }

  type StoreAssetItem {
    field: String!
    label: String!
    status: StoreAssetStatus!
    count: Int!
    detail: String!
  }

  "What syncStoreAssets uploaded, what is missing, and what the store said."
  type StoreAssetSync {
    app: AppBuildApp!
    platform: AppBuildPlatform!
    items: [StoreAssetItem!]!
    "The Store Listing went to the store."
    sent: Boolean!
    app_details_sent: Boolean!
    version_details_sent: Boolean!
    "The store's reason when it did not take the listing. Empty otherwise."
    send_error: String!
  }

  "What publishStoreListing sent."
  type StoreListingPublishResult {
    platform: AppBuildPlatform!
    "Google Play: the whole listing. App Store: name, subtitle, privacy policy and category; false when the app has no draft on App Store Connect, so they go with its next version."
    app_details_sent: Boolean!
    "Google Play: the whole listing. App Store: description, keywords, URLs, screenshots and review contact; false when no App Store version is open, so they go with the next release."
    version_details_sent: Boolean!
  }

  "Every field is optional: what is sent replaces what was stored, what is left out stays."
  input StoreListingInput {
    "The listing's language, such as en-US. Left empty, en-US."
    locale: String
    "The app's name on the store, up to 30 characters."
    name: String
    "Apple only: the line under the name, up to 30 characters."
    subtitle: String
    "Google Play only: up to 80 characters."
    short_description: String
    "Up to 4000 characters. Never the other application's description."
    description: String
    "Apple only: comma-separated, up to 100 characters in all."
    keywords: String
    "What's new in this version (Google Play's release notes), up to 500 characters."
    whats_new: String
    "App Store only. Up to 170 characters."
    promotional_text: String
    "Apple only: up to 100 characters, with no web address in it."
    copyright: String
    "Apple only: a category id that appStoreCategories lists, such as SOCIAL_NETWORKING."
    primary_category: String
    "An https link."
    privacy_policy_url: String
    "An https link."
    support_url: String
    "An https link. Optional on both stores."
    marketing_url: String
    "Shown on Google Play, and given to Apple's reviewers."
    contact_email: String
    "With its country code. Given to Apple's reviewers."
    contact_phone: String
    "Who Apple's reviewers ask for."
    review_first_name: String
    "Who Apple's reviewers ask for."
    review_last_name: String
    "The account Apple's reviewers sign in with."
    demo_account_name: String
    "Typed by a person in the Tech portal's Store Listing. Never asked for, or sent, in a chat. Blank keeps the saved one."
    demo_account_password: String
    "Whether the reviewers need an account to use the app."
    demo_account_required: Boolean
    "What the reviewers should know, up to 4000 characters."
    review_notes: String
    "Up to 10 https image links, in order. Replaces the whole list."
    iphone_screenshots: [String!]
    "Up to 10 https image links, in order. Replaces the whole list. Duncit CRM does not run on iPad."
    ipad_screenshots: [String!]
    "Up to 8 https image links, in order; Google Play needs at least 2. Replaces the whole list."
    android_phone_screenshots: [String!]
    "Up to 8 https image links, in order. Replaces the whole list."
    android_tablet_7_screenshots: [String!]
    "Up to 8 https image links, in order. Replaces the whole list."
    android_tablet_10_screenshots: [String!]
    "Up to 8 https image links of raw app screens, shown on the public websites. Never on Duncit CRM."
    website_screenshots: [String!]
    "One https image link (1024 x 500)."
    android_feature_graphic: String
    "One https image link (512 x 512)."
    android_icon: String
  }

  extend type Query {
    """
    What the repository holds for one app and store (icon, feature graphic, screenshots), and whether the Store Listing
    already has it. Reads only; syncStoreAssets sends it. Tech/Super admin only.
    """
    storeAssetPlan(
      "Whose images: any AppBuildApp."
      app: AppBuildApp!
      "ANDROID for Google Play, IOS for the App Store."
      platform: AppBuildPlatform!
    ): [StoreAssetItem!]!
    """
    One app's store listing on one platform. Left without a platform, the member
    app's original listing that served both stores. Duncit CRM always names the
    platform. Tech/Super admin only.
    """
    storeListing(
      "Whose listing: any AppBuildApp. Left out, DUNCIT."
      app: AppBuildApp
      "ANDROID for Google Play, IOS for the App Store. Required for CRM."
      platform: AppBuildPlatform
    ): StoreListing!
    """
    Apple's top-level iOS category ids (SOCIAL_NETWORKING, LIFESTYLE, …), read
    live from App Store Connect. Empty until the App Store Connect key is
    configured. Tech/Super admin only.
    """
    appStoreCategories(
      "Whose App Store Connect key reads them: any AppBuildApp. Left out, DUNCIT."
      app: AppBuildApp
    ): [String!]!
    """
    The raw app screens kept for the websites' app phone (Store Listing >
    Websites). Public — they are shown on the public sites. Never the store
    graphics, which already draw a phone of their own. Empty until filled.
    """
    appScreenshots: [String!]!
  }

  extend type Mutation {
    """
    Save one app's store listing on one platform. Lengths are checked here so a
    push never fails on a limit the form could have shown, and an image or a
    description that belongs to the other app's listing is refused. Left without
    a platform, both of the member app's listings. Tech/Super admin only.
    """
    updateStoreListing(
      "Only the fields to change."
      input: StoreListingInput!
      "Whose listing: any AppBuildApp. Left out, DUNCIT."
      app: AppBuildApp
      "ANDROID for Google Play, IOS for the App Store. Required for CRM; left out, both of the member app's listings."
      platform: AppBuildPlatform
    ): StoreListing!
    """
    Upload the icon, feature graphic and screenshots kept in the repository (app/.../store) to the Store Listing, then
    send the listing to the store. Sends only real images: a missing set is reported, never generated. Tech/Super admin only.
    """
    syncStoreAssets(
      "Whose images: any AppBuildApp."
      app: AppBuildApp!
      "ANDROID for Google Play, IOS for the App Store."
      platform: AppBuildPlatform!
      "False uploads to the Store Listing only and sends nothing to the store."
      send: Boolean! = true
    ): StoreAssetSync!
    """
    Send one app's saved store listing to its store now, without a release.
    Google Play takes the whole listing; the App Store takes what can still be
    edited there (see StoreListingPublishResult). Refused while a production
    release of the app is running, and when the listing misses what the store
    needs. Tech/Super admin only.
    """
    publishStoreListing(
      "Whose listing: any AppBuildApp."
      app: AppBuildApp!
      "ANDROID for Google Play, IOS for the App Store."
      platform: AppBuildPlatform!
    ): StoreListingPublishResult!
  }
`;
