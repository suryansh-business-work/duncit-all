export const websiteBannerTypeDefs = /* GraphQL */ `
  "Website portal Banners: a strip above the header of every page, or a banner on chosen pages."
  enum WebsiteBannerKind {
    "An offer or announcement strip above the header. Several stack, highest priority on top."
    STRIP
    "A plain or picture banner on chosen pages, at the top, middle or bottom."
    PAGE
  }

  enum WebsiteBannerPosition {
    "Below the header."
    TOP
    "Between the page's sections."
    MIDDLE
    "Above the footer."
    BOTTOM
  }

  "A colour theme. Each one keeps its text readable (WCAG AA)."
  enum WebsiteBannerTheme {
    BRAND
    SUNSET
    ROYAL
    OCEAN
    FOREST
    GOLD
    MIDNIGHT
    "The website's own colours."
    SITE
  }

  enum WebsiteStripIcon {
    NONE
    GIFT
    OFFER
    MEGAPHONE
    STAR
    BOLT
    CELEBRATION
    PERCENT
    ROCKET
    INFO
  }

  "How a strip moves. Visitors who ask for less motion always see it still."
  enum WebsiteStripAnimation {
    NONE
    "The text scrolls across the strip."
    MARQUEE
    PULSE
    "A light sweeps across it."
    SHINE
    BOUNCE
  }

  enum WebsiteMarqueeSpeed {
    SLOW
    NORMAL
    FAST
  }

  enum WebsiteMarqueeDirection {
    LEFT
    RIGHT
  }

  enum WebsitePageBannerStyle {
    "Heading, words and a button on a coloured card."
    PLAIN
    "A picture; the whole picture is the link."
    IMAGE
  }

  "What the websites counted for a banner over the days asked for. Only visitors who allowed analytics are counted."
  type WebsiteBannerFigures {
    impressions: Int!
    "Presses anywhere on it."
    clicks: Int!
    "Presses on its own link."
    link_clicks: Int!
    "Presses on its terms link (strips)."
    terms_clicks: Int!
    dismissals: Int!
    "Clicks per hundred impressions."
    ctr: Float!
  }

  type WebsiteBanner {
    id: ID!
    kind: WebsiteBannerKind!
    "TS-XXXXXX or PB-XXXXXX. Its figures, and the utm_campaign of its link, carry it."
    track_id: String!
    name: String!
    sites: [WebsiteNavSite!]!
    "Higher shows first."
    priority: Int!
    "Showing on its websites."
    enabled: Boolean!
    "Visitors may close it; it stays away from them for a day."
    dismissible: Boolean!
    theme: WebsiteBannerTheme!
    link_url: String!
    link_label: String!
    text: String!
    icon: WebsiteStripIcon!
    terms_url: String!
    terms_label: String!
    animation: WebsiteStripAnimation!
    marquee_speed: WebsiteMarqueeSpeed!
    marquee_direction: WebsiteMarqueeDirection!
    "Page patterns; empty is every page."
    pages: [String!]!
    position: WebsiteBannerPosition!
    style: WebsitePageBannerStyle!
    heading: String!
    body: String!
    image_desktop: String!
    image_mobile: String!
    image_alt: String!
    created_at: String!
    updated_at: String!
    "Set on websiteBanners only."
    figures: WebsiteBannerFigures
  }

  "The whole banner. STRIP needs text; a PAGE banner in PLAIN style needs a heading, in IMAGE style a picture and its description."
  input WebsiteBannerInput {
    kind: WebsiteBannerKind!
    "1 to 80 characters, for the console only."
    name: String!
    "At least one."
    sites: [WebsiteNavSite!]!
    "0 to 9999. Higher shows first."
    priority: Int
    "Off by default: a new banner shows only once switched on."
    enabled: Boolean
    dismissible: Boolean
    theme: WebsiteBannerTheme
    "A path (/contact), an anchor, or an https link to a Duncit site, a store or a social profile."
    link_url: String
    "At most 40 characters. A plain page banner with a link needs it."
    link_label: String
    "STRIP: at most 160 characters."
    text: String
    icon: WebsiteStripIcon
    "STRIP: the terms and conditions page. Needs terms_label."
    terms_url: String
    "STRIP: at most 40 characters, for example T&C apply."
    terms_label: String
    animation: WebsiteStripAnimation
    marquee_speed: WebsiteMarqueeSpeed
    marquee_direction: WebsiteMarqueeDirection
    "PAGE: at most 30 paths like / or /blog/*; empty is every page."
    pages: [String!]
    position: WebsiteBannerPosition
    style: WebsitePageBannerStyle
    "PAGE (PLAIN): at most 120 characters."
    heading: String
    "PAGE (PLAIN): at most 400 characters."
    body: String
    "PAGE (IMAGE): an https picture link."
    image_desktop: String
    "PAGE (IMAGE): an https picture link for phones; the desktop picture is used without it."
    image_mobile: String
    "PAGE (IMAGE): at most 160 characters."
    image_alt: String
  }

  type WebsiteBannerPage {
    "An exact path, or a pattern ending in /*."
    path: String!
    label: String!
  }

  type WebsiteBannerSite {
    site: WebsiteNavSite!
    name: String!
    pages: [WebsiteBannerPage!]!
  }

  extend type Query {
    "Website portal > Banners: one kind's banners, highest priority first, with what was counted over the last days (7 to 400, 30 by default)."
    websiteBanners(kind: WebsiteBannerKind!, days: Int): [WebsiteBanner!]!
    "Website portal > Banners: the four websites and their known pages, for choosing where a banner goes."
    websiteBannerSites: [WebsiteBannerSite!]!
  }

  extend type Mutation {
    "Website portal > Banners: add a top strip or a page banner. It is off until switched on."
    createWebsiteBanner(input: WebsiteBannerInput!): WebsiteBanner!
    "Website portal > Banners: save the whole banner. Its kind and tracking id never change."
    updateWebsiteBanner(id: ID!, input: WebsiteBannerInput!): WebsiteBanner!
    "Website portal > Banners: show it on its websites, or take it off, within seconds."
    setWebsiteBannerEnabled(id: ID!, enabled: Boolean!): WebsiteBanner!
    "Website portal > Banners: 0 to 9999; higher shows first."
    setWebsiteBannerPriority(id: ID!, priority: Int!): WebsiteBanner!
    "Website portal > Banners: delete it for good. What was counted for it stays."
    deleteWebsiteBanner(id: ID!): Boolean!
  }
`;
