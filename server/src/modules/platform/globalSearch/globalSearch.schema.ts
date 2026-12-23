import gql from 'graphql-tag';

export const globalSearchTypeDefs = gql`
  "One record the header search found, and where it opens."
  type GlobalSearchHit {
    id: ID!
    "The provider that found it, written as portal.entity, and the key of its group."
    provider: String!
    "PORTAL_REGISTRY key of the console it opens in."
    portal: String!
    title: String!
    "One line that tells two similar records apart."
    subtitle: String
    "Page inside that console, starting with a slash."
    path: String!
    "The full address: the console's own address plus the path."
    url: String!
  }

  "The hits of one kind of record in one console, best match first."
  type GlobalSearchGroup {
    provider: String!
    portal: String!
    portal_name: String!
    "Heading translation key suffix: shell.globalSearch.entity followed by the entity key."
    entity_key: String!
    "English heading, shown when the key has no translation."
    entity_label: String!
    "How many records of this kind matched in all, not just the ones listed."
    total: Int!
    hits: [GlobalSearchHit!]!
  }

  type GlobalSearchResult {
    "The text that was searched, cleaned."
    text: String!
    groups: [GlobalSearchGroup!]!
    "How many kinds of record the person's roles open, so were searched."
    searched: Int!
    "Kinds of record their roles refuse (counted so the page can say so, never listed)."
    skipped: Int!
    "Kinds that failed or timed out; the box says some sources did not answer."
    failed: Int!
  }

  "What the AI understood of a question, and what it found."
  type GlobalSearchAiResult {
    question: String!
    "The words it searched for, so the person can see what the AI did with their question."
    interpreted: [String!]!
    "A short answer in the language of the question, null when there was nothing to say or the AI could not write one."
    summary: String
    groups: [GlobalSearchGroup!]!
    searched: Int!
    skipped: Int!
    failed: Int!
  }

  extend type Query {
    """
    Deep search across every console the signed-in person can open: each kind
    of record is read through its own list as them, so a person only ever finds
    what their roles already show them in that console.
    """
    globalSearch(query: String!, portals: [String!], per_group: Int): GlobalSearchResult!

    """
    The same search, asked in plain words (Hindi, Hinglish or English). The AI
    only turns the question into searches; what it finds is read the same way,
    as the person, so it can never see more than the plain search.
    """
    globalSearchAi(question: String!, per_group: Int): GlobalSearchAiResult!
  }
`;
