/**
 * The API calls behind duncit.com/apps/<id>: the app's page and its Learning
 * videos (public), their subtitles and comments (public to read), and what a
 * signed-in member does with them. Only the fields the page draws are asked for.
 */
import type { CaptionLanguage } from '@duncit/utils';
import type { CaptionTrack } from '../video-player/dom';

export type { CaptionTrack };

export interface AppPageData {
  app_id: string;
  tagline: string;
  about: string;
  highlights: string[];
  screenshots: string[];
  promo_video_url: string;
  promo_thumbnail_url: string;
  promo_duration_sec: number;
  updated_at: string | null;
}

export interface AppVideo {
  id: string;
  title: string;
  description: string;
  language: CaptionLanguage;
  video_url: string;
  /** The same recording spoken in other languages. */
  audio_versions: { language: CaptionLanguage; video_url: string }[];
  thumbnail_url: string;
  duration_sec: number;
  view_count: number;
  comment_count: number;
  watched_by_me: boolean;
  saved_by_me: boolean;
  created_at: string;
}

export interface VideoComment {
  id: string;
  text: string;
  is_mine: boolean;
  created_at: string;
  author: { full_name: string | null; profile_photo: string | null } | null;
}

export interface CommentPage {
  rows: VideoComment[];
  total: number;
  page: number;
  has_more: boolean;
}

export interface VideoOptions {
  allow_comments: boolean;
  allow_share: boolean;
  allow_download: boolean;
  allow_save: boolean;
}

export interface OtpRequest {
  ok: boolean;
  registered: boolean;
  sent: boolean;
  expires_at: string | null;
  resend_after_seconds: number;
}

export type CaptionOwner = 'TUTORIAL' | 'APP_PROMO';

export const APP_PAGE = /* GraphQL */ `
  query SiteAppPage($app_id: String!) {
    publicAppPage(app_id: $app_id) {
      app_id
      tagline
      about
      highlights
      screenshots
      promo_video_url
      promo_thumbnail_url
      promo_duration_sec
      updated_at
    }
  }
`;

export const APP_VIDEOS = /* GraphQL */ `
  query SiteAppVideos($app_id: String!, $page: Int, $page_size: Int) {
    publicAppVideos(app_id: $app_id, page: $page, page_size: $page_size) {
      rows {
        id
        title
        description
        language
        video_url
        audio_versions {
          language
          video_url
        }
        thumbnail_url
        duration_sec
        view_count
        comment_count
        watched_by_me
        saved_by_me
        created_at
      }
      total
    }
  }
`;

export const CAPTIONS = /* GraphQL */ `
  query SiteVideoCaptions($owner_kind: VideoCaptionOwner!, $owner_id: ID!) {
    videoCaptions(owner_kind: $owner_kind, owner_id: $owner_id) {
      language
      cues {
        start_ms
        end_ms
        text
      }
    }
  }
`;

export const COMMENTS = /* GraphQL */ `
  query SiteTutorialComments($tutorial_id: ID!, $page: Int) {
    tutorialComments(tutorial_id: $tutorial_id, page: $page) {
      rows {
        id
        text
        is_mine
        created_at
        author {
          full_name
          profile_photo
        }
      }
      total
      page
      has_more
    }
  }
`;

export const OPTIONS = /* GraphQL */ `
  query SiteTutorialOptions {
    tutorialOptions {
      allow_comments
      allow_share
      allow_download
      allow_save
    }
  }
`;

export const ADD_COMMENT = /* GraphQL */ `
  mutation SiteAddTutorialComment($tutorial_id: ID!, $text: String!) {
    addTutorialComment(tutorial_id: $tutorial_id, text: $text) {
      id
      text
      is_mine
      created_at
      author {
        full_name
        profile_photo
      }
    }
  }
`;

export const DELETE_COMMENT = /* GraphQL */ `
  mutation SiteDeleteTutorialComment($comment_id: ID!) {
    deleteMyTutorialComment(comment_id: $comment_id)
  }
`;

export const TOGGLE_SAVE = /* GraphQL */ `
  mutation SiteToggleTutorialSave($tutorial_id: ID!) {
    toggleTutorialSave(tutorial_id: $tutorial_id) {
      saved
    }
  }
`;

export const RECORD_PLAY = /* GraphQL */ `
  mutation SiteRecordTutorialPlay($tutorial_id: ID!) {
    recordTutorialPlay(tutorial_id: $tutorial_id) {
      count
    }
  }
`;

export const MARK_WATCHED = /* GraphQL */ `
  mutation SiteMarkTutorialWatched($tutorial_id: ID!) {
    markTutorialWatched(tutorial_id: $tutorial_id) {
      watched
    }
  }
`;

export const RECORD_SHARE = /* GraphQL */ `
  mutation SiteRecordTutorialShare($tutorial_id: ID!) {
    recordTutorialShare(tutorial_id: $tutorial_id) {
      count
    }
  }
`;

export const DOWNLOAD = /* GraphQL */ `
  mutation SiteDownloadTutorial($tutorial_id: ID!) {
    downloadTutorial(tutorial_id: $tutorial_id) {
      url
      file_name
    }
  }
`;

export const REQUEST_OTP = /* GraphQL */ `
  mutation SiteRequestLoginOtp($input: RequestLoginOtpInput!) {
    requestLoginOtp(input: $input) {
      ok
      registered
      sent
      expires_at
      resend_after_seconds
    }
  }
`;

export const LOGIN_OTP = /* GraphQL */ `
  mutation SiteLoginWithOtp($input: LoginWithOtpInput!) {
    loginWithOtp(input: $input) {
      token
      user {
        user_id
        first_name
      }
    }
  }
`;
