/**
 * What the Learning console's operations answer. Typed here, exactly as the
 * server's SDL (Tutorial additions and the watch-tracking reports), until
 * @duncit/gql-types is regenerated from the server that adds them.
 */

/** The two recordings of one video. */
export type LearningLanguage = 'en' | 'hi';
export const LEARNING_LANGUAGES: readonly LearningLanguage[] = ['en', 'hi'];

/** `Tutorial.my_progress`: what the signed-in person has watched of one video. */
export interface LearningProgress {
  position_sec: number;
  watched_pct: number;
  completed: boolean;
  watch_seconds: number;
  last_watched_at?: string | null;
}

/** One video as a card: enough to show it, its progress and where it plays. */
export interface LearningCard {
  id: string;
  title: string;
  thumbnail_url: string;
  duration_sec: number;
  language: LearningLanguage;
  playlist: string | null;
  portal: string | null;
  pair_key: string | null;
  /** The one language this video exists in; null when it has both. */
  only_language?: LearningLanguage | null;
  /** Counts for the UNIQUE video (the EN and HI recordings of a pair are summed by the server). */
  view_count: number;
  like_count: number;
  comment_count: number;
  watched_by_me: boolean;
  my_progress: LearningProgress | null;
}

export interface LearningCardsData {
  staffLearnings: { rows: LearningCard[]; page: number; has_more: boolean };
}

/** One playlist of a console as its header needs it (`staffLearningPlaylists`), without its videos. */
export interface LearningPlaylistSummary {
  /** Null for the videos filed in no playlist. */
  playlist: string | null;
  /** "unfiled" for the videos filed in no playlist. */
  slug: string;
  videos_total: number;
  videos_completed: number;
  videos_started: number;
  total_seconds: number;
  /** Its first video, which its short link names. */
  lead_id: string;
}

export interface LearningPlaylistsData {
  staffLearningPlaylists: LearningPlaylistSummary[];
}

/** Where a short link leads (`staffLearningLink`); null when the person may not open it or it is gone. */
export interface LearningLinkData {
  staffLearningLink: { portal: string; playlist: string | null; slug: string | null; tutorial_id: string } | null;
}

/** A staff portal the person may watch, with its unique-video count and volume. */
export interface StaffLearningPortal {
  portal: string;
  label?: string | null;
  count: number;
  total_seconds?: number | null;
  total_bytes?: number | null;
}

export interface StaffLearningPortalsData {
  staffLearningPortals: StaffLearningPortal[];
}

/** One day of watching, in the admin-configured timezone (`date` is yyyy-MM-dd). */
export interface LearningDailyPoint {
  date: string;
  minutes: number;
  videos_completed: number;
  fast_minutes: number;
}

export interface LearningPortalProgress {
  portal: string;
  label?: string | null;
  videos_total: number;
  videos_completed: number;
  seconds_total: number;
  seconds_watched: number;
  bytes_total: number;
}

export interface LearningPlaylistProgress {
  portal: string;
  playlist: string;
  slug: string;
  videos_total: number;
  videos_completed: number;
  seconds_total: number;
}

export interface LearningContinueItem {
  tutorial_id: string;
  title: string;
  thumbnail_url: string;
  portal: string;
  playlist?: string | null;
  position_sec: number;
  duration_sec: number;
  watched_pct: number;
}

export interface LearningDashboard {
  videos_total: number;
  videos_completed: number;
  videos_in_progress: number;
  percent_complete: number;
  hours_total_content: number;
  hours_watched: number;
  bytes_total: number;
  streak_days: number;
  longest_streak_days: number;
  active_days: number;
  today_minutes: number;
  daily: LearningDailyPoint[];
  portals: LearningPortalProgress[];
  playlists: LearningPlaylistProgress[];
  continue_watching: LearningContinueItem[];
  recently_completed: LearningContinueItem[];
}

export interface LearningDashboardData {
  myLearningDashboard: LearningDashboard;
}

/** One video in a person's report: coverage, skipping, speed and the plain flags. */
export interface LearningVideoReport {
  tutorial_id: string;
  title: string;
  portal: string;
  playlist?: string | null;
  duration_sec: number;
  coverage_pct: number;
  completed: boolean;
  watch_seconds: number;
  skipped_seconds: number;
  skip_count: number;
  avg_speed: number;
  max_speed: number;
  sessions: number;
  first_watched_at?: string | null;
  last_watched_at?: string | null;
  flags: string[];
}

export interface LearningUserReport {
  user_id: string;
  name: string;
  email?: string | null;
  roles: string[];
  from: string;
  to: string;
  videos_total: number;
  videos_completed: number;
  hours_watched: number;
  active_days: number;
  streak_days: number;
  longest_gap_days: number;
  continuous: boolean;
  verdict: string;
  flags: string[];
  daily: LearningDailyPoint[];
  portals: LearningPortalProgress[];
  videos: LearningVideoReport[];
}

export interface LearningUserReportData {
  learningUserReport: LearningUserReport;
}

export interface LearningTeamRow {
  user_id: string;
  name: string;
  roles: string[];
  videos_completed: number;
  videos_total: number;
  percent_complete: number;
  hours_watched: number;
  active_days: number;
  streak_days: number;
  last_active_at?: string | null;
  flags: string[];
}

export interface LearningTeamPage {
  rows: LearningTeamRow[];
  total: number;
  page: number;
  page_size: number;
  has_more: boolean;
}

export interface LearningTeamData {
  learningTeamOverview: LearningTeamPage;
}

/** One person in the colleagues comparison (staff who may watch the same portal). */
export interface LearningColleagueRow {
  user_id: string;
  name: string;
  /** Shown to staff of the portal only; the server sends null otherwise. */
  email?: string | null;
  roles: string[];
  percent_complete: number;
  videos_completed: number;
  videos_total: number;
  hours_watched: number;
  active_days: number;
  streak_days: number;
  last_active_at?: string | null;
  is_me: boolean;
  rank: number;
}

/** A page of colleagues, with the figures to compare the person against. */
export interface LearningColleaguePage {
  rows: LearningColleagueRow[];
  total: number;
  page: number;
  page_size: number;
  has_more: boolean;
  me: LearningColleagueRow | null;
  average_percent_complete: number;
  median_percent_complete: number;
  team_size: number;
  my_rank: number | null;
}

export interface LearningColleaguesData {
  learningColleagues: LearningColleaguePage;
}
