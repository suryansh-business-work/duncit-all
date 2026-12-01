export const googleAnalyticsTypeDefs = /* GraphQL */ `
  "A Duncit website that can load a Google Analytics tag — the key it passes to googleAnalyticsTag."
  enum TrackedWebsite {
    MAIN
    PARTNERS
    ADS
    EARNWITH
    STATUS
    ECOMM
  }

  "One website's Google Analytics tag, as set in Analytics → Google Analytics → Website tags."
  type GoogleAnalyticsSite {
    site: TrackedWebsite!
    "The GA4 measurement id (G-…), or null when this website has none."
    measurement_id: String
    "Off keeps the id on file but stops the website loading the tag."
    enabled: Boolean!
    "ISO time of the last change, or null when this website has no tag."
    updated_at: String
  }

  "Whether Duncit can read Google Analytics' reports, and as whom. Never the key itself."
  type GoogleAnalyticsConnection {
    "A usable service account key is saved in Tech > Environment Variables > Google Analytics."
    configured: Boolean!
    "The service account each GA4 property must have as a Viewer; null without a usable key."
    client_email: String
    "Why a saved key cannot be used; null when it can, or when none is saved."
    problem: String
    "The Environment Variables page that holds the key."
    setup_url: String
  }

  input GoogleAnalyticsSiteInput {
    "The website the tag loads on."
    site: TrackedWebsite!
    "A GA4 measurement id, like G-XXXXXXXXXX."
    measurement_id: String!
    "Off keeps the id on file but stops the website loading the tag."
    enabled: Boolean!
  }

  extend type Query {
    "Every Duncit website, with its tag where one is set."
    googleAnalyticsSites: [GoogleAnalyticsSite!]!
    "Whether the insights of these websites can be read (entityAnalytics, entity GOOGLE_ANALYTICS), and what is left to set up."
    googleAnalyticsConnection: GoogleAnalyticsConnection!
    "The measurement id a website loads, or null when it has none or it is switched off. Public: every page of every website asks for it."
    googleAnalyticsTag("The website asking." site: TrackedWebsite!): String
  }

  extend type Mutation {
    "Sets or replaces one website's tag."
    saveGoogleAnalyticsSite("The website and the tag it should load." input: GoogleAnalyticsSiteInput!): GoogleAnalyticsSite!
    "Removes one website's tag. The website stops loading Google Analytics."
    deleteGoogleAnalyticsSite("The website to stop tracking." site: TrackedWebsite!): Boolean!
  }
`;
