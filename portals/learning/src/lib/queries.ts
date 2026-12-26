import { gql } from '@apollo/client';
import { LEARNING_ENGAGEMENT_FIELDS, type LearningVideo, type LearningVideoPage } from '@duncit/shell';

/**
 * The staff portals the signed-in person may watch training for, each with its
 * UNIQUE video count (an EN + HI pair is one video) and its volume. The server
 * decides from their roles (canWatchStaffPortal).
 */
export const STAFF_LEARNING_PORTALS = gql`
  query StaffLearningPortals {
    staffLearningPortals {
      portal
      label
      count
      total_seconds
      total_bytes
    }
  }
`;

/**
 * One page of staff Learnings as cards: just what the portal and playlist
 * pages draw (one row per video, in the chosen language, with my progress).
 */
export const STAFF_LEARNING_CARDS = gql`
  query StaffLearningCards($portal: String, $search: String, $page: Int, $page_size: Int, $language: TutorialLanguage, $playlist_slug: String) {
    staffLearnings(portal: $portal, search: $search, page: $page, page_size: $page_size, unique: true, language: $language, playlist_slug: $playlist_slug) {
      rows {
        id
        title
        thumbnail_url
        duration_sec
        language
        playlist
        portal
        pair_key
        only_language
        view_count
        like_count
        comment_count
        watched_by_me
        my_progress {
          position_sec
          watched_pct
          completed
          watch_seconds
          last_watched_at
        }
      }
      page
      has_more
    }
  }
`;

/** A console's playlists with their totals: the section headers, before any video is loaded. */
export const STAFF_LEARNING_PLAYLISTS = gql`
  query StaffLearningPlaylists($portal: String!, $language: TutorialLanguage) {
    staffLearningPlaylists(portal: $portal, language: $language) {
      playlist
      slug
      videos_total
      videos_completed
      videos_started
      total_seconds
      lead_id
    }
  }
`;

/** Where a short playlist link leads today, in the viewer's language. */
export const STAFF_LEARNING_LINK = gql`
  query StaffLearningLink($tutorial_id: ID!, $language: TutorialLanguage) {
    staffLearningLink(tutorial_id: $tutorial_id, language: $language) {
      portal
      playlist
      slug
      tutorial_id
    }
  }
`;

/**
 * The watch page's list: everything the player needs for each video (source,
 * chapters, qualities, the other language) plus the numbers under the title.
 */
export const STAFF_LEARNINGS = gql`
  query StaffLearnings($portal: String, $search: String, $page: Int, $page_size: Int, $language: TutorialLanguage) {
    staffLearnings(portal: $portal, search: $search, page: $page, page_size: $page_size, unique: true, language: $language) {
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
        portal
        pair_key
        only_language
        size_bytes
        view_count
        ...LearningEngagementFields
        audio_versions {
          language
          video_url
        }
        chapters {
          start_sec
          title
        }
        renditions {
          label
          height
          url
          size_bytes
        }
        language_versions {
          id
          language
          title
          description
          playlist
          video_url
          thumbnail_url
          duration_sec
          chapters {
            start_sec
            title
          }
          renditions {
            label
            height
            url
            size_bytes
          }
        }
        my_progress {
          position_sec
          watched_pct
          completed
          watch_seconds
          last_watched_at
        }
      }
      page
      has_more
    }
  }
  ${LEARNING_ENGAGEMENT_FIELDS}
`;

/** A staff Learning as the watch page draws it: the player's fields plus where it is filed and its numbers. */
export type StaffLearning = LearningVideo & {
  playlist?: string | null;
  portal?: string | null;
  only_language?: 'en' | 'hi' | null;
  view_count: number;
  like_count: number;
  comment_count: number;
  share_count: number;
  save_count: number;
  download_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
};

export interface StaffLearningsData {
  staffLearnings: LearningVideoPage<StaffLearning>;
}

/** The person's dashboard: totals, streaks, per-portal and per-playlist progress, the chart days, what to continue. */
export const MY_LEARNING_DASHBOARD = gql`
  query MyLearningDashboard($days: Int, $language: TutorialLanguage) {
    myLearningDashboard(days: $days, language: $language) {
      videos_total
      videos_completed
      videos_in_progress
      percent_complete
      hours_total_content
      hours_watched
      bytes_total
      streak_days
      longest_streak_days
      active_days
      today_minutes
      daily {
        date
        minutes
        videos_completed
        fast_minutes
      }
      portals {
        portal
        label
        videos_total
        videos_completed
        seconds_total
        seconds_watched
        bytes_total
      }
      playlists {
        portal
        playlist
        slug
        videos_total
        videos_completed
        seconds_total
      }
      continue_watching {
        tutorial_id
        title
        thumbnail_url
        portal
        playlist
        position_sec
        duration_sec
        watched_pct
      }
      recently_completed {
        tutorial_id
        title
        thumbnail_url
        portal
        playlist
        position_sec
        duration_sec
        watched_pct
      }
    }
  }
`;

/** Managers: everyone's progress over a date range, one page at a time. */
export const LEARNING_TEAM_OVERVIEW = gql`
  query LearningTeamOverview($portal: String, $from: String!, $to: String!, $search: String, $page: Int, $page_size: Int) {
    learningTeamOverview(portal: $portal, from: $from, to: $to, search: $search, page: $page, page_size: $page_size) {
      rows {
        user_id
        name
        roles
        videos_completed
        videos_total
        percent_complete
        hours_watched
        active_days
        streak_days
        last_active_at
        flags
      }
      total
      page
      page_size
      has_more
    }
  }
`;

/** Managers: one person's report over a date range. */
export const LEARNING_USER_REPORT = gql`
  query LearningUserReport($user_id: ID!, $from: String!, $to: String!, $portal: String) {
    learningUserReport(user_id: $user_id, from: $from, to: $to, portal: $portal) {
      user_id
      name
      email
      roles
      from
      to
      videos_total
      videos_completed
      hours_watched
      active_days
      streak_days
      longest_gap_days
      continuous
      verdict
      flags
      daily {
        date
        minutes
        videos_completed
        fast_minutes
      }
      portals {
        portal
        label
        videos_total
        videos_completed
        seconds_total
        seconds_watched
        bytes_total
      }
      videos {
        tutorial_id
        title
        portal
        playlist
        duration_sec
        coverage_pct
        completed
        watch_seconds
        skipped_seconds
        skip_count
        avg_speed
        max_speed
        sessions
        first_watched_at
        last_watched_at
        flags
      }
    }
  }
`;

const COLLEAGUE_FIELDS = `
  user_id
  name
  email
  roles
  percent_complete
  videos_completed
  videos_total
  hours_watched
  active_days
  streak_days
  last_active_at
  is_me
  rank
`;

/**
 * Compare with colleagues: the staff who may watch the same portal(s), ranked
 * by how far they are, with the person's own row and the team's average.
 * Any staff may ask; the server never sends flags or skip verdicts here.
 */
export const LEARNING_COLLEAGUES = gql`
  query LearningColleagues($portal: String, $days: Int, $search: String, $page: Int, $page_size: Int) {
    learningColleagues(portal: $portal, days: $days, search: $search, page: $page, page_size: $page_size) {
      rows {
        ${COLLEAGUE_FIELDS}
      }
      total
      page
      page_size
      has_more
      me {
        ${COLLEAGUE_FIELDS}
      }
      average_percent_complete
      median_percent_complete
      team_size
      my_rank
    }
  }
`;
