import gql from 'graphql-tag';

export const reelTypeDefs = gql`
  enum ReelAssetKind {
    VIDEO
    IMAGE
    AUDIO
  }

  enum ReelAssetSource {
    "Footage read from the project's Google Drive folder."
    DRIVE
    "A picture or clip from the media store — attached in the chat or picked from the library."
    UPLOAD
    "A stock library file with its licence line: a Pexels photo or video kept by its CDN address, or a Pixabay photo or video or a Jamendo track copied into the media store."
    STOCK
    "Made here: a voiceover, or a clip rendered on a staff GPU by Video Generation."
    GENERATED
  }

  "The stock libraries Reel Studio searches. Pexels and Pixabay have photos and videos; Jamendo has music."
  enum ReelStockProvider {
    PEXELS
    PIXABAY
    JAMENDO
  }

  "A part of the Reel Studio screen that can be resized, popped out into its own window or closed."
  enum ReelStudioPaneId {
    "Footage, stock, music, uploads and voice — the left pane."
    SOURCES
    "The player — the middle pane."
    PREVIEW
    "Chat, Create and Edit — the right pane."
    SIDE
    "The timeline along the bottom."
    TIMELINE
  }

  enum ReelStudioPaneMode {
    DOCKED
    POPPED
    CLOSED
  }

  enum ReelDriveEntryKind {
    FOLDER
    VIDEO
    IMAGE
    AUDIO
  }

  enum ReelMessageRole {
    USER
    ASSISTANT
  }

  enum ReelFit {
    "Fill the frame, cropping the edges."
    COVER
    "Show everything, letterboxed on the scene's background."
    CONTAIN
  }

  enum ReelMotion {
    NONE
    ZOOM_IN
    ZOOM_OUT
    PAN_LEFT
    PAN_RIGHT
  }

  enum ReelTransition {
    NONE
    FADE
    SLIDE
    WIPE
  }

  enum ReelTextPosition {
    TOP
    CENTER
    BOTTOM
  }

  enum ReelTextStyle {
    TITLE
    SUBTITLE
    CAPTION
  }

  enum ReelTextAnimation {
    NONE
    FADE
    POP
    SLIDE_UP
    TYPEWRITER
  }

  enum ReelCorner {
    TOP_LEFT
    TOP_RIGHT
    BOTTOM_LEFT
    BOTTOM_RIGHT
    CENTER
  }

  "The frame: 1080x1920, 1080x1080 or 1920x1080."
  enum ReelAspect {
    PORTRAIT
    SQUARE
    LANDSCAPE
  }

  "How a logo arrives: at once, fading in, popping in, or sliding in."
  enum ReelLogoAnimation {
    NONE
    FADE
    POP
    SLIDE
  }

  enum ReelSide {
    LEFT
    RIGHT
  }

  "How CAPTION texts are drawn: words alone, on a pill, or lit word by word."
  enum ReelCaptionStyle {
    PLAIN
    BOX
    HIGHLIGHT
  }

  "One clip, picture or sound file a reel can use."
  type ReelAsset {
    id: ID!
    kind: ReelAssetKind!
    source: ReelAssetSource!
    name: String!
    mime_type: String!
    "DRIVE: the Drive file this is, so the folder browser can tell what the reel already holds. Empty for the rest."
    drive_file_id: String!
    "Where the player reads it from. For Drive footage this is a signed link that expires — refetch the project rather than storing it."
    url: String!
    "A preview frame; empty for a sound file."
    thumbnail_url: String!
    "0 when Drive has not finished measuring the file, or nobody has."
    duration_ms: Int!
    width: Int!
    height: Int!
    size_bytes: Float!
    "STOCK: the library's licence line; empty for Drive, an upload or generated sound."
    licence: String!
    "STOCK: the credit the library asks for, e.g. 'Photo by X on Pexels'."
    attribution: String!
    "STOCK: the library's own id for it."
    provider_id: String!
  }

  "Words on top of a scene. Times are milliseconds from the start of that scene."
  type ReelText {
    id: ID!
    text: String!
    position: ReelTextPosition!
    style: ReelTextStyle!
    animation: ReelTextAnimation!
    start_ms: Int!
    "0 = stays until the scene ends."
    duration_ms: Int!
    color: String!
    "The colour of a pill behind the words; empty for none."
    background: String!
  }

  "A picture on top of a scene — a logo or a sticker."
  type ReelOverlay {
    id: ID!
    asset_id: ID!
    corner: ReelCorner!
    "Width as a share of the frame, 5-100."
    width_pct: Int!
    opacity: Float!
    start_ms: Int!
    "0 = stays until the scene ends."
    duration_ms: Int!
  }

  type ReelScene {
    id: ID!
    "Empty for a colour card — a scene that is only its background and text."
    asset_id: String!
    duration_ms: Int!
    "VIDEO: where in the clip the scene starts."
    trim_start_ms: Int!
    volume: Float!
    playback_rate: Float!
    fit: ReelFit!
    motion: ReelMotion!
    "How this scene arrives from the one before it."
    transition: ReelTransition!
    "How long the two scenes overlap; 0 for a cut. Saved with a transition it is kept, up to 500 and half the shorter scene; 0 or left out, it becomes 500."
    transition_ms: Int!
    background: String!
    texts: [ReelText!]!
    overlays: [ReelOverlay!]!
  }

  "A sound file played under the whole reel."
  type ReelMusic {
    asset_id: ID!
    volume: Float!
    trim_start_ms: Int!
  }

  "A spoken track played under the whole reel, from its start."
  type ReelVoiceover {
    asset_id: ID!
    volume: Float!
  }

  "The brand mark on every scene."
  type ReelBrand {
    "An IMAGE asset of the project; empty for no watermark."
    watermark_asset_id: String!
    watermark_corner: ReelCorner!
    "Width as a share of the frame, 5-50."
    watermark_width_pct: Float!
    "#RRGGBB for pills and highlights; empty for none."
    primary_color: String!
    "How the watermark arrives on the first frames."
    watermark_animation: ReelLogoAnimation!
  }

  "A name strip over the footage. Times are milliseconds from the start of the reel."
  type ReelLowerThird {
    id: ID!
    title: String!
    subtitle: String!
    side: ReelSide!
    start_ms: Int!
    duration_ms: Int!
  }

  "The closing card, after the last scene."
  type ReelEndCard {
    headline: String!
    "The words on the button drawn on the card; empty for no button. The button in a video cannot be pressed: the watch page has a real one."
    button_label: String!
    "The address under the button, as it should be read; empty for none."
    link_text: String!
    duration_ms: Int!
    background: String!
    color: String!
    "An IMAGE asset of the project; empty for no logo."
    logo_asset_id: String!
    logo_animation: ReelLogoAnimation!
  }

  type ReelCaptions {
    style: ReelCaptionStyle!
  }

  """
  The reel's edit, as data. The portal draws exactly this with Remotion; the
  server sanitizes it on every write and every read, so each field is always
  present and always in range.
  """
  type ReelSpec {
    fps: Int!
    "Always the frame of aspect."
    width: Int!
    height: Int!
    aspect: ReelAspect!
    background: String!
    scenes: [ReelScene!]!
    music: ReelMusic
    voiceover: ReelVoiceover
    brand: ReelBrand!
    captions: ReelCaptions!
    lower_thirds: [ReelLowerThird!]!
    "Null for a reel that ends on its last scene."
    end_card: ReelEndCard
  }

  type ReelMessage {
    id: ID!
    role: ReelMessageRole!
    text: String!
    "USER: the pictures attached to this message."
    asset_ids: [ID!]!
    "ASSISTANT: true when this reply produced an edit that can be put back."
    restorable: Boolean!
    "ASSISTANT: true when the editor could not be reached or read."
    failed: Boolean!
    "ASSISTANT, failed: the Tech portal page where the missing AI key is added, when a missing key is why; null otherwise."
    fix_url: String
    at: String!
  }

  "One pane of the studio as its owner left it. Sizes are CSS pixels."
  type ReelStudioPane {
    id: ReelStudioPaneId!
    mode: ReelStudioPaneMode!
    "DOCKED: the pane's width, or the timeline's height."
    size: Int!
    "POPPED: where the window floats and how big it is."
    x: Int!
    y: Int!
    width: Int!
    height: Int!
  }

  "The signed-in person's saved Reel Studio arrangement."
  type ReelStudioLayout {
    panes: [ReelStudioPane!]!
    updated_at: String
  }

  input ReelStudioPaneInput {
    id: ReelStudioPaneId!
    mode: ReelStudioPaneMode!
    size: Int!
    x: Int!
    y: Int!
    width: Int!
    height: Int!
  }

  "The words that go with the reel on one network, written within that network's ceiling."
  type ReelVariant {
    platform: SocialPlatform!
    caption: String!
    hashtags: [String!]!
    title: String!
  }

  "One line of the last validation."
  type ReelCheck {
    name: String!
    pass: Boolean!
    detail: String!
  }

  "A network the reel was posted to from the composer."
  type ReelPostLink {
    post_id: ID!
    platform: SocialPlatform!
    permalink: String!
    published_at: String
  }

  "A reel: its Drive folder, its footage, the conversation and the edit."
  type ReelProject {
    id: ID!
    name: String!
    drive_url: String!
    drive_folder_id: String!
    assets: [ReelAsset!]!
    spec: ReelSpec!
    "How long the reel plays."
    duration_ms: Int!
    messages: [ReelMessage!]!
    "The caption, hashtags and title written per network; empty until generated."
    variants: [ReelVariant!]!
    "Where in the reel the cover frame is taken; null for the first frame."
    cover_at_ms: Int
    "The last validation, check by check; empty until validated."
    checks: [ReelCheck!]!
    "Every network a post carrying this reel reached."
    posts: [ReelPostLink!]!
    created_by: String!
    created_at: String
    updated_at: String
  }

  "A reel as the list shows it — without its conversation."
  type ReelProjectSummary {
    id: ID!
    name: String!
    drive_url: String!
    asset_count: Int!
    scene_count: Int!
    duration_ms: Int!
    "The frame the list shows: the footage under the chosen cover moment, else the first scene with footage, else empty."
    cover_url: String!
    "Null until the reel has been validated; then true when every check passed."
    last_check_pass: Boolean
    "How many networks a post carrying this reel reached."
    posts_count: Int!
    "Views summed from the synced posts; a network not synced yet counts 0."
    views: Int!
    created_by: String!
    created_at: String
    updated_at: String
  }

  "Whether the server can read Google Drive, and as whom."
  type ReelDriveStatus {
    configured: Boolean!
    "The service account in Tech › Environment; '' when none is set. Drive is read as it only while source is SERVICE_ACCOUNT."
    service_account_email: String!
    "OAUTH: Drive is read as the default connected Google account, which reaches everything that person can open. SERVICE_ACCOUNT: as the service account, which reaches only what is shared with it."
    source: GoogleDriveIdentitySource!
    "The address Drive is read as right now: the connected account's, or the service account's. A folder must be open to this address."
    account_email: String!
  }

  type ReelDriveEntry {
    id: ID!
    name: String!
    mime_type: String!
    kind: ReelDriveEntryKind!
    size_bytes: Float!
    duration_ms: Int!
    width: Int!
    height: Int!
    "A signed preview link; empty for a folder or a sound file."
    thumbnail_url: String!
  }

  type ReelDriveFolder {
    id: ID!
    name: String!
    entries: [ReelDriveEntry!]!
    "True when the folder holds more than is listed."
    truncated: Boolean!
  }

  "One stock photo, video or track as the library lists it."
  type ReelMediaItem {
    id: ID!
    kind: ReelAssetKind!
    "The file the reel would use, on the library's CDN."
    url: String!
    "A small picture for the picker."
    preview_url: String!
    width: Int!
    height: Int!
    "0 for a photo."
    duration_ms: Int!
    licence: String!
    attribution: String!
    provider_id: String!
    "The library that listed it; pass it back with the pick."
    provider: ReelStockProvider!
  }

  type ReelMediaPage {
    items: [ReelMediaItem!]!
    has_more: Boolean!
  }

  "A concept for a reel, as Create with AI suggests it."
  type ReelConcept {
    id: ID!
    title: String!
    "The first line on screen or spoken."
    hook: String!
    "The one idea the reel carries and the shots it needs."
    angle: String!
    "Who it is for and why they would share it."
    why: String!
  }

  type ReelIdeas {
    "The marketing run that recorded the call and its cost."
    run_id: ID!
    concepts: [ReelConcept!]!
  }

  "One scene of a script: the line on screen, the shot, how long, and the words a stock search would use for it."
  type ReelScriptScene {
    text: String!
    shot: String!
    duration_ms: Int!
    asset_query: String!
  }

  type ReelScript {
    run_id: ID!
    "Alternative opening lines; the first is the writer's pick."
    hooks: [String!]!
    scenes: [ReelScriptScene!]!
    "The closing line."
    cta: String!
  }

  type ReelRecommendation {
    title: String!
    why: String!
    "The figures it rests on."
    evidence: String!
  }

  type ReelRecommendations {
    run_id: ID!
    recommendations: [ReelRecommendation!]!
  }

  "How the reel did on one network — the synced post's numbers, or zeros until the next sync reads them."
  type ReelAnalyticsPost {
    platform: SocialPlatform!
    permalink: String!
    published_at: String
    views: Int!
    likes: Int!
    comments: Int!
    shares: Int!
    engagement: Int!
  }

  type ReelAnalytics {
    posts: [ReelAnalyticsPost!]!
    views: Int!
    likes: Int!
    comments: Int!
    shares: Int!
    engagement: Int!
  }

  input ReelProjectInput {
    name: String!
    "A Google Drive folder link, or empty for a reel built only from uploads."
    drive_url: String
  }

  "A picture or clip already uploaded to the media store."
  input ReelUploadInput {
    url: String!
    name: String!
    width: Int
    height: Int
    size_bytes: Float
  }

  "A stock photo or video as reelMediaSearch listed it, with its licence."
  input ReelStockAssetInput {
    provider_id: String!
    kind: ReelAssetKind!
    "On the library's CDN."
    url: String!
    preview_url: String
    name: String!
    width: Int
    height: Int
    duration_ms: Int
    licence: String!
    attribution: String!
    "The library reelMediaSearch named; PEXELS when absent. Pixabay and Jamendo picks are copied into the media store."
    provider: ReelStockProvider
  }

  input ReelMessageInput {
    project_id: ID!
    text: String!
    uploads: [ReelUploadInput!]
    "The model that answers this turn, exactly as aiChatModelProviders lists it; the Reel Studio prompt's model when empty."
    model: String
    "The effort for that model, one aiChatModelProviders lists for it; the model's own when empty."
    effort: String
  }

  input ReelConceptInput {
    title: String!
    hook: String!
    angle: String!
  }

  input ReelScriptSceneInput {
    text: String!
    shot: String!
    duration_ms: Int!
    asset_query: String!
  }

  input ReelScriptInput {
    hooks: [String!]!
    scenes: [ReelScriptSceneInput!]!
    cta: String!
  }

  "Where an export was rendered: in the studio's browser tab, or on a cloud runner."
  enum ReelExportEngine {
    BROWSER
    CLOUD
  }

  enum ReelExportStatus {
    QUEUED
    RENDERING
    UPLOADING
    READY
    FAILED
    CANCELLED
  }

  """
  One export of a reel. Kept from the first frame, so a failed export stays on
  the list with its reason. A READY export carries a download link to the file
  on the server, which works without signing in.
  """
  type ReelExport {
    id: ID!
    project_id: ID!
    "The reel's name when it was exported."
    project_name: String!
    engine: ReelExportEngine!
    status: ReelExportStatus!
    "The name the file downloads under."
    file_name: String!
    "mp4, webm, mkv, mov, mp3 or wav."
    container: String!
    mime_type: String!
    "h264, h265, vp9, vp8 or av1; empty for a sound-only file."
    video_codec: String!
    width: Int!
    height: Int!
    fps: Int!
    duration_ms: Int!
    "Resolution multiplier of the reel's own frame."
    scale: Float!
    muted: Boolean!
    "Bytes stored on the server once READY."
    size_bytes: Float!
    "0 to 1 while a cloud render runs."
    progress: Float!
    "Why it failed or stopped."
    error: String
    "Email of whoever started it."
    requested_by: String!
    "CLOUD only: the GitHub Actions run that rendered it."
    run_url: String
    "READY only: where the file downloads from."
    download_url: String
    created_at: String
    updated_at: String
    completed_at: String
  }

  "Where the studio's browser tab posts the rendered file: upload_url with this one-time ticket."
  type ReelExportUploadTarget {
    export: ReelExport!
    upload_url: String!
    ticket: String!
  }

  input ReelExportStartInput {
    project_id: ID!
    file_name: String
    container: String!
    video_codec: String
    width: Int!
    height: Int!
    fps: Int!
    duration_ms: Int!
    scale: Float
    muted: Boolean
  }

  "Options for a cloud render. It is always an H.264 MP4, the file every network accepts."
  input ReelCloudExportInput {
    "Leave the sound out."
    muted: Boolean
    "Resolution multiplier of the reel's own frame, 0.25 to 2; 1 when not given."
    scale: Float
  }

  extend type Query {
    reelProjects: [ReelProjectSummary!]!
    reelProject(id: ID!): ReelProject
    reelDriveStatus: ReelDriveStatus!
    "The videos, pictures, sound files and sub-folders of a Drive folder. folder is a link or a folder id."
    reelDriveFolder(folder: String!): ReelDriveFolder!
    """
    Stock for a reel: photos or videos from Pexels (the default) or Pixabay, or
    music (kind AUDIO) from Jamendo — only tracks a marketing reel may use.
    Portrait unless another orientation is asked for. Pages start at 1.
    """
    reelMediaSearch(query: String!, kind: ReelAssetKind!, orientation: ReelAspect, page: Int, provider: ReelStockProvider): ReelMediaPage!
    "The signed-in person's saved Reel Studio arrangement, or null when they have never saved one."
    myReelStudioLayout: ReelStudioLayout
    """
    Check a reel against the networks it is going to: length within each
    network's reel limit, a portrait frame where the network wants one, sound,
    on-screen text within the limits, a hook in the first scene, and the brand
    watermark. The result is also kept on the project as its checks.
    """
    validateReel(project_id: ID!, platforms: [SocialPlatform!]!): [ReelCheck!]!
    "How the reel did everywhere it was posted from the composer, summed."
    reelAnalytics(project_id: ID!): ReelAnalytics!
    "Every export of a reel, newest first (at most 50), with the download link of each finished one."
    reelExports(project_id: ID!): [ReelExport!]!
    "One export, to follow a render until it is READY and read its download_url."
    reelExport(id: ID!): ReelExport
  }

  extend type Mutation {
    createReelProject(input: ReelProjectInput!): ReelProject!
    updateReelProject(id: ID!, input: ReelProjectInput!): ReelProject!
    deleteReelProject(id: ID!): Boolean!
    "Add Drive files to a reel's footage. Files it already holds are skipped."
    addReelDriveAssets(project_id: ID!, file_ids: [ID!]!): ReelProject!
    "Add stock photos, videos or music as the library listed them. Items the reel already holds are skipped; at most 6 Pixabay or Jamendo files at a time, as each is copied into the media store."
    addReelStockAssets(project_id: ID!, items: [ReelStockAssetInput!]!): ReelProject!
    "Save how the signed-in person has Reel Studio arranged, replacing what they saved before."
    saveReelStudioLayout(panes: [ReelStudioPaneInput!]!): ReelStudioLayout!
    "Forget the signed-in person's Reel Studio arrangement so the default view returns. True whether or not one was saved."
    resetReelStudioLayout: Boolean!
    "Add pictures, clips or sound files from the media store; the kind is read off the address."
    addReelUploadAssets(project_id: ID!, uploads: [ReelUploadInput!]!): ReelProject!
    "Remove footage from a reel. Scenes that used it are dropped from the edit."
    removeReelAsset(project_id: ID!, asset_id: ID!): ReelProject!
    """
    One chat turn: the request (and any attached pictures) goes to the editor, and the reel comes back as it now stands.
    Runs on Reel Studio's own AI key, billed to Duncit. From an AI chat, first ask the person whether to use Reel
    Studio's key or the chat's own subscription; for the second, write the edit yourself and save it with saveReelSpec.
    """
    sendReelMessage(input: ReelMessageInput!): ReelProject!
    "Put back the edit an earlier reply produced."
    restoreReelVersion(project_id: ID!, message_id: ID!): ReelProject!
    """
    Save an edit made by hand on the timeline. spec_json is the whole ReelSpec as
    JSON; it is sanitized against the project's footage exactly as the editor's
    answers are, and the reel comes back as it now stands. This is also how an AI
    chat builds a reel on its own subscription: read the reel with reelProject,
    write the whole spec, and save it here — no Reel Studio AI call is made.
    """
    saveReelSpec(project_id: ID!, spec_json: String!): ReelProject!
    "Concepts for a reel from a brief (1-10, five when not given). One marketing run, its cost on it."
    generateReelIdeas(project_id: ID!, brief: String!, count: Int): ReelIdeas!
    "A scene-by-scene script for a chosen concept, for a reel of length_s seconds."
    generateReelScript(project_id: ID!, concept: ReelConceptInput!, length_s: Int!, tone: String): ReelScript!
    """
    Lay a script on the timeline, one scene per script scene: footage whose name
    matches the scene's asset_query, else — with auto_media — the first portrait
    stock result for it (added as a STOCK asset), else a colour card with the
    line as its title. Saved like a chat edit, so it can be put back.
    """
    applyReelStoryboard(project_id: ID!, script: ReelScriptInput!, auto_media: Boolean): ReelProject!
    "Speak text with Sarvam, keep it as a GENERATED sound asset, and play it under the reel."
    generateReelVoiceover(project_id: ID!, text: String!, voice: String, language: String): ReelProject!
    "Transcribe a sound or video asset with timing and lay the lines as CAPTION texts on the scenes that play it."
    generateReelSubtitles(project_id: ID!, asset_id: ID!, language: String): ReelProject!
    "Write the caption, hashtags and title for each network, within its ceiling; kept on the project."
    generateReelVariants(project_id: ID!, platforms: [SocialPlatform!]!): ReelProject!
    "Pick the frame the cover is taken from, in milliseconds from the start."
    setReelCover(project_id: ID!, at_ms: Int!): ReelProject!
    "What to make next, from this reel's numbers and the account's recent posts."
    recommendNextReel(project_id: ID!): ReelRecommendations!
    """
    Render the reel to an H.264 MP4 on a cloud runner (GitHub Actions) and keep the file on the server. This is how
    to export without a browser, and what an AI chat uses. It answers at once with the QUEUED export; read it with
    reelExport until it is READY (usually a few minutes), then give the person its download_url. One cloud render
    per reel at a time.
    """
    requestReelExport(project_id: ID!, input: ReelCloudExportInput): ReelExport!
    "Stop an export that is still going. A cloud render's runner then finds it gone."
    cancelReelExport(id: ID!): ReelExport!
    "Delete an export and its file on the server. Its download link stops working."
    deleteReelExport(id: ID!): Boolean!
    "Reel Studio's browser tab: an export has started rendering."
    startReelExport(input: ReelExportStartInput!): ReelExport!
    "Reel Studio's browser tab: where to upload the rendered file, size_bytes long."
    prepareReelExportUpload(id: ID!, size_bytes: Float!): ReelExportUploadTarget!
    "Reel Studio's browser tab: the file is uploaded; the server measures it and marks the export READY."
    completeReelExport(id: ID!): ReelExport!
    "Reel Studio's browser tab: the export failed, with the reason."
    failReelExport(id: ID!, error: String!): ReelExport!
  }
`;
