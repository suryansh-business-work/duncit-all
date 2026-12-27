export const websiteSearchTypeDefs = /* GraphQL */ `
  "A category of public results on duncit.com/search. CLUBS are the communities."
  enum WebsiteSearchKind {
    PODS
    CLUBS
    VENUES
    HOSTS
    PRODUCTS
    SOLUTIONS
    FAQS
    BLOGS
    NEWS
    CAREERS
    POLICIES
  }

  "One public thing the website search found."
  type WebsiteSearchHit {
    id: ID!
    title: String!
    "The words around the match, plain text."
    snippet: String!
    "The full address of the public page it opens."
    url: String!
    "An https picture, or empty."
    image_url: String!
    "Area, city, club, brand or section, or empty."
    place: String!
    "ISO start time of a pod; empty for every other category."
    starts_at: String!
  }

  type WebsiteSearchGroup {
    kind: WebsiteSearchKind!
    "How many matched in all, not only the ones listed."
    total: Int!
    hits: [WebsiteSearchHit!]!
  }

  type WebsiteSearchResult {
    "The text that was searched, cleaned."
    query: String!
    total: Int!
    "Only the categories that matched, in page order."
    groups: [WebsiteSearchGroup!]!
    "Categories that could not be read this time."
    failed: [WebsiteSearchKind!]!
  }

  extend type Query {
    """
    Public search behind duncit.com/search: upcoming pods, clubs, venues, hosts,
    pet store products, solutions, FAQs, blogs, news, open roles and policies.
    Signed-out; returns only what those public pages already show. Pass kind to
    read one category further (limit up to 48).
    """
    websiteSearch(query: String!, kind: WebsiteSearchKind, limit: Int): WebsiteSearchResult!
  }
`;
