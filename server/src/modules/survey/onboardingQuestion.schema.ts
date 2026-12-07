export const onboardingQuestionTypeDefs = /* GraphQL */ `
  "Who an onboarding question is for: one of the five partner kinds, or GENERAL for every applicant."
  enum OnboardingQuestionKind {
    GENERAL
    VENUE
    HOST
    CLUB_ADMIN
    ECOMM
    FREELANCER
  }

  """
  A question the onboarding team hears (or asks) while talking to a would-be
  partner, with the answer the team gives. Internal to the Onboarding portal,
  and what the Onboarding AI answers from.
  """
  type OnboardingQuestion {
    id: ID!
    kind: OnboardingQuestionKind!
    question: String!
    answer: String!
    tags: [String!]!
    is_active: Boolean!
    sort_order: Int!
    created_at: String!
    updated_at: String!
  }

  input OnboardingQuestionInput {
    kind: OnboardingQuestionKind!
    question: String!
    answer: String!
    tags: [String!]
    is_active: Boolean
    sort_order: Int
  }

  "Server-side table page for the shared table engine (onboardingQuestionsTable)."
  type OnboardingQuestionTablePage {
    rows: [OnboardingQuestion!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "Server-side table page (search/filter/sort/paginate) over the onboarding questions. Onboarding team only."
    onboardingQuestionsTable(query: TableQueryInput): OnboardingQuestionTablePage!
    onboardingQuestion(id: ID!): OnboardingQuestion
  }

  extend type Mutation {
    createOnboardingQuestion(input: OnboardingQuestionInput!): OnboardingQuestion!
    updateOnboardingQuestion(id: ID!, input: OnboardingQuestionInput!): OnboardingQuestion!
    deleteOnboardingQuestion(id: ID!): Boolean!
  }
`;
