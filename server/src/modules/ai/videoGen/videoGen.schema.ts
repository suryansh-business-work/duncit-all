import gql from 'graphql-tag';

export const videoGenTypeDefs = gql`
  "Where a generated video will be posted."
  enum VideoGenPlatform {
    REELS
    SHORTS
    LINKEDIN
  }

  "The shape of a video: 9:16, 1:1 or 16:9."
  enum VideoGenAspect {
    PORTRAIT
    SQUARE
    LANDSCAPE
  }

  enum VideoGenQuality {
    "Small and quick, to judge the idea."
    DRAFT
    "What goes in the finished video."
    FINAL
  }

  "How much the paired computer can do, from its GPU memory: under 8 GB, 8 to under 12 GB, 12 GB or more."
  enum VideoGenTier {
    LOW
    MEDIUM
    HIGH
  }

  "Why generating is locked."
  enum VideoGenGateReason {
    "No computer has been paired."
    NO_DEVICE
    "The paired computer's bridge is not running, or it is asleep or offline."
    BRIDGE_OFFLINE
    "The bridge is too old for this server."
    BRIDGE_OUTDATED
    "The bridge cannot find ComfyUI on its computer."
    COMFY_NOT_DETECTED
    "ComfyUI is running without a GPU it can render video on."
    NO_COMPATIBLE_GPU
    "The GPU has less than 8 GB of memory."
    LOW_VRAM
  }

  enum VideoGenJobStatus {
    "Waiting for the paired computer."
    QUEUED
    "On the paired computer: in ComfyUI's queue, or rendering."
    RUNNING
    "Rendered, and on its way to the server."
    UPLOADING
    READY
    FAILED
    CANCELLED
  }

  enum VideoGenPlanStatus {
    NONE
    "Deep Think is working; read the video again in a few seconds."
    PLANNING
    READY
    FAILED
  }

  enum VideoGenPacing {
    SLOW
    MEDIUM
    FAST
  }

  enum VideoGenVisibility {
    "Nobody can open the watch page."
    PRIVATE
    "Anyone with the link can watch."
    PUBLIC
  }

  type VideoGenHardware {
    gpu_name: String!
    "cuda, xpu, mps or cpu, as ComfyUI names it; empty until ComfyUI has answered."
    gpu_kind: String!
    vram_total_mb: Int!
    vram_free_mb: Int!
    driver: String!
    cpu_name: String!
    cpu_cores: Int!
    ram_total_mb: Int!
    ram_free_mb: Int!
    os: String!
  }

  type VideoGenComfy {
    "True when the bridge reaches ComfyUI on its own computer."
    connected: Boolean!
    "Where the bridge found it, e.g. http://127.0.0.1:8188."
    url: String!
    version: String!
    "Prompts ComfyUI is rendering and holding, whoever asked for them."
    queue_running: Int!
    queue_pending: Int!
  }

  "A computer paired with Video Generation through the Duncit GPU bridge."
  type VideoGenDevice {
    id: ID!
    name: String!
    online: Boolean!
    "True when clips can be rendered on it right now."
    ready: Boolean!
    reasons: [VideoGenGateReason!]!
    tier: VideoGenTier!
    bridge_version: String!
    hardware: VideoGenHardware!
    comfy: VideoGenComfy!
    paired_at: String
    last_seen_at: String
  }

  type VideoGenModelFile {
    "The folder under ComfyUI's models."
    folder: String!
    name: String!
    "Where to download it; empty when its publisher only has a page."
    url: String!
    size_gb: Float!
    installed: Boolean!
  }

  "A local model clips can be rendered with, as it stands on the paired computer."
  type VideoGenModel {
    key: ID!
    label: String!
    enabled: Boolean!
    rank: Int!
    "True when its clips come with sound."
    audio: Boolean!
    min_vram_mb: Int!
    min_ram_mb: Int!
    "The longest single clip it makes."
    max_clip_ms: Int!
    download_gb: Float!
    files: [VideoGenModelFile!]!
    "ComfyUI nodes it needs that are not installed."
    missing_nodes: [String!]!
    "The node pack that has them; empty when ComfyUI's own are enough."
    custom_nodes: String!
    licence: String!
    licence_url: String!
    notes: String!
    "True when the paired GPU has enough memory."
    fits: Boolean!
    installed: Boolean!
    "The best enabled model this GPU can hold."
    recommended: Boolean!
  }

  "Whether this person can generate, on what, and with which models."
  type VideoGenSetup {
    ready: Boolean!
    reasons: [VideoGenGateReason!]!
    "The computer clips go to: the one heard from last. Null with none paired."
    device: VideoGenDevice
    devices: [VideoGenDevice!]!
    models: [VideoGenModel!]!
    min_bridge_version: String!
  }

  "A one-time code the bridge is started with."
  type VideoGenPairing {
    code: String!
    expires_at: String!
  }

  type VideoGenScene {
    id: ID!
    title: String!
    "One continuous shot for the video model, in English."
    visual_prompt: String!
    negative_prompt: String!
    "The words laid over it in the edit; empty for none."
    on_screen_text: String!
    seconds: Float!
  }

  type VideoGenPlan {
    strategy: String!
    hook: String!
    caption: String!
    hashtags: [String!]!
    cta: String!
    pacing: VideoGenPacing!
    music_mood: String!
    scenes: [VideoGenScene!]!
  }

  type VideoGenScorePart {
    "HOOK, CLARITY, VISUALS, CTA, PLATFORM_FIT or RENDERABLE."
    key: String!
    score: Int!
    reason: String!
  }

  "The prompt score, out of 100: an AI reviewer's marks and what rules can tell about the scenes."
  type VideoGenScore {
    total: Int!
    parts: [VideoGenScorePart!]!
  }

  type VideoGenTake {
    scene_id: ID!
    job_id: ID!
  }

  type VideoGenProject {
    id: ID!
    name: String!
    idea: String!
    audience: String!
    platform: VideoGenPlatform!
    aspect: VideoGenAspect!
    length_s: Int!
    tone: String!
    cta_label: String!
    cta_url: String!
    plan_status: VideoGenPlanStatus!
    plan_error: String!
    plan: VideoGenPlan
    "Null until a plan has been reviewed."
    score: VideoGenScore
    "The clip picked for each scene. A scene with none uses its newest finished clip."
    takes: [VideoGenTake!]!
    "The Reel Studio reel it is edited in; null until the edit is built."
    reel_project_id: ID
    created_by: String!
    created_at: String
    updated_at: String
  }

  "One clip, rendered on the paired computer."
  type VideoGenJob {
    id: ID!
    project_id: ID!
    scene_id: ID!
    "CLIP, or CALIBRATION for the clip that measures a computer."
    kind: String!
    quality: VideoGenQuality!
    profile_label: String!
    status: VideoGenJobStatus!
    "WAITING_MEMORY, QUEUED, LOADING, SAMPLING, DECODING, SAVING or UPLOADING."
    phase: String!
    step: Int!
    steps: Int!
    "Prompts ahead of it in ComfyUI."
    queue_position: Int!
    width: Int!
    height: Int!
    frames: Int!
    fps: Int!
    sampling_steps: Int!
    "How many times it was asked for again with less memory."
    step_downs: Int!
    error_code: String
    error: String
    "READY only: the clip."
    url: String
    duration_ms: Int!
    render_ms: Int!
    gpu_name: String!
    created_at: String
    started_at: String
    finished_at: String
    "The last preview frame as a data URL, on videoGenJob only, while it renders."
    preview: String
  }

  "How one scene would be rendered, before it is."
  type VideoGenEstimate {
    scene_id: ID!
    width: Int!
    height: Int!
    frames: Int!
    fps: Int!
    steps: Int!
    duration_ms: Int!
    "From this computer's own last renders; null before the first."
    eta_ms: Int
    "CLIP_SHORTENED, LOW_RAM, TILED_DECODE."
    notes: [String!]!
  }

  "How a shared video is watched. A rate with nothing to divide by is null."
  type VideoGenInsights {
    views: Int!
    "Viewers who allowed analytics and so can be told apart."
    known_viewers: Int!
    "Clicks on its short link."
    link_clicks: Int!
    cta_clicks: Int!
    average_watch_ms: Int
    "Percent of views that watched half or pressed the button."
    engagement_rate: Float
    "Percent of views that reached the end."
    completion_rate: Float
    "Percent of views still watching at 25, 50, 75 and 100 percent; empty with no views."
    retention: [Float!]!
  }

  type VideoGenShare {
    id: ID!
    project_id: ID!
    export_id: ID!
    slug: String!
    title: String!
    description: String!
    cta_label: String!
    cta_url: String!
    visibility: VideoGenVisibility!
    "True while a manager's yes is being waited for."
    awaiting_approval: Boolean!
    watch_url: String!
    "The tracked duncit.com link; null until it has been public once."
    short_url: String
    short_link_id: ID
    "The MP4, for staff."
    download_url: String
    width: Int!
    height: Int!
    duration_ms: Int!
    size_bytes: Float!
    insights: VideoGenInsights!
    created_by: String!
    created_at: String
    published_at: String
  }

  "A public video as its watch page shows it."
  type WatchVideo {
    slug: String!
    title: String!
    description: String!
    cta_label: String!
    cta_url: String!
    "Works for ten minutes; read the video again for a new one."
    media_url: String!
    mime_type: String!
    width: Int!
    height: Int!
    duration_ms: Int!
    published_at: String
  }

  input VideoGenProjectInput {
    "At most 80 characters."
    name: String!
    "What the video is about, 10 to 2,000 characters."
    idea: String!
    audience: String
    platform: VideoGenPlatform!
    aspect: VideoGenAspect!
    "6 to 90 seconds."
    length_s: Int!
    tone: String
    cta_label: String
    "An https:// address."
    cta_url: String
  }

  input VideoGenSceneInput {
    id: ID!
    title: String
    visual_prompt: String!
    negative_prompt: String
    on_screen_text: String
    "2 to 8 seconds."
    seconds: Float!
  }

  input VideoGenModelInput {
    enabled: Boolean
    "Lower is recommended first."
    rank: Int
    min_vram_mb: Int
    min_ram_mb: Int
    notes: String
  }

  input VideoGenShareInput {
    title: String
    description: String
    cta_label: String
    "An https:// address."
    cta_url: String
  }

  "What a watch page's player reports as it plays."
  input WatchVideoReport {
    view: ID!
    watched_ms: Int!
    furthest_ms: Int!
    cta_clicked: Boolean
  }

  extend type Query {
    "Whether the signed-in person can generate video, their paired computers, and the models each can run."
    videoGenSetup: VideoGenSetup!
    videoGenProjects: [VideoGenProject!]!
    videoGenProject(id: ID!): VideoGenProject!
    "Every clip of a video, newest first."
    videoGenJobs(project_id: ID!): [VideoGenJob!]!
    "One clip of the signed-in person, with its preview frame while it renders."
    videoGenJob(id: ID!): VideoGenJob!
    "How each scene would be rendered on the paired computer, and how long it should take."
    videoGenEstimate(project_id: ID!, quality: VideoGenQuality!, profile_key: ID!): [VideoGenEstimate!]!
    "The shared versions of a video, with how each is watched."
    videoGenShares(project_id: ID!): [VideoGenShare!]!
    "A public video for its watch page; null when there is none to show."
    watchVideo(slug: String!): WatchVideo
  }

  extend type Mutation {
    "A one-time code to start the GPU bridge with, good for ten minutes."
    startVideoGenPairing: VideoGenPairing!
    "Remove a paired computer. Its bridge stops working at once and its waiting clips are cancelled."
    removeVideoGenDevice(id: ID!): Boolean!
    createVideoGenProject(input: VideoGenProjectInput!): VideoGenProject!
    updateVideoGenProject(id: ID!, input: VideoGenProjectInput!): VideoGenProject!
    "Delete a video and stop its clips. The reel it was edited in stays in Reel Studio."
    deleteVideoGenProject(id: ID!): Boolean!
    "Deep Think: plan the video with AI. Answers at once with plan_status PLANNING; read videoGenProject until it is READY or FAILED."
    planVideoGen(id: ID!): VideoGenProject!
    "Save edited scenes. They are stretched or cut evenly to the video's length."
    saveVideoGenScenes(id: ID!, scenes: [VideoGenSceneInput!]!): VideoGenProject!
    "Render clips on the paired computer: the scenes named, or all of them."
    generateVideoGenClips(id: ID!, scene_ids: [ID!], quality: VideoGenQuality!, profile_key: ID!): [VideoGenJob!]!
    "Render one short clip that measures the paired computer, so later estimates are its own."
    calibrateVideoGen(profile_key: ID!): VideoGenJob!
    cancelVideoGenJob(id: ID!): VideoGenJob!
    retryVideoGenJob(id: ID!): VideoGenJob!
    "Use a finished clip for its scene."
    pickVideoGenTake(id: ID!, scene_id: ID!, job_id: ID!): VideoGenProject!
    "Lay the clips on a Reel Studio timeline with captions, logo, name strip and closing card. Replaces that reel's scenes; the earlier version can be restored in Reel Studio."
    buildVideoGenReel(id: ID!): VideoGenProject!
    "Managers only: switch a model on or off, or change the memory it asks for."
    updateVideoGenModel(key: ID!, input: VideoGenModelInput!): VideoGenSetup!
    "Make a shared version of a finished export. It starts PRIVATE."
    createVideoGenShare(project_id: ID!, export_id: ID!, input: VideoGenShareInput!): VideoGenShare!
    updateVideoGenShare(id: ID!, input: VideoGenShareInput!): VideoGenShare!
    "PRIVATE at once. PUBLIC at once for a manager; for anyone else it waits for a manager in Approvals."
    setVideoGenShareVisibility(id: ID!, visibility: VideoGenVisibility!): VideoGenShare!
    "Remove a shared version and its figures. The export stays."
    deleteVideoGenShare(id: ID!): Boolean!
    "A watch page's press of play; answers the view's key, or null."
    startWatchVideo(slug: String!): ID
    recordWatchVideo(report: WatchVideoReport!): Boolean!
  }
`;
