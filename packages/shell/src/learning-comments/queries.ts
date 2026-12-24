import { gql } from '@apollo/client';

/** What every comment on screen carries; the SDL is section 2 of the Learning contract. */
export const LEARNING_COMMENT_FIELDS = gql`
  fragment LearningCommentFields on TutorialComment {
    id
    tutorial_id
    parent_id
    depth
    text
    reply_count
    like_count
    share_count
    liked_by_me
    mine
    edited
    removed
    author_name
    author_avatar
    created_at
    updated_at
  }
`;

/** One page of a branch: the top level (`parent_id` left out), or the replies under one comment. */
export const LEARNING_COMMENT_LIST = gql`
  query LearningCommentList($tutorial_id: ID!, $parent_id: ID, $sort: TutorialCommentSort, $page: Int, $page_size: Int) {
    tutorialComments(tutorial_id: $tutorial_id, parent_id: $parent_id, sort: $sort, page: $page, page_size: $page_size) {
      rows {
        ...LearningCommentFields
      }
      total
      page
      page_size
      has_more
    }
  }
  ${LEARNING_COMMENT_FIELDS}
`;

export const ADD_LEARNING_COMMENT = gql`
  mutation LearningCommentAdd($tutorial_id: ID!, $text: String!, $parent_id: ID) {
    addTutorialComment(tutorial_id: $tutorial_id, text: $text, parent_id: $parent_id) {
      ...LearningCommentFields
    }
  }
  ${LEARNING_COMMENT_FIELDS}
`;

export const EDIT_LEARNING_COMMENT = gql`
  mutation LearningCommentEdit($comment_id: ID!, $text: String!) {
    editTutorialComment(comment_id: $comment_id, text: $text) {
      ...LearningCommentFields
    }
  }
  ${LEARNING_COMMENT_FIELDS}
`;

export const TOGGLE_LEARNING_COMMENT_LIKE = gql`
  mutation LearningCommentLike($comment_id: ID!) {
    toggleTutorialCommentLike(comment_id: $comment_id) {
      comment_id
      liked
      like_count
    }
  }
`;

export const RECORD_LEARNING_COMMENT_SHARE = gql`
  mutation LearningCommentShare($comment_id: ID!) {
    recordTutorialCommentShare(comment_id: $comment_id) {
      tutorial_id
      count
    }
  }
`;

export const DELETE_MY_LEARNING_COMMENT = gql`
  mutation LearningCommentDeleteMine($comment_id: ID!) {
    deleteMyTutorialComment(comment_id: $comment_id)
  }
`;

export const REMOVE_LEARNING_COMMENT = gql`
  mutation LearningCommentRemove($comment_id: ID!, $reason: String) {
    removeTutorialComment(comment_id: $comment_id, reason: $reason)
  }
`;

/** What the engagement bar needs of a video; a console adds it to the query that loads the video. */
export const LEARNING_ENGAGEMENT_FIELDS = gql`
  fragment LearningEngagementFields on Tutorial {
    id
    like_count
    liked_by_me
    save_count
    saved_by_me
    share_count
    download_count
    comment_count
  }
`;

export const TOGGLE_ENGAGEMENT_LIKE = gql`
  mutation LearningEngagementLike($tutorial_id: ID!) {
    toggleTutorialLike(tutorial_id: $tutorial_id) {
      tutorial_id
      liked
      like_count
    }
  }
`;

export const TOGGLE_ENGAGEMENT_SAVE = gql`
  mutation LearningEngagementSave($tutorial_id: ID!) {
    toggleTutorialSave(tutorial_id: $tutorial_id) {
      tutorial_id
      saved
      save_count
    }
  }
`;

export const RECORD_ENGAGEMENT_SHARE = gql`
  mutation LearningEngagementShare($tutorial_id: ID!) {
    recordTutorialShare(tutorial_id: $tutorial_id) {
      tutorial_id
      count
    }
  }
`;

export const DOWNLOAD_ENGAGEMENT = gql`
  mutation LearningEngagementDownload($tutorial_id: ID!) {
    downloadTutorial(tutorial_id: $tutorial_id) {
      tutorial_id
      url
      file_name
    }
  }
`;
