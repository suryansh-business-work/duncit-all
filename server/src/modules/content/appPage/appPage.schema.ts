export const appPageTypeDefs = /* GraphQL */ `
  "What duncit.com/apps/<app_id> says about one app, written in the Website portal (Apps)."
  type AppPage {
    "duncit (the member app), venue, host, club, brand or gig."
    app_id: String!
    tagline: String!
    about: String!
    highlights: [String!]!
    screenshots: [String!]!
    promo_video_url: String!
    promo_thumbnail_url: String!
    promo_duration_sec: Int!
    "The language the promo video is spoken in; its subtitles are made from it."
    promo_language: TutorialLanguage!
    "Shown on duncit.com only when true."
    is_published: Boolean!
    "Null for an app whose page was never saved."
    updated_at: String
  }

  "Fields left out keep what is stored."
  input AppPageInput {
    "At most 120 characters."
    tagline: String
    "At most 4000 characters."
    about: String
    "At most 6, each 1 to 120 characters."
    highlights: [String!]
    "At most 8 https links."
    screenshots: [String!]
    "An https link, or empty for none. A new video has its English and Hindi subtitles made."
    promo_video_url: String
    "An https link, or empty for none."
    promo_thumbnail_url: String
    "0 to 900."
    promo_duration_sec: Int
    promo_language: TutorialLanguage
    is_published: Boolean
  }

  "One app's published Learning videos for duncit.com/apps/<app_id>."
  type PublicAppVideos {
    rows: [Tutorial!]!
    total: Int!
    "Unique viewers summed over every listed video."
    total_views: Int!
  }

  extend type Query {
    "Website portal > Apps: every app's page, saved or not (an unsaved one is empty and unpublished)."
    appPages: [AppPage!]!
    "Public: an app's page for duncit.com/apps/<app_id>; null for an unknown app or one not published."
    publicAppPage(app_id: String!): AppPage
    """
    Public: an app's published Learning videos in curated order. A signed-in
    member's liked/watched/saved/helpful flags are their own; a visitor's are
    off. Empty while Learnings is switched off.
    """
    publicAppVideos(app_id: String!, page: Int, page_size: Int): PublicAppVideos!
  }

  extend type Mutation {
    "Create or change an app's page on duncit.com/apps. A new promo video has its subtitles made automatically."
    saveAppPage(app_id: String!, input: AppPageInput!): AppPage!
  }
`;
