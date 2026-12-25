/** Answers shaped as the Learning server sends them (every object carries its __typename, as Apollo's cache needs). */

export const dailyPoint = (date: string, minutes: number, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningDailyPoint',
  date,
  minutes,
  videos_completed: minutes > 0 ? 1 : 0,
  fast_minutes: 0,
  ...over,
});

export const continueItem = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningContinueItem',
  tutorial_id: id,
  title: `Video ${id}`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  portal: 'crm',
  playlist: 'Calling basics',
  position_sec: 30,
  duration_sec: 125,
  watched_pct: 24,
  ...over,
});

export const dashboardAnswer = (over: Record<string, unknown> = {}) => ({
  myLearningDashboard: {
    __typename: 'LearningDashboard',
    videos_total: 10,
    videos_completed: 4,
    videos_in_progress: 2,
    percent_complete: 40,
    hours_total_content: 5,
    hours_watched: 2.5,
    bytes_total: 2 * 1024 ** 3,
    streak_days: 3,
    longest_streak_days: 7,
    active_days: 12,
    today_minutes: 25,
    daily: [dailyPoint('2026-12-22', 30), dailyPoint('2026-12-23', 0), dailyPoint('2026-12-24', 45)],
    portals: [
      { __typename: 'LearningPortalProgress', portal: 'crm', label: 'CRM & Calling', videos_total: 6, videos_completed: 3, seconds_total: 7200, seconds_watched: 3600, bytes_total: 1024 ** 3 },
      { __typename: 'LearningPortalProgress', portal: 'finance', label: null, videos_total: 4, videos_completed: 1, seconds_total: 3600, seconds_watched: 600, bytes_total: 1024 ** 3 },
    ],
    playlists: [
      { __typename: 'LearningPlaylistProgress', portal: 'crm', playlist: 'Calling basics', slug: 'calling-basics', videos_total: 3, videos_completed: 2, seconds_total: 1800 },
    ],
    continue_watching: [continueItem('a')],
    recently_completed: [continueItem('b', { title: 'Follow ups', playlist: null, watched_pct: 100 })],
    ...over,
  },
});

export const colleagueRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningColleagueRow',
  user_id: id,
  name: `Person ${id}`,
  email: `${id}@duncit.test`,
  roles: ['SUPPORT'],
  percent_complete: 50,
  videos_completed: 5,
  videos_total: 10,
  hours_watched: 2,
  active_days: 4,
  streak_days: 1,
  last_active_at: '2026-12-23T10:00:00.000Z',
  is_me: false,
  rank: 1,
  ...over,
});

export const colleaguesAnswer = (over: Record<string, unknown> = {}) => {
  const me = colleagueRow('me', { name: 'Riya Sen', is_me: true, percent_complete: 41, videos_completed: 41, videos_total: 100, rank: 2 });
  return {
    learningColleagues: {
      __typename: 'LearningColleaguePage',
      rows: [colleagueRow('amit', { name: 'Amit Rao', percent_complete: 64, rank: 1 }), me],
      total: 2,
      page: 1,
      page_size: 10,
      has_more: false,
      me,
      average_percent_complete: 64,
      median_percent_complete: 60,
      team_size: 2,
      my_rank: 2,
      ...over,
    },
  };
};

/** A staff Learning card (`StaffLearningCards`) with its counts and progress. */
export const cardRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Tutorial',
  id,
  title: `Video ${id}`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 125,
  language: 'en',
  playlist: null,
  portal: 'crm',
  pair_key: null,
  only_language: null,
  view_count: 1200,
  like_count: 3,
  comment_count: 1,
  watched_by_me: false,
  my_progress: null,
  ...over,
});

/** A staff Learning with every field the watch page asks for (`StaffLearnings`). */
export const watchRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Tutorial',
  id,
  title: `Video ${id}`,
  description: `How ${id} works`,
  language: 'en',
  video_url: `https://cdn.test/${id}.mp4`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 125,
  watched_by_me: false,
  playlist: 'Calling basics',
  portal: 'crm',
  pair_key: null,
  only_language: null,
  size_bytes: 1024,
  view_count: 1200,
  like_count: 3,
  comment_count: 1,
  share_count: 0,
  save_count: 0,
  download_count: 0,
  liked_by_me: false,
  saved_by_me: false,
  audio_versions: [],
  chapters: [],
  renditions: [],
  language_versions: [],
  my_progress: null,
  ...over,
});

/** `Tutorial.my_progress` as the server sends it. */
export const progressOf = (over: Record<string, unknown> = {}) => ({
  __typename: 'TutorialProgress',
  position_sec: 0,
  watched_pct: 0,
  completed: false,
  watch_seconds: 0,
  last_watched_at: null,
  ...over,
});

/** One playlist's totals, as `staffLearningPlaylists` answers it. */
export const playlistSummary = (playlist: string | null, over: Record<string, unknown> = {}) => ({
  __typename: 'StaffLearningPlaylist',
  playlist,
  slug: playlist ? playlist.toLowerCase().replaceAll(' ', '-') : 'unfiled',
  videos_total: 2,
  videos_completed: 0,
  videos_started: 0,
  total_seconds: 250,
  lead_id: 'a',
  ...over,
});

export const playlistsAnswer = (...playlists: ReturnType<typeof playlistSummary>[]) => ({ staffLearningPlaylists: playlists });
