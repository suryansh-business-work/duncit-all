import { gql } from '@apollo/client';
import type { LearningVideo, LearningVideoPage } from '@duncit/shell';

/**
 * The staff portals the signed-in person may watch training for, each with its
 * video count. The server decides from their roles (canWatchStaffPortal).
 */
export const STAFF_LEARNING_PORTALS = gql`
  query StaffLearningPortals {
    staffLearningPortals {
      portal
      label
      count
    }
  }
`;

/** One portal's staff Learnings, a page at a time, optionally narrowed by a search. */
export const STAFF_LEARNINGS = gql`
  query StaffLearnings($portal: String, $search: String, $page: Int, $page_size: Int) {
    staffLearnings(portal: $portal, search: $search, page: $page, page_size: $page_size) {
      rows {
        id
        title
        description
        language
        video_url
        thumbnail_url
        duration_sec
        watched_by_me
        playlist
        audio_versions {
          language
          video_url
        }
        chapters {
          start_sec
          title
        }
      }
      page
      has_more
    }
  }
`;

/**
 * A portal the person may watch training for. Typed here until
 * @duncit/gql-types is regenerated from the server that adds `StaffLearningPortal`.
 */
export interface StaffLearningPortal {
  portal: string;
  label?: string | null;
  count: number;
}

export interface StaffLearningPortalsData {
  staffLearningPortals: StaffLearningPortal[];
}

/** A staff Learning: the player's fields plus the playlist it is filed in (`Tutorial.playlist`, typed here until codegen has it). */
export type StaffLearning = LearningVideo & { playlist?: string | null };

export interface StaffLearningsData {
  staffLearnings: LearningVideoPage<StaffLearning>;
}
