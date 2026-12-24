import { gql } from '@apollo/client';
import type { TutorialActivityResult, TutorialDownload, TutorialWatchResult, VideoCaptionCue, VideoCaptionTrack } from '@duncit/gql-types';
import type { TutorialLanguageCode } from '@duncit/utils';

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

/** One watch-time beat, ~every 5 s while playing (server: `reportLearningHeartbeat`). (session_id, seq) is idempotent. */
export const REPORT_LEARNING_HEARTBEAT = gql`
  mutation ReportLearningHeartbeat($input: LearningHeartbeatInput!) {
    reportLearningHeartbeat(input: $input) {
      completed
      watched_pct
      position_sec
    }
  }
`;

/** The viewer shared the video (counted once a day per person). */
export const RECORD_LEARNING_SHARE = gql`
  mutation RecordLearningShare($tutorial_id: ID!) {
    recordTutorialShare(tutorial_id: $tutorial_id) {
      tutorial_id
    }
  }
`;

/** Asks for the stored file's link (counts the download). */
export const DOWNLOAD_LEARNING = gql`
  mutation DownloadLearning($tutorial_id: ID!) {
    downloadTutorial(tutorial_id: $tutorial_id) {
      tutorial_id
      url
      file_name
    }
  }
`;

/** What one beat tells the server (the contract's `LearningHeartbeatInput`). */
export interface LearningHeartbeatInput {
  tutorial_id: string;
  session_id: string;
  seq: number;
  position_sec: number;
  played_sec: number;
  wall_sec: number;
  speed: number;
  muted?: boolean;
  tab_hidden?: boolean;
  language?: TutorialLanguageCode;
  seek_from_sec?: number;
  seek_to_sec?: number;
  ended?: boolean;
}

export interface ReportLearningHeartbeatData {
  reportLearningHeartbeat: { completed: boolean; watched_pct: number; position_sec: number };
}

export interface RecordLearningShareData {
  recordTutorialShare: Pick<TutorialActivityResult, 'tutorial_id'>;
}

export interface DownloadLearningData {
  downloadTutorial: Pick<TutorialDownload, 'tutorial_id' | 'url' | 'file_name'>;
}
