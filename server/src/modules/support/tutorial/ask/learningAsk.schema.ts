import { ASK_RATE_LIMIT, ASK_RATE_WINDOW_MS, QUESTION_MAX, QUESTION_MIN } from './learningAsk.constants';

export const learningAskTypeDefs = /* GraphQL */ `
  input LearningAiAskInput {
    "What to ask, ${QUESTION_MIN} to ${QUESTION_MAX} characters, in Hindi, Hinglish or English."
    question: String!
    "Only the videos of this portal (crm, finance, support, marketing, onboarding, admin, partners). Must be one the person may watch."
    portal: String
    "Only this video, which the person must be able to watch. Wins over portal."
    tutorial_id: ID
    "en or hi: the language of the page, used when the question does not make its own clear."
    language: String
    "The chat to add this question to, from an earlier answer. Left out, the person's chat for this portal or video."
    thread_id: ID
  }

  "Where in a video an answer came from."
  type LearningAiSource {
    "The recording whose second start_sec is; open it at that second."
    tutorial_id: ID!
    title: String!
    portal: String!
    start_sec: Int!
    "The words said there."
    snippet: String!
    "Whether the person has watched this video (either language)."
    watched: Boolean!
  }

  type LearningAiAnswer {
    answer: String!
    "The excerpts the answer relies on; empty when the videos do not cover the question."
    sources: [LearningAiSource!]!
    "True when every video it relies on is one the person has watched."
    used_watched_only: Boolean!
    thread_id: ID!
    follow_ups: [String!]!
  }

  type LearningAiMessage {
    id: ID!
    "user or assistant."
    role: String!
    content: String!
    sources: [LearningAiSource!]!
    follow_ups: [String!]!
    used_watched_only: Boolean!
    created_at: String!
  }

  type LearningAiThread {
    thread_id: ID!
    portal: String
    tutorial_id: ID
    messages: [LearningAiMessage!]!
  }

  extend type Query {
    """
    The signed-in person's Ask AI chat: the one named by thread_id, else the
    chat for the portal or video named, else the one for all their videos.
    Null when there is none yet. Their own chat only.
    """
    learningAiThread(thread_id: ID, portal: String, tutorial_id: ID): LearningAiThread
  }

  extend type Mutation {
    """
    Ask a question about the Learning videos. Answered ONLY from the saved
    subtitles of videos the signed-in person may watch, the ones they have
    watched first; it says plainly when the videos do not cover the question.
    Counts against the person's AI usage limits and the "Learning: ask AI"
    switch in AI Features, and at most ${ASK_RATE_LIMIT} questions every ${ASK_RATE_WINDOW_MS / 60_000} minutes.
    """
    askLearningAi(input: LearningAiAskInput!): LearningAiAnswer!
    "Deletes one of the person's own Ask AI chats and starts over. Cannot be undone."
    clearLearningAiThread(thread_id: ID!): Boolean!
  }
`;
