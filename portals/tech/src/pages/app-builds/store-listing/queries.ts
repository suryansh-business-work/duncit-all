import { gql } from '@apollo/client';

export type { StoreListing } from './store-listing.types';

/** Every field the form edits, once — the query and the mutation both read it back. */
const STORE_LISTING_FIELDS = gql`
  fragment StoreListingFields on StoreListing {
    locale
    name
    subtitle
    short_description
    description
    keywords
    whats_new
    promotional_text
    copyright
    primary_category
    privacy_policy_url
    support_url
    marketing_url
    contact_email
    contact_phone
    review_first_name
    review_last_name
    demo_account_name
    has_demo_password
    demo_account_required
    review_notes
    iphone_screenshots
    ipad_screenshots
    android_phone_screenshots
    android_tablet_7_screenshots
    android_tablet_10_screenshots
    website_screenshots
    android_feature_graphic
    android_icon
    updated_by
    updated_at
  }
`;

export const STORE_LISTING = gql`
  query StoreListing($app: AppBuildApp, $platform: AppBuildPlatform) {
    storeListing(app: $app, platform: $platform) {
      ...StoreListingFields
    }
  }
  ${STORE_LISTING_FIELDS}
`;

export const UPDATE_STORE_LISTING = gql`
  mutation UpdateStoreListing($input: StoreListingInput!, $app: AppBuildApp, $platform: AppBuildPlatform) {
    updateStoreListing(input: $input, app: $app, platform: $platform) {
      ...StoreListingFields
    }
  }
  ${STORE_LISTING_FIELDS}
`;

/** Apple's top-level iOS categories, read live. Empty until App Store Connect is connected. */
export const APP_STORE_CATEGORIES = gql`
  query AppStoreCategories($app: AppBuildApp) {
    appStoreCategories(app: $app)
  }
`;

/** Send the saved listing to its store now, without a release. */
export const PUBLISH_STORE_LISTING = gql`
  mutation PublishStoreListing($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    publishStoreListing(app: $app, platform: $platform) {
      platform
      app_details_sent
      version_details_sent
    }
  }
`;

/** What the repository holds for this app and store, against what the Store Listing already has. */
export const STORE_ASSET_PLAN = gql`
  query StoreAssetPlan($app: AppBuildApp!, $platform: AppBuildPlatform!) {
    storeAssetPlan(app: $app, platform: $platform) {
      field
      label
      status
      count
      detail
    }
  }
`;

/** Upload the repository's store images to the Store Listing, then send the listing to the store. */
export const SYNC_STORE_ASSETS = gql`
  mutation SyncStoreAssets($app: AppBuildApp!, $platform: AppBuildPlatform!, $send: Boolean!) {
    syncStoreAssets(app: $app, platform: $platform, send: $send) {
      sent
      send_error
      items {
        field
        label
        status
        count
        detail
      }
    }
  }
`;
