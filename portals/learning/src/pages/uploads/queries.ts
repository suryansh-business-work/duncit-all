import { gql } from '@apollo/client';

/**
 * Written out in each query rather than as a fragment: the table's rows come
 * from `learningVideosTable`, whose row type is the server's to name.
 */
const ROW_FIELDS = `
  id
  title
  description
  portal
  playlist
  language
  pair_key
  status
  audience
  duration_sec
  size_bytes
  video_url
  thumbnail_url
  sort_order
  chapters {
    start_sec
    title
  }
  completions
  view_count
  like_count
  comment_count
  created_at
  updated_at
`;

/** Every video, STAFF and PUBLIC, draft and published, for the managers' table. */
export const LEARNING_VIDEOS_TABLE = gql(`
  query LearningVideosTable($query: TableQueryInput, $portal: String, $status: TutorialStatus) {
    learningVideosTable(query: $query, portal: $portal, status: $status) {
      total
      rows {
        ${ROW_FIELDS}
      }
    }
  }
`);

/** A console's videos in play order: the playlist names and the reorder dialog both read it. */
export const LEARNING_PORTAL_VIDEOS = gql(`
  query LearningPortalVideos($query: TableQueryInput, $portal: String) {
    learningVideosTable(query: $query, portal: $portal) {
      total
      rows {
        id
        title
        playlist
        language
        sort_order
      }
    }
  }
`);

export const CREATE_LEARNING_VIDEO = gql`
  mutation LearningVideoCreate($input: TutorialInput!) {
    createTutorial(input: $input) {
      id
    }
  }
`;

export const UPDATE_LEARNING_VIDEO = gql`
  mutation LearningVideoUpdate($tutorial_id: ID!, $input: TutorialInput!) {
    updateTutorial(tutorial_id: $tutorial_id, input: $input) {
      id
    }
  }
`;

export const DELETE_LEARNING_VIDEO = gql`
  mutation LearningVideoDelete($tutorial_id: ID!) {
    deleteTutorial(tutorial_id: $tutorial_id)
  }
`;

export const SET_LEARNING_VIDEOS_STATUS = gql`
  mutation LearningVideosStatus($ids: [ID!]!, $status: TutorialStatus!) {
    setLearningVideosStatus(ids: $ids, status: $status)
  }
`;

export const REORDER_LEARNING_PLAYLIST = gql`
  mutation LearningPlaylistReorder($portal: String!, $playlist: String!, $ids: [ID!]!) {
    reorderLearningPlaylist(portal: $portal, playlist: $playlist, ids: $ids)
  }
`;

export const SAVE_LEARNING_CAPTIONS = gql`
  mutation LearningCaptionsSave($owner_id: ID!, $language: TutorialLanguage!, $cues: [VideoCaptionCueInput!]!) {
    saveVideoCaptions(owner_kind: TUTORIAL, owner_id: $owner_id, language: $language, cues: $cues) {
      language
    }
  }
`;
