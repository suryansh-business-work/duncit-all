import { gql } from '@apollo/client';

/** The header search's own videos: only what a result row shows, so it answers well before the other records. */
export const LEARNING_VIDEO_SEARCH = gql`
  query LearningVideoSearch($search: String, $language: TutorialLanguage) {
    staffLearnings(search: $search, page_size: 8, unique: true, language: $language) {
      rows {
        id
        title
        thumbnail_url
        duration_sec
        playlist
        portal
      }
    }
  }
`;
