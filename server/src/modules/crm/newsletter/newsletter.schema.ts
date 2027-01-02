export const newsletterTypeDefs = /* GraphQL */ `
  enum NewsletterSource {
    WEBSITE_FOOTER
    WEBSITE_PAGE
    MWEB
    ECOMM_STORE
    ADMIN
    OTHER
  }

  type NewsletterSubscriber {
    id: ID!
    email: String!
    source: NewsletterSource!
    unsubscribed_at: String
    "The words beside the box they ticked. Empty when the form had no box, or before this was recorded."
    consent_wording: String!
    consent_at: String
    created_at: String!
    updated_at: String!
  }

  "Server-side table page for the shared table engine (newsletterSubscribersTable)."
  type NewsletterSubscriberTablePage {
    rows: [NewsletterSubscriber!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input SubscribeNewsletterInput {
    email: String!
    source: NewsletterSource
    "The words beside the box they ticked, exactly as shown. Kept as the proof of their yes."
    consent_wording: String
    "Human check, required only when nobody is signed in. See the captchaChallenge query."
    captcha_token: String
    captcha_answer: String
  }

  type NewsletterSubscribeResult {
    ok: Boolean!
    message: String!
  }

  extend type Query {
    newsletterSubscribers: [NewsletterSubscriber!]!
    newsletterSubscribersTable(query: TableQueryInput): NewsletterSubscriberTablePage!
    "Pet store admins only: the people who signed up on the pet store."
    storeNewsletterSubscribersTable(query: TableQueryInput): NewsletterSubscriberTablePage!
  }

  extend type Mutation {
    subscribeNewsletter(input: SubscribeNewsletterInput!): NewsletterSubscribeResult!
    unsubscribeNewsletter(email: String!): Boolean!
  }
`;
