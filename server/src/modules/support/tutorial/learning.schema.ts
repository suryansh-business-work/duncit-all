/**
 * The Learning platform on top of Tutorials: video pairs (English and Hindi),
 * lower-quality copies, watch tracking with integrity reports, and the
 * management screens. Every field here is new; nothing in tutorial.schema.ts
 * changed shape, so older apps keep working.
 */
export const learningTypeDefs = /* GraphQL */ `
  "A lower-quality copy of a video, for slow connections."
  type TutorialRendition {
    "How it is named: 1080p, 720p, 480p."
    label: String!
    "The picture height in pixels."
    height: Int!
    "An https link to the copy."
    url: String!
    "Its size in bytes; 0 when unknown."
    size_bytes: Float!
  }

  input TutorialRenditionInput {
    "Up to 12 characters, each quality named once."
    label: String!
    "144 to 4320 pixels, each height once."
    height: Int!
    "An https link."
    url: String!
    "The size in bytes; 0 when left out."
    size_bytes: Float
  }

  "The other-language recording of the same video, for a player that changes language at the playhead."
  type TutorialLanguageVersion {
    id: ID!
    language: TutorialLanguage!
    title: String!
    "This recording's own words, so a page can follow the language chosen in the player."
    description: String!
    "The playlist as this recording names it."
    playlist: String
    video_url: String!
    thumbnail_url: String!
    duration_sec: Int!
    chapters: [TutorialChapter!]!
    renditions: [TutorialRendition!]!
  }

  "How far the signed-in person has got with one video."
  type LearningMyProgress {
    "Where they stopped, in seconds: resume from here."
    position_sec: Float!
    "The share of the video they have actually played, 0 to 100. Skipped parts do not count."
    watched_pct: Float!
    "Completed: played at least 90 % of it (or played to the end with 80 %), or ticked by hand."
    completed: Boolean!
    "Seconds of video played in total, replays included."
    watch_seconds: Int!
    last_watched_at: String
  }

  extend type StaffLearningPortal {
    "Its published recordings: a video in two languages is two."
    row_count: Int!
    "The length of its videos together, a video in two languages counted once."
    total_seconds: Int!
    "The size of its videos together, a video in two languages counted once."
    total_bytes: Float!
  }

  extend type Tutorial {
    "Links the English and Hindi recordings of one video, e.g. CRM-001. Null on older rows."
    pair_key: String
    "Lower-quality copies of video_url, best first. Empty when there are none."
    renditions: [TutorialRendition!]!
    "Bytes of video_url; 0 when unknown."
    size_bytes: Float!
    "The other-language recordings of the same video that the signed-in person may watch (never this one)."
    language_versions: [TutorialLanguageVersion!]!
    "The signed-in person's progress on it; null before they have played it."
    my_progress: LearningMyProgress
    "On a one-row-per-video list: the language of a video recorded in one language only; null otherwise."
    only_language: TutorialLanguage
  }

  extend input TutorialInput {
    "Links the English and Hindi recordings of one video, e.g. CRM-001 (stored upper-case). Left out, an edit keeps the stored one; '' removes it."
    pair_key: String
    "Up to 6 lower-quality copies, each with its own name and height. Left out, an edit keeps them; [] removes them. A new video_url without them clears them."
    renditions: [TutorialRenditionInput!]
    "Bytes of video_url. Left out, an edit keeps the stored size; a new video_url without it resets it to 0."
    size_bytes: Float
    "The recording of this video in the other language: both end up with one pair_key (the other's when it has one). It must be in another language, under the same portal and not paired with a third recording."
    pair_with: ID
  }

  "One beat of the player while a video plays. Send one about every 5 seconds."
  input LearningHeartbeatInput {
    tutorial_id: ID!
    "A random id the player makes once per page load, 8 to 64 letters, digits, dashes or underscores."
    session_id: String!
    "0, 1, 2 ... one more for each beat of the session. The same (session_id, seq) twice changes nothing."
    seq: Int!
    "Where the playhead is now, in seconds, no later than the video's length plus one."
    position_sec: Float!
    "Seconds of VIDEO played since the previous beat, speed already applied: 0 to 30."
    played_sec: Float!
    "Real clock seconds since the previous beat: 0 to 30."
    wall_sec: Float!
    "The playback speed: 0.25 to 4."
    speed: Float!
    "The sound was off for this stretch."
    muted: Boolean
    "The browser tab was hidden for this stretch."
    tab_hidden: Boolean
    "The language being watched; the recording's own language is what counts."
    language: TutorialLanguage
    "Set with seek_to_sec on the beat that follows a jump: where the playhead left."
    seek_from_sec: Float
    "Set with seek_from_sec on the beat that follows a jump: where it landed."
    seek_to_sec: Float
    "The video played to its end."
    ended: Boolean
  }

  type LearningHeartbeatResult {
    "Whether the video now counts as completed."
    completed: Boolean!
    "The share of the video played so far, 0 to 100."
    watched_pct: Float!
    position_sec: Float!
  }

  "One day of study. date is yyyy-MM-dd in the admin-configured time zone."
  type LearningDailyPoint {
    date: String!
    "Minutes of video played that day, speed applied."
    minutes: Float!
    videos_completed: Int!
    "Minutes of that played faster than 2x."
    fast_minutes: Float!
  }

  type LearningPortalProgress {
    portal: String!
    label: String
    "Videos (a video in two languages counts once)."
    videos_total: Int!
    videos_completed: Int!
    seconds_total: Int!
    "Seconds of those videos actually covered."
    seconds_watched: Int!
    bytes_total: Float!
  }

  type LearningPlaylistProgress {
    portal: String!
    playlist: String!
    "The playlist as it is written in a URL."
    slug: String!
    videos_total: Int!
    videos_completed: Int!
    seconds_total: Int!
  }

  type LearningContinueItem {
    tutorial_id: ID!
    title: String!
    thumbnail_url: String!
    portal: String!
    playlist: String
    position_sec: Float!
    duration_sec: Int!
    watched_pct: Float!
    "People who watched the video (its English and Hindi recordings together)."
    view_count: Int!
    like_count: Int!
    "Comments and replies on show, never removed ones."
    comment_count: Int!
  }

  "The signed-in person's own learning at a glance."
  type LearningDashboard {
    videos_total: Int!
    videos_completed: Int!
    videos_in_progress: Int!
    percent_complete: Float!
    hours_total_content: Float!
    "Hours of video played in total, replays included."
    hours_watched: Float!
    bytes_total: Float!
    "Consecutive study days up to today (or yesterday while today has none)."
    streak_days: Int!
    longest_streak_days: Int!
    "Study days in the window asked for."
    active_days: Int!
    today_minutes: Float!
    daily: [LearningDailyPoint!]!
    portals: [LearningPortalProgress!]!
    playlists: [LearningPlaylistProgress!]!
    continue_watching: [LearningContinueItem!]!
    recently_completed: [LearningContinueItem!]!
  }

  "One video in a person's report. Flags: skipped_ahead, sped_through, mostly_hidden, mostly_muted, manual_tick, too_quick."
  type LearningVideoReport {
    tutorial_id: ID!
    title: String!
    portal: String!
    playlist: String
    duration_sec: Int!
    "Everything they have ever covered of it, 0 to 100."
    coverage_pct: Float!
    completed: Boolean!
    "Seconds of video played within the period."
    watch_seconds: Int!
    skipped_seconds: Int!
    skip_count: Int!
    avg_speed: Float!
    max_speed: Float!
    sessions: Int!
    first_watched_at: String
    last_watched_at: String
    flags: [String!]!
    "People who watched the video (its English and Hindi recordings together)."
    view_count: Int!
    like_count: Int!
    comment_count: Int!
  }

  type LearningUserReport {
    user_id: ID!
    name: String!
    email: String
    roles: [String!]!
    from: String!
    to: String!
    "Videos the person may watch (a video in two languages counts once)."
    videos_total: Int!
    "Videos they have completed, ever."
    videos_completed: Int!
    "Hours of video played within the period."
    hours_watched: Float!
    "Study days in the period."
    active_days: Int!
    "Consecutive study days ending on the last day of the period."
    streak_days: Int!
    "The most days in a row without study between two study days in the period; the whole period when there was none."
    longest_gap_days: Int!
    "True when they studied on every day between their first and last study day in the period."
    continuous: Boolean!
    "One plain sentence: what they watched and whether they skipped or sped through it."
    verdict: String!
    flags: [String!]!
    daily: [LearningDailyPoint!]!
    portals: [LearningPortalProgress!]!
    videos: [LearningVideoReport!]!
  }

  type LearningTeamRow {
    user_id: ID!
    name: String!
    roles: [String!]!
    videos_completed: Int!
    videos_total: Int!
    percent_complete: Float!
    hours_watched: Float!
    active_days: Int!
    streak_days: Int!
    last_active_at: String
    flags: [String!]!
  }

  type LearningTeamPage {
    rows: [LearningTeamRow!]!
    total: Int!
    page: Int!
    page_size: Int!
    has_more: Boolean!
  }

  "One recording in the video library table."
  type LearningVideoRow {
    id: ID!
    title: String!
    description: String!
    thumbnail_url: String!
    video_url: String!
    chapters: [TutorialChapter!]!
    audience: TutorialAudience!
    portal: String
    playlist: String
    language: TutorialLanguage!
    pair_key: String
    status: TutorialStatus!
    sort_order: Int!
    duration_sec: Int!
    size_bytes: Float!
    "Times it was played."
    play_count: Int!
    "People who watched it: the number the member app shows."
    view_count: Int!
    "People who completed it, by watching it or by ticking it."
    completions: Int!
    like_count: Int!
    comment_count: Int!
    created_at: String!
    updated_at: String!
    "The signed-in person may edit, publish or delete it: a Learning manager only staff-only ones."
    editable: Boolean!
    "Everything needed to edit it."
    tutorial: Tutorial!
  }

  "What the library holds, over every recording the table could show (not just the page); seconds and bytes are of every recording."
  type LearningStorageTotals {
    recordings: Int!
    videos: Int!
    published: Int!
    drafts: Int!
    total_seconds: Int!
    total_bytes: Float!
  }

  type LearningVideoTablePage {
    rows: [LearningVideoRow!]!
    total: Int!
    page: Int!
    page_size: Int!
    totals: LearningStorageTotals!
  }

  "One playlist of a portal, with the signed-in person's own progress."
  type StaffLearningPlaylist {
    "The playlist's name; null for the videos filed under none."
    playlist: String
    "The playlist as it is written in a URL; 'unfiled' for the videos with none."
    slug: String!
    "Videos (a video in two languages counts once)."
    videos_total: Int!
    videos_completed: Int!
    "Videos played but not completed."
    videos_started: Int!
    total_seconds: Int!
    "The recording of the first video in play order."
    lead_id: ID!
  }

  "Where a video opens in the Learning console."
  type StaffLearningLink {
    portal: String!
    playlist: String
    slug: String!
    "The recording in the preferred language when there is one, else the one asked for."
    tutorial_id: ID!
  }

  "One colleague in the comparison. Only figures of videos both of you may watch; never skip or speed flags."
  type LearningColleagueRow {
    user_id: ID!
    name: String!
    "Shown to staff of the portal only."
    email: String
    roles: [String!]!
    "Videos completed out of the videos they may watch, 0 to 100 (a video in two languages counts once)."
    percent_complete: Float!
    videos_completed: Int!
    videos_total: Int!
    "Hours of video played in the days asked for."
    hours_watched: Float!
    "Study days in the days asked for."
    active_days: Int!
    streak_days: Int!
    last_active_at: String
    is_me: Boolean!
    "1 is best: by percent_complete, then hours_watched; the same figures share a rank."
    rank: Int!
  }

  type LearningColleaguePage {
    rows: [LearningColleagueRow!]!
    "Colleagues matching the search."
    total: Int!
    page: Int!
    page_size: Int!
    has_more: Boolean!
    "The signed-in person's own row, whatever the page or the search."
    me: LearningColleagueRow!
    my_rank: Int!
    "Everyone compared, the signed-in person included."
    team_size: Int!
    average_percent_complete: Float!
    median_percent_complete: Float!
  }

  extend type Query {
    "A portal's playlists in play order, with the videos, seconds and the signed-in person's progress of each. Staff of that portal only."
    staffLearningPlaylists(
      "A staff portal key: crm, finance, support, marketing, onboarding, admin or partners."
      portal: String!
      "The preferred language; English when left out."
      language: TutorialLanguage
    ): [StaffLearningPlaylist!]!
    "Where a video opens in the Learning console; null when it does not exist or the signed-in person may not watch it. Staff only."
    staffLearningLink(
      "Any recording of the video."
      tutorial_id: ID!
      "The preferred language; English when left out."
      language: TutorialLanguage
    ): StaffLearningLink
    "One recording as the video library shows it, for editing from a list or watch page; null when there is none the signed-in person can see. Same seats as learningVideosTable."
    learningVideo(tutorial_id: ID!): LearningVideoRow
    """
    The signed-in person's own learning: videos completed and in progress, hours
    watched, study streak, a minutes-per-day chart, progress per portal and
    playlist, what to continue and what they finished lately. Staff only.
    """
    myLearningDashboard(
      "How many days the chart covers: 7 to 90, 30 when left out."
      days: Int
      "The preferred language: each video's recording and each playlist's name are the ones in it, where there is one. English when left out."
      language: TutorialLanguage
    ): LearningDashboard!
    """
    Managers only (Super Admin, Learning manager). One person's learning over a
    period: did they study on which days, how long, did they skip ahead, play
    faster than 2x, keep the tab hidden or the sound off, tick videos by hand or
    finish them far quicker than they last. Gives plain facts and one sentence
    (verdict), never a score. Use it for questions like "did Asha study
    continuously yesterday?" (from = to = yesterday) or "did she skip ahead?".
    """
    learningUserReport(
      "The person's user id."
      user_id: ID!
      "First day, yyyy-MM-dd, read in the admin's time zone."
      from: String!
      "Last day, yyyy-MM-dd, on or after from and at most 366 days later."
      to: String!
      "Only this portal's videos: crm, finance, support, marketing, onboarding, admin or partners."
      portal: String
    ): LearningUserReport!
    """
    Compare with colleagues: the staff who may watch the same portal as you, each
    with the share of videos they completed, hours, study days, streak and when
    they were last active, ranked, with the team's average and median and your own
    row. Any staff member may ask for a portal they work in (all of theirs when
    portal is left out); members and partners are refused. Email is shown to that
    portal's staff only. No skip or speed figures: those stay with the managers.
    """
    learningColleagues(
      "Only the colleagues of this portal and its videos; left out, every portal you work in."
      portal: String
      "How many days back hours and study days count: 7 to 90, 30 when left out."
      days: Int
      "Matches the colleague's name or email."
      search: String
      page: Int
      "1 to 50; 20 when left out."
      page_size: Int
    ): LearningColleaguePage!
    """
    Managers only (Super Admin, Learning manager). The whole team's learning over
    a period, one row per staff member with the videos they completed, hours
    watched, study days, streak, when they were last active and any flags.
    """
    learningTeamOverview(
      "Only the staff who work in this portal, and only its videos."
      portal: String
      "First day, yyyy-MM-dd."
      from: String!
      "Last day, yyyy-MM-dd, at most 366 days after from."
      to: String!
      "Matches the person's name or email."
      search: String
      page: Int
      "1 to 100; 25 when left out."
      page_size: Int
    ): LearningTeamPage!
    """
    The video library: every recording, staff-only and member, draft and
    published, with its portal, playlist, language, pair key, length, size, plays,
    completions, likes and comments. For Learning managers, Support and Website
    seats; editable says which rows the signed-in person may change.
    """
    learningVideosTable(
      query: TableQueryInput
      "Only this portal's videos."
      portal: String
      "Only DRAFT or only PUBLISHED."
      status: TutorialStatus
    ): LearningVideoTablePage!
  }

  extend type Mutation {
    """
    The player's heartbeat. Records which part of a video was really played, how
    fast, with what skipped, and works out completion on the server (never taken
    from the client). Safe to send twice. The video must be published and
    watchable by the signed-in person.
    """
    reportLearningHeartbeat(input: LearningHeartbeatInput!): LearningHeartbeatResult!
    """
    Ticks a video as done by hand, or takes that tick back. A tick is marked
    manual_tick in the reports. A video completed by watching it cannot be
    un-completed.
    """
    setLearningCompleted(tutorial_id: ID!, completed: Boolean!): LearningMyProgress!
    "Publishes or unpublishes up to 500 recordings in one go; none changes unless the signed-in person may change every one. Returns how many changed."
    setLearningVideosStatus(ids: [ID!]!, status: TutorialStatus!): Int!
    "Puts the recordings of a portal's playlist in the order of ids (the first gets 0). Recordings of the playlist left out follow, in their old order."
    reorderLearningPlaylist("A portal key." portal: String!, "The playlist's name, as stored." playlist: String!, ids: [ID!]!): Boolean!
  }
`;
