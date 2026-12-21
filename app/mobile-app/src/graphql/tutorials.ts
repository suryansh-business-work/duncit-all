import { gql } from '@/generated/graphql';

/**
 * Tutorials — RN twins of mWeb's pages/tutorials-page/queries. Only the fields
 * the feed, its overlay and the comment sheet draw are selected.
 */
export const MobileTutorialsDocument = gql(`
  query MobileTutorials(
    $search: String
    $topic: String
    $language: TutorialLanguage
    $saved: Boolean
    $unwatched: Boolean
    $focus: ID
    $page: Int
    $page_size: Int
  ) {
    tutorials(
      search: $search
      topic: $topic
      language: $language
      saved: $saved
      unwatched: $unwatched
      focus: $focus
      page: $page
      page_size: $page_size
    ) {
      rows {
        id
        title
        description
        topic
        language
        video_url
        audio_versions {
          language
          video_url
        }
        thumbnail_url
        duration_sec
        like_count
        comment_count
        view_count
        share_count
        save_count
        helpful_count
        not_helpful_count
        liked_by_me
        watched_by_me
        saved_by_me
        helpful_by_me
      }
      page
      has_more
    }
  }
`);

export const MobileTutorialTopicsDocument = gql(`
  query MobileTutorialTopics {
    tutorialTopics {
      id
      key
      label
    }
  }
`);

export const MobileTutorialCommentsDocument = gql(`
  query MobileTutorialComments($tutorial_id: ID!, $page: Int) {
    tutorialComments(tutorial_id: $tutorial_id, page: $page) {
      rows {
        id
        text
        is_mine
        created_at
        author {
          user_id
          full_name
          profile_photo
        }
      }
      page
      has_more
    }
  }
`);

/** A tutorial's ready subtitle tracks (EN / HI). mWeb twin: MwebLearningCaptions. */
export const MobileTutorialCaptionsDocument = gql(`
  query MobileTutorialCaptions($owner_id: ID!) {
    videoCaptions(owner_kind: TUTORIAL, owner_id: $owner_id) {
      language
      cues {
        start_ms
        end_ms
        text
      }
    }
  }
`);

export const MobileToggleTutorialLikeDocument = gql(`
  mutation MobileToggleTutorialLike($tutorial_id: ID!) {
    toggleTutorialLike(tutorial_id: $tutorial_id) {
      tutorial_id
      liked
      like_count
    }
  }
`);

export const MobileAddTutorialCommentDocument = gql(`
  mutation MobileAddTutorialComment($tutorial_id: ID!, $text: String!) {
    addTutorialComment(tutorial_id: $tutorial_id, text: $text) {
      id
      text
      is_mine
      created_at
      author {
        user_id
        full_name
        profile_photo
      }
    }
  }
`);

export const MobileDeleteMyTutorialCommentDocument = gql(`
  mutation MobileDeleteMyTutorialComment($comment_id: ID!) {
    deleteMyTutorialComment(comment_id: $comment_id)
  }
`);

export const MobileMarkTutorialWatchedDocument = gql(`
  mutation MobileMarkTutorialWatched($tutorial_id: ID!, $manual: Boolean) {
    markTutorialWatched(tutorial_id: $tutorial_id, manual: $manual) {
      tutorial_id
      watched
      view_count
    }
  }
`);

/** The actions Support has switched on for members. */
export const MobileTutorialOptionsDocument = gql(`
  query MobileTutorialOptions {
    tutorialOptions {
      allow_comments
      allow_share
      allow_download
      allow_save
      allow_rating
      allow_report
      show_insights
    }
  }
`);

export const MobileToggleTutorialSaveDocument = gql(`
  mutation MobileToggleTutorialSave($tutorial_id: ID!) {
    toggleTutorialSave(tutorial_id: $tutorial_id) {
      tutorial_id
      saved
      save_count
    }
  }
`);

export const MobileRateTutorialDocument = gql(`
  mutation MobileRateTutorial($tutorial_id: ID!, $helpful: Boolean) {
    rateTutorial(tutorial_id: $tutorial_id, helpful: $helpful) {
      tutorial_id
      helpful
      helpful_count
      not_helpful_count
    }
  }
`);

export const MobileRecordTutorialPlayDocument = gql(`
  mutation MobileRecordTutorialPlay($tutorial_id: ID!) {
    recordTutorialPlay(tutorial_id: $tutorial_id) {
      tutorial_id
    }
  }
`);

export const MobileRecordTutorialShareDocument = gql(`
  mutation MobileRecordTutorialShare($tutorial_id: ID!) {
    recordTutorialShare(tutorial_id: $tutorial_id) {
      tutorial_id
      count
    }
  }
`);

export const MobileDownloadTutorialDocument = gql(`
  mutation MobileDownloadTutorial($tutorial_id: ID!) {
    downloadTutorial(tutorial_id: $tutorial_id) {
      tutorial_id
      url
      file_name
    }
  }
`);
