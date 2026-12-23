import { gql } from '@apollo/client';
import type { AppPage, Tutorial, TutorialTopic, VideoCaptionOwner, VideoCaptionTrack } from '@duncit/gql-types';

/** Every app's page on duncit.com/apps, saved or not (server: appPages). */
export const APP_PAGES = gql`
  query WebsiteAppPages {
    appPages {
      app_id
      tagline
      about
      highlights
      screenshots
      promo_video_url
      promo_thumbnail_url
      promo_duration_sec
      promo_language
      is_published
      updated_at
    }
  }
`;

export const SAVE_APP_PAGE = gql`
  mutation WebsiteSaveAppPage($app_id: String!, $input: AppPageInput!) {
    saveAppPage(app_id: $app_id, input: $input) {
      app_id
      is_published
      updated_at
    }
  }
`;

/** One app's Learning videos: what the table prints and what the editor opens with. */
export const APP_TUTORIALS_TABLE = gql`
  query WebsiteAppTutorialsTable($query: TableQueryInput) {
    tutorialsTable(query: $query) {
      total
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
          duration_sec
        }
        thumbnail_url
        duration_sec
        status
        sort_order
        apps
        view_count
      }
    }
  }
`;

/** Every topic, hidden ones too, for the editor's topic select. */
export const APP_TUTORIAL_TOPICS = gql`
  query WebsiteTutorialTopics {
    tutorialTopics(include_inactive: true) {
      id
      key
      label
    }
  }
`;

export const CREATE_APP_TUTORIAL = gql`
  mutation WebsiteCreateTutorial($input: TutorialInput!) {
    createTutorial(input: $input) {
      id
    }
  }
`;

export const UPDATE_APP_TUTORIAL = gql`
  mutation WebsiteUpdateTutorial($tutorial_id: ID!, $input: TutorialInput!) {
    updateTutorial(tutorial_id: $tutorial_id, input: $input) {
      id
    }
  }
`;

export const SET_APP_TUTORIAL_STATUS = gql`
  mutation WebsiteSetTutorialStatus($tutorial_id: ID!, $status: TutorialStatus!) {
    setTutorialStatus(tutorial_id: $tutorial_id, status: $status) {
      id
      status
    }
  }
`;

export const DELETE_APP_TUTORIAL = gql`
  mutation WebsiteDeleteTutorial($tutorial_id: ID!) {
    deleteTutorial(tutorial_id: $tutorial_id)
  }
`;

const CAPTION_TRACK_FIELDS = gql`
  fragment WebsiteCaptionTrack on VideoCaptionTrack {
    language
    status
    source
    error
    updated_at
    cues {
      start_ms
      end_ms
      text
    }
  }
`;

/** A video's subtitle tracks in every status (staff), English first. */
export const VIDEO_CAPTIONS = gql`
  query WebsiteVideoCaptions($owner_kind: VideoCaptionOwner!, $owner_id: ID!) {
    videoCaptions(owner_kind: $owner_kind, owner_id: $owner_id) {
      ...WebsiteCaptionTrack
    }
  }
  ${CAPTION_TRACK_FIELDS}
`;

export const SAVE_VIDEO_CAPTIONS = gql`
  mutation WebsiteSaveVideoCaptions($owner_kind: VideoCaptionOwner!, $owner_id: ID!, $language: TutorialLanguage!, $cues: [VideoCaptionCueInput!]!) {
    saveVideoCaptions(owner_kind: $owner_kind, owner_id: $owner_id, language: $language, cues: $cues) {
      ...WebsiteCaptionTrack
    }
  }
  ${CAPTION_TRACK_FIELDS}
`;

export const REGENERATE_VIDEO_CAPTIONS = gql`
  mutation WebsiteRegenerateVideoCaptions($owner_kind: VideoCaptionOwner!, $owner_id: ID!) {
    regenerateVideoCaptions(owner_kind: $owner_kind, owner_id: $owner_id) {
      ...WebsiteCaptionTrack
    }
  }
  ${CAPTION_TRACK_FIELDS}
`;

export type AppPageRow = Omit<AppPage, '__typename'>;
export interface AppPagesData {
  appPages: AppPageRow[];
}

export type AppTutorialRow = Pick<
  Tutorial,
  'id' | 'title' | 'description' | 'topic' | 'language' | 'video_url' | 'audio_versions' | 'thumbnail_url' | 'duration_sec' | 'status' | 'sort_order' | 'apps' | 'view_count'
>;

export interface AppTutorialTopicsData {
  tutorialTopics: Pick<TutorialTopic, 'id' | 'key' | 'label'>[];
}

export type CaptionTrack = Omit<VideoCaptionTrack, '__typename'>;
export interface VideoCaptionsData {
  videoCaptions: CaptionTrack[];
}

/** The video a caption track belongs to. */
export interface CaptionOwner {
  kind: VideoCaptionOwner;
  id: string;
  video_url: string;
}
