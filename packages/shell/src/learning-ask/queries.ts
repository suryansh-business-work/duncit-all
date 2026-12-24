import { gql } from '@apollo/client';

/** Where in a video an answer came from; the SDL is the server's `learningAsk.schema.ts`. */
export const LEARNING_AI_SOURCE_FIELDS = gql`
  fragment LearningAiSourceFields on LearningAiSource {
    tutorial_id
    title
    portal
    start_sec
    snippet
    watched
  }
`;

/** The person's own chat for a portal or a video (or the one named); null when they have not asked yet. */
export const LEARNING_AI_THREAD = gql`
  query LearningAiThread($thread_id: ID, $portal: String, $tutorial_id: ID) {
    learningAiThread(thread_id: $thread_id, portal: $portal, tutorial_id: $tutorial_id) {
      thread_id
      portal
      tutorial_id
      messages {
        id
        role
        content
        follow_ups
        used_watched_only
        created_at
        sources {
          ...LearningAiSourceFields
        }
      }
    }
  }
  ${LEARNING_AI_SOURCE_FIELDS}
`;

export const ASK_LEARNING_AI = gql`
  mutation LearningAiAsk($input: LearningAiAskInput!) {
    askLearningAi(input: $input) {
      answer
      used_watched_only
      thread_id
      follow_ups
      sources {
        ...LearningAiSourceFields
      }
    }
  }
  ${LEARNING_AI_SOURCE_FIELDS}
`;

export const CLEAR_LEARNING_AI_THREAD = gql`
  mutation LearningAiClear($thread_id: ID!) {
    clearLearningAiThread(thread_id: $thread_id)
  }
`;
