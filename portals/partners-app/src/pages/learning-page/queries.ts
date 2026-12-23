import { gql } from '@apollo/client';
import type {
  Tutorial,
  TutorialActivityResult,
  TutorialAudioVersion,
  TutorialPage,
  TutorialWatchResult,
  VideoCaptionCue,
  VideoCaptionTrack,
} from '@duncit/gql-types';

/** Learnings per request: the server's largest page. */
export const LEARNING_PAGE_SIZE = 30;

/**
 * One studio's published Learnings (server name: tutorials), narrowed to the
 * duncit.com/apps id the studio is listed under. Only what the playlist and
 * the player draw.
 */
export const PARTNER_LEARNINGS = gql`
  query PartnerLearnings($app: String, $page: Int, $page_size: Int) {
    tutorials(app: $app, page: $page, page_size: $page_size) {
      rows {
        id
        title
        description
        language
        video_url
        thumbnail_url
        duration_sec
        watched_by_me
        audio_versions {
          language
          video_url
        }
      }
      page
      has_more
    }
  }
`;

/** A Learning's ready subtitle tracks (EN / HI), English first. */
export const PARTNER_LEARNING_CAPTIONS = gql`
  query PartnerLearningCaptions($owner_id: ID!) {
    videoCaptions(owner_kind: TUTORIAL, owner_id: $owner_id) {
      language
      cues {
        start_ms
        end_ms
        text
      }
    }
  }
`;

/** The video started playing — counted once a day per member. */
export const RECORD_PARTNER_LEARNING_PLAY = gql`
  mutation RecordPartnerLearningPlay($tutorial_id: ID!) {
    recordTutorialPlay(tutorial_id: $tutorial_id) {
      tutorial_id
    }
  }
`;

/** Played far enough (or to the end): counts the view once, idempotent. */
export const MARK_PARTNER_LEARNING_WATCHED = gql`
  mutation MarkPartnerLearningWatched($tutorial_id: ID!) {
    markTutorialWatched(tutorial_id: $tutorial_id) {
      tutorial_id
      watched
    }
  }
`;

export type PartnerLearning = Pick<
  Tutorial,
  'id' | 'title' | 'description' | 'language' | 'video_url' | 'thumbnail_url' | 'duration_sec' | 'watched_by_me'
> & { audio_versions: Pick<TutorialAudioVersion, 'language' | 'video_url'>[] };

export interface PartnerLearningsData {
  tutorials: Pick<TutorialPage, 'page' | 'has_more'> & { rows: PartnerLearning[] };
}

export interface PartnerLearningCaptionsData {
  videoCaptions: (Pick<VideoCaptionTrack, 'language'> & { cues: Pick<VideoCaptionCue, 'start_ms' | 'end_ms' | 'text'>[] })[];
}

export interface RecordPartnerLearningPlayData {
  recordTutorialPlay: Pick<TutorialActivityResult, 'tutorial_id'>;
}

export interface MarkPartnerLearningWatchedData {
  markTutorialWatched: Pick<TutorialWatchResult, 'tutorial_id' | 'watched'>;
}
