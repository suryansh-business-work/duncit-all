export const tutorialTypeDefs = /* GraphQL */ `
  "The language a tutorial is spoken in."
  enum TutorialLanguage {
    en
    hi
  }

  enum TutorialStatus {
    DRAFT
    PUBLISHED
  }

  "Who may watch a tutorial."
  enum TutorialAudience {
    "Members: the app, mWeb and duncit.com/apps."
    PUBLIC
    "Duncit staff only, in the Learning console, for the staff of its portal."
    STAFF
  }

  "A jump point inside a video."
  type TutorialChapter {
    "Where it starts, in seconds from the beginning."
    start_sec: Int!
    title: String!
  }

  "A staff portal the signed-in person may watch the staff-only Learnings of."
  type StaffLearningPortal {
    "The portal key: crm, finance, support, marketing, onboarding, admin or partners."
    portal: String!
    "The console's name; the Learning console localises it by key when it can."
    label: String
    "Its published VIDEOS: the English and Hindi recordings of one video (same pair_key) count once."
    count: Int!
  }

  "A topic tutorials are grouped under, managed from the Support portal."
  type TutorialTopic {
    id: ID!
    key: String!
    label: String!
    sort_order: Int!
    is_active: Boolean!
    created_at: String!
    updated_at: String!
  }

  "The same recording spoken in another language, on the same timeline, so a player can change the language at the playhead."
  type TutorialAudioVersion {
    language: TutorialLanguage!
    video_url: String!
    duration_sec: Int!
  }

  "A short how-to video members watch from the app's Tutorials menu."
  type Tutorial {
    id: ID!
    title: String!
    description: String!
    topic: String!
    language: TutorialLanguage!
    video_url: String!
    thumbnail_url: String!
    duration_sec: Int!
    "The other languages it can be heard in; empty when it is only spoken in 'language'."
    audio_versions: [TutorialAudioVersion!]!
    status: TutorialStatus!
    sort_order: Int!
    "The duncit.com/apps ids (duncit, venue, host, club, brand, gig) it is listed under."
    apps: [String!]!
    "PUBLIC for members; STAFF for the Learning console only. A tutorial saved before the field reads PUBLIC."
    audience: TutorialAudience!
    "The staff portal key this tutorial is filed under in the Learning console (crm, finance, support, marketing, onboarding, admin, partners). Required for STAFF; a PUBLIC one has one only when it is also training for that portal's staff (the Partners videos)."
    portal: String
    "The playlist it is grouped under in the Learning console; null for none."
    playlist: String
    "Jump points inside the video, in order; empty when it has none."
    chapters: [TutorialChapter!]!
    like_count: Int!
    comment_count: Int!
    "Unique members who watched it."
    view_count: Int!
    "Members who started it, counted once a day each."
    play_count: Int!
    "Members who shared it, counted once a day each."
    share_count: Int!
    "Members who downloaded it, counted once a day each."
    download_count: Int!
    "Members who have it saved now."
    save_count: Int!
    "Members whose answer to 'was this helpful?' is yes."
    helpful_count: Int!
    "Members whose answer to 'was this helpful?' is no."
    not_helpful_count: Int!
    "The signed-in member liked it (always false on the Support table)."
    liked_by_me: Boolean!
    "The signed-in member has watched it (always false on the Support table)."
    watched_by_me: Boolean!
    "The signed-in member saved it (always false on the Support table)."
    saved_by_me: Boolean!
    "The signed-in member's 'was this helpful?' answer; null when they gave none."
    helpful_by_me: Boolean
    created_at: String!
    updated_at: String!
  }

  type TutorialPage {
    rows: [Tutorial!]!
    total: Int!
    page: Int!
    page_size: Int!
    has_more: Boolean!
  }

  type TutorialComment {
    id: ID!
    tutorial_id: ID!
    author_id: ID!
    author: User
    text: String!
    "The signed-in member wrote it, so may delete it."
    is_mine: Boolean!
    created_at: String!
  }

  type TutorialCommentPage {
    rows: [TutorialComment!]!
    total: Int!
    page: Int!
    page_size: Int!
    has_more: Boolean!
  }

  type TutorialLikeResult {
    tutorial_id: ID!
    liked: Boolean!
    like_count: Int!
  }

  type TutorialSaveResult {
    tutorial_id: ID!
    saved: Boolean!
    save_count: Int!
  }

  type TutorialRatingResult {
    tutorial_id: ID!
    "The member's answer now; null when they took it back."
    helpful: Boolean
    helpful_count: Int!
    not_helpful_count: Int!
  }

  type TutorialActivityResult {
    tutorial_id: ID!
    "The tutorial's total after this call."
    count: Int!
  }

  type TutorialDownload {
    tutorial_id: ID!
    "Saves the stored file instead of playing it."
    url: String!
    file_name: String!
  }

  "The actions the apps offer on a tutorial — Support's switches, for members."
  type TutorialOptions {
    allow_comments: Boolean!
    allow_share: Boolean!
    allow_download: Boolean!
    allow_save: Boolean!
    allow_rating: Boolean!
    allow_report: Boolean!
    "Members may open a video's numbers."
    show_insights: Boolean!
  }

  "Support > Learnings > Settings: storage, validations and member actions."
  type TutorialSettings {
    "AUTO: ImageKit up to its 20 MB ceiling, the VPS above it. VPS or IMAGEKIT: always there."
    video_storage: UploadStorage!
    max_video_mb: Int!
    "The cap that really applies: max_video_mb, or ImageKit's ceiling when the videos are kept there."
    effective_max_video_mb: Int!
    allowed_video_formats: [String!]!
    min_duration_sec: Int!
    max_duration_sec: Int!
    require_vertical: Boolean!
    require_thumbnail: Boolean!
    require_description: Boolean!
    allow_comments: Boolean!
    allow_share: Boolean!
    allow_download: Boolean!
    allow_save: Boolean!
    allow_rating: Boolean!
    allow_report: Boolean!
    show_insights: Boolean!
    updated_at: String!
  }

  input TutorialSettingsInput {
    video_storage: UploadStorage!
    "1 to 300."
    max_video_mb: Int!
    "Any of mp4, mov, webm, m4v; at least one."
    allowed_video_formats: [String!]!
    "0 to 900, and not more than max_duration_sec."
    min_duration_sec: Int!
    "1 to 900."
    max_duration_sec: Int!
    require_vertical: Boolean!
    require_thumbnail: Boolean!
    require_description: Boolean!
    allow_comments: Boolean!
    allow_share: Boolean!
    allow_download: Boolean!
    allow_save: Boolean!
    allow_rating: Boolean!
    allow_report: Boolean!
    show_insights: Boolean!
  }

  "One day of a Learnings report."
  type TutorialInsightDay {
    "yyyy-MM-dd in the app timezone."
    date: String!
    plays: Int!
    views: Int!
    likes: Int!
    comments: Int!
    saves: Int!
    shares: Int!
    downloads: Int!
    helpful: Int!
    not_helpful: Int!
  }

  "One video's figures over the range."
  type TutorialInsightRow {
    tutorial_id: ID!
    title: String!
    thumbnail_url: String!
    status: TutorialStatus!
    "PUBLIC for members, STAFF for the Learning console."
    audience: TutorialAudience!
    "The staff portal key of a STAFF video; null for PUBLIC."
    portal: String
    plays: Int!
    views: Int!
    likes: Int!
    comments: Int!
    saves: Int!
    shares: Int!
    downloads: Int!
    helpful: Int!
    not_helpful: Int!
  }

  type TutorialInsightGroup {
    key: String!
    label: String!
    views: Int!
    plays: Int!
  }

  "What members did with Learnings over a range of days, all videos or one."
  type TutorialInsights {
    from: String!
    to: String!
    total_tutorials: Int!
    published_tutorials: Int!
    "Members who started a video, counted once a day per video."
    plays: Int!
    "Members who watched a video (played it through or marked it watched)."
    views: Int!
    "Views that were played through."
    completed_views: Int!
    "Distinct members who watched at least one video in the range."
    unique_viewers: Int!
    likes: Int!
    comments: Int!
    saves: Int!
    shares: Int!
    downloads: Int!
    helpful: Int!
    not_helpful: Int!
    "Clicks on the tracked links members shared."
    link_clicks: Int!
    "Completed views out of plays, as a percentage."
    completion_rate: Float!
    "Yes answers out of all 'was this helpful?' answers, as a percentage."
    helpful_rate: Float!
    daily: [TutorialInsightDay!]!
    "Most watched first."
    top_tutorials: [TutorialInsightRow!]!
    by_topic: [TutorialInsightGroup!]!
    by_language: [TutorialInsightGroup!]!
  }

  type TutorialWatchResult {
    tutorial_id: ID!
    watched: Boolean!
    view_count: Int!
  }

  type TutorialViewStat {
    tutorial_id: ID!
    title: String!
    view_count: Int!
    like_count: Int!
    comment_count: Int!
  }

  "Support dashboard totals for Tutorials."
  type TutorialStats {
    total_tutorials: Int!
    published_tutorials: Int!
    "Sum of every tutorial's unique viewers."
    total_views: Int!
    "Distinct members who watched at least one tutorial."
    unique_viewers: Int!
    total_likes: Int!
    total_comments: Int!
    "Most-watched tutorials, highest first."
    top_tutorials: [TutorialViewStat!]!
  }

  "Server-side table page for the shared table engine (tutorialsTable)."
  type TutorialTablePage {
    rows: [Tutorial!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Server-side table page for the shared table engine (tutorialTopicsTable)."
  type TutorialTopicTablePage {
    rows: [TutorialTopic!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input TutorialAudioVersionInput {
    "Not the tutorial's own language, and each language once."
    language: TutorialLanguage!
    "https link of the same recording spoken in this language, under the same rules as video_url."
    video_url: String!
    "Within 2 seconds of the tutorial's own length."
    duration_sec: Int
  }

  input TutorialChapterInput {
    "0 to the video's length (exclusive), in seconds; each chapter after the one before."
    start_sec: Int!
    "Up to 120 characters."
    title: String!
  }

  input TutorialInput {
    title: String!
    description: String
    topic: String!
    language: TutorialLanguage!
    video_url: String!
    thumbnail_url: String
    duration_sec: Int
    status: TutorialStatus
    sort_order: Int
    "duncit.com/apps ids to list it under; left out, an edit keeps the stored ones."
    apps: [String!]
    "The same video spoken in other languages; left out, an edit keeps the stored ones, [] removes them."
    audio_versions: [TutorialAudioVersionInput!]
    "PUBLIC or STAFF; left out, an edit keeps the stored one and a new tutorial is PUBLIC. The Learning console's seat may only send STAFF."
    audience: TutorialAudience
    "Required with STAFF; optional for PUBLIC, whose video is then also listed in the Learning console under that portal: crm, finance, support, marketing, onboarding, admin or partners. Left out, an edit keeps the stored one; '' removes it."
    portal: String
    "Up to 120 characters; left out, an edit keeps the stored one, '' removes it."
    playlist: String
    "At most 30, in order, each starting before the video ends; left out, an edit keeps the stored ones, [] removes them."
    chapters: [TutorialChapterInput!]
  }

  input TutorialTopicInput {
    key: String!
    label: String!
    sort_order: Int
    is_active: Boolean
  }

  extend type Query {
    """
    Published tutorials for the signed-in member, with their own like, save,
    rating and watched flags. "saved" and "unwatched" narrow to the member's own;
    "focus" puts the tutorial a shared link names first on page 1.
    """
    tutorials(
      search: String
      topic: String
      "Only the ones listed under this duncit.com/apps id."
      app: String
      language: TutorialLanguage
      saved: Boolean
      unwatched: Boolean
      focus: ID
      page: Int
      page_size: Int
      "true: one row per video. The English and Hindi recordings of a video share a pair_key and count as one; the one in 'language' (English when left out) is returned, with view_count, like_count and comment_count of both recordings added together. false (the default): every recording, as before."
      unique: Boolean
    ): TutorialPage!
    "Which actions the apps offer members on a tutorial."
    tutorialOptions: TutorialOptions!
    "Support > Learnings > Settings."
    tutorialSettings: TutorialSettings!
    "Views, plays, likes, comments, saves, shares, downloads, ratings and tracked link clicks from one day to another (yyyy-MM-dd, both included), for every video or one."
    tutorialInsights(from: String!, to: String!, tutorial_id: ID): TutorialInsights!
    "Active topics (Support staff may ask for inactive ones too)."
    tutorialTopics(include_inactive: Boolean): [TutorialTopic!]!
    """
    A published tutorial's comments, newest first unless sort says otherwise. No sign-in needed for a member
    video; a staff-only one needs the staff of its portal. parent_id left out: the top-level comments;
    given: the replies of that comment. is_mine is false for a visitor.
    """
    tutorialComments(tutorial_id: ID!, parent_id: ID, sort: TutorialCommentSort, page: Int, page_size: Int): TutorialCommentPage!
    "Server-side table page (search/filter/sort/paginate) over every tutorial."
    tutorialsTable(query: TableQueryInput): TutorialTablePage!
    "Server-side table page over tutorial topics."
    tutorialTopicsTable(query: TableQueryInput): TutorialTopicTablePage!
    tutorialStats: TutorialStats!
    """
    The Learning console: published staff-only tutorials of the portals the
    signed-in staff member works in (one portal, or all of them when portal is
    left out), by portal, playlist and curated order, with their own flags.
    Refused for anyone who is not Duncit staff, and for a portal they do not work in.
    """
    staffLearnings(
      "A staff portal key: crm, finance, support, marketing, onboarding, admin or partners."
      portal: String
      "Matches the title, description or playlist."
      search: String
      page: Int
      "1 to 100; 20 when left out."
      page_size: Int
      "Only the videos of the playlist with this URL slug (see staffLearningPlaylists); 'unfiled' for those with none."
      playlist_slug: String
      "true: one row per video. The English and Hindi recordings of a video share a pair_key and count as one; the one in 'language' is returned, else the other, with view_count, like_count and comment_count of both recordings added together. false (the default): every recording, as before."
      unique: Boolean
      "The language 'unique' prefers; English when left out."
      language: TutorialLanguage
    ): TutorialPage!
    "The staff portals the signed-in staff member may watch, each with its published staff-only tutorials counted."
    staffLearningPortals: [StaffLearningPortal!]!
  }

  extend type Mutation {
    createTutorial(input: TutorialInput!): Tutorial!
    updateTutorial(tutorial_id: ID!, input: TutorialInput!): Tutorial!
    "Publish or unpublish a tutorial without touching anything else."
    setTutorialStatus(tutorial_id: ID!, status: TutorialStatus!): Tutorial!
    updateTutorialSettings(input: TutorialSettingsInput!): TutorialSettings!
    deleteTutorial(tutorial_id: ID!): Boolean!
    createTutorialTopic(input: TutorialTopicInput!): TutorialTopic!
    updateTutorialTopic(topic_id: ID!, input: TutorialTopicInput!): TutorialTopic!
    deleteTutorialTopic(topic_id: ID!): Boolean!
    toggleTutorialLike(tutorial_id: ID!): TutorialLikeResult!
    "A comment (1 to 1000 characters, plain text), or a reply when parent_id names the comment it answers."
    addTutorialComment(tutorial_id: ID!, text: String!, parent_id: ID): TutorialComment!
    "The author takes their own comment down: gone, or shown as removed when it has replies. False when none of theirs was on show."
    deleteMyTutorialComment(comment_id: ID!): Boolean!
    """
    Idempotent: the first call per member counts one view; later calls change
    nothing. "manual" marks it watched from the menu, without a play-through.
    """
    markTutorialWatched(tutorial_id: ID!, manual: Boolean): TutorialWatchResult!
    toggleTutorialSave(tutorial_id: ID!): TutorialSaveResult!
    "Was this helpful? true, false, or null to take the answer back."
    rateTutorial(tutorial_id: ID!, helpful: Boolean): TutorialRatingResult!
    "The video started playing. Counted once a day per member."
    recordTutorialPlay(tutorial_id: ID!): TutorialActivityResult!
    "The member shared the video. Counted once a day per member."
    recordTutorialShare(tutorial_id: ID!): TutorialActivityResult!
    """
    The link that saves the video; a published video's download is counted once a
    day per member. Whoever may write the video saves it at any time, a draft
    included. For anyone else it is refused with NOT_FOUND (not published, or not
    theirs to watch) or DOWNLOADS_OFF (Support has switched downloads off).
    FILE_NOT_DOWNLOADABLE: the stored link is not a file that can be saved.
    """
    downloadTutorial(tutorial_id: ID!): TutorialDownload!
  }
`;
