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
    "Sent to Apple's review team only; returned here because the form has to edit it."
    demo_account_password: String!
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

  "Every field is optional: what is sent replaces what was stored, what is left out stays."
  input StoreListingInput {
    locale: String
    name: String
    subtitle: String
    short_description: String
    description: String
    keywords: String
    whats_new: String
    copyright: String
    primary_category: String
    privacy_policy_url: String
    support_url: String
    marketing_url: String
    contact_email: String
    contact_phone: String
    review_first_name: String
    review_last_name: String
    demo_account_name: String
    demo_account_password: String
    demo_account_required: Boolean
    review_notes: String
    iphone_screenshots: [String!]
    ipad_screenshots: [String!]
    android_phone_screenshots: [String!]
    android_tablet_7_screenshots: [String!]
    android_tablet_10_screenshots: [String!]
    website_screenshots: [String!]
    android_feature_graphic: String
    android_icon: String
  }

  extend type Query {
    """
    One app's store listing on one platform. Left without a platform, the member
    app's original listing that served both stores. Duncit CRM always names the
    platform. Tech/Super admin only.
    """
    storeListing(app: AppBuildApp, platform: AppBuildPlatform): StoreListing!
    """
    Apple's top-level iOS category ids (SOCIAL_NETWORKING, LIFESTYLE, …), read
    live from App Store Connect. Empty until the App Store Connect key is
    configured. Tech/Super admin only.
    """
    appStoreCategories(app: AppBuildApp): [String!]!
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
    updateStoreListing(input: StoreListingInput!, app: AppBuildApp, platform: AppBuildPlatform): StoreListing!
  }
`;
