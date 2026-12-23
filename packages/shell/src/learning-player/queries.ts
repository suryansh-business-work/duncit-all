import { gql } from '@apollo/client';
import type { TutorialActivityResult, TutorialWatchResult, VideoCaptionCue, VideoCaptionTrack } from '@duncit/gql-types';

/** Learnings per request: the server's largest page. */
export const LEARNING_PAGE_SIZE = 30;

/** A Learning's ready subtitle tracks (EN / HI), English first. */
export const LEARNING_CAPTIONS = gql`
  query LearningCaptions($owner_id: ID!) {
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

/** The video started playing — counted once a day per person. */
export const RECORD_LEARNING_PLAY = gql`
  mutation RecordLearningPlay($tutorial_id: ID!) {
    recordTutorialPlay(tutorial_id: $tutorial_id) {
      tutorial_id
    }
  }
`;

/** Played far enough (or to the end): counts the view once, idempotent. */
export const MARK_LEARNING_WATCHED = gql`
  mutation MarkLearningWatched($tutorial_id: ID!) {
    markTutorialWatched(tutorial_id: $tutorial_id) {
      tutorial_id
      watched
    }
  }
`;

export interface LearningCaptionsData {
  videoCaptions: (Pick<VideoCaptionTrack, 'language'> & { cues: Pick<VideoCaptionCue, 'start_ms' | 'end_ms' | 'text'>[] })[];
}

export interface RecordLearningPlayData {
  recordTutorialPlay: Pick<TutorialActivityResult, 'tutorial_id'>;
}

export interface MarkLearningWatchedData {
  markTutorialWatched: Pick<TutorialWatchResult, 'tutorial_id' | 'watched'>;
}
