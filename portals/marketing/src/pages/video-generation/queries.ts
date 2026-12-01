import { gql } from '@apollo/client';

/** Video Generation's documents, and the shapes they answer with. */

export type VideoPlatform = 'REELS' | 'SHORTS' | 'LINKEDIN';
export type VideoAspect = 'PORTRAIT' | 'SQUARE' | 'LANDSCAPE';
export type VideoQuality = 'DRAFT' | 'FINAL';
export type ComputeTier = 'LOW' | 'MEDIUM' | 'HIGH';
export type GateReason = 'NO_DEVICE' | 'BRIDGE_OFFLINE' | 'BRIDGE_OUTDATED' | 'COMFY_NOT_DETECTED' | 'NO_COMPATIBLE_GPU' | 'LOW_VRAM';
export type VideoJobStatus = 'QUEUED' | 'RUNNING' | 'UPLOADING' | 'READY' | 'FAILED' | 'CANCELLED';
export type VideoVisibility = 'PRIVATE' | 'PUBLIC';

export interface VideoDevice {
  id: string;
  name: string;
  online: boolean;
  ready: boolean;
  reasons: GateReason[];
  tier: ComputeTier;
  bridge_version: string;
  hardware: {
    gpu_name: string;
    gpu_kind: string;
    vram_total_mb: number;
    vram_free_mb: number;
    driver: string;
    cpu_name: string;
    cpu_cores: number;
    ram_total_mb: number;
    ram_free_mb: number;
    os: string;
  };
  comfy: { connected: boolean; url: string; version: string; queue_running: number; queue_pending: number };
  last_seen_at: string | null;
}

export interface VideoModelFile {
  folder: string;
  name: string;
  url: string;
  size_gb: number;
  installed: boolean;
}

export interface VideoModel {
  key: string;
  label: string;
  enabled: boolean;
  audio: boolean;
  min_vram_mb: number;
  max_clip_ms: number;
  download_gb: number;
  files: VideoModelFile[];
  missing_nodes: string[];
  custom_nodes: string;
  licence: string;
  licence_url: string;
  notes: string;
  fits: boolean;
  installed: boolean;
  recommended: boolean;
}

export interface VideoSetup {
  ready: boolean;
  reasons: GateReason[];
  device: VideoDevice | null;
  devices: VideoDevice[];
  models: VideoModel[];
}

export interface VideoScene {
  id: string;
  title: string;
  visual_prompt: string;
  negative_prompt: string;
  on_screen_text: string;
  seconds: number;
}

export interface VideoPlan {
  strategy: string;
  hook: string;
  caption: string;
  hashtags: string[];
  cta: string;
  pacing: 'SLOW' | 'MEDIUM' | 'FAST';
  music_mood: string;
  scenes: VideoScene[];
}

export interface VideoScore {
  total: number;
  parts: { key: string; score: number; reason: string }[];
}

export interface VideoProject {
  id: string;
  name: string;
  idea: string;
  audience: string;
  platform: VideoPlatform;
  aspect: VideoAspect;
  length_s: number;
  tone: string;
  cta_label: string;
  cta_url: string;
  plan_status: 'NONE' | 'PLANNING' | 'READY' | 'FAILED';
  plan_error: string;
  plan: VideoPlan | null;
  score: VideoScore | null;
  takes: { scene_id: string; job_id: string }[];
  reel_project_id: string | null;
  created_by: string;
  updated_at: string | null;
}

export interface VideoJob {
  id: string;
  scene_id: string;
  quality: VideoQuality;
  profile_label: string;
  status: VideoJobStatus;
  phase: string;
  step: number;
  steps: number;
  queue_position: number;
  width: number;
  height: number;
  step_downs: number;
  error_code: string | null;
  error: string | null;
  url: string | null;
  duration_ms: number;
  render_ms: number;
  gpu_name: string;
}

export interface VideoEstimate {
  scene_id: string;
  width: number;
  height: number;
  duration_ms: number;
  eta_ms: number | null;
  notes: string[];
}

export interface VideoInsights {
  views: number;
  known_viewers: number;
  link_clicks: number;
  cta_clicks: number;
  average_watch_ms: number | null;
  engagement_rate: number | null;
  completion_rate: number | null;
  retention: number[];
}

export interface VideoShare {
  id: string;
  export_id: string;
  title: string;
  description: string;
  cta_label: string;
  cta_url: string;
  visibility: VideoVisibility;
  awaiting_approval: boolean;
  watch_url: string;
  short_url: string | null;
  short_link_id: string | null;
  download_url: string | null;
  width: number;
  height: number;
  duration_ms: number;
  size_bytes: number;
  insights: VideoInsights;
}

export const VIDEO_SETUP = gql`
  query MarketingVideoSetup {
    videoGenSetup {
      ready
      reasons
      device {
        ...VideoDeviceFields
      }
      devices {
        ...VideoDeviceFields
      }
      models {
        key
        label
        enabled
        audio
        min_vram_mb
        max_clip_ms
        download_gb
        files {
          folder
          name
          url
          size_gb
          installed
        }
        missing_nodes
        custom_nodes
        licence
        licence_url
        notes
        fits
        installed
        recommended
      }
    }
  }
  fragment VideoDeviceFields on VideoGenDevice {
    id
    name
    online
    ready
    reasons
    tier
    bridge_version
    hardware {
      gpu_name
      gpu_kind
      vram_total_mb
      vram_free_mb
      driver
      cpu_name
      cpu_cores
      ram_total_mb
      ram_free_mb
      os
    }
    comfy {
      connected
      url
      version
      queue_running
      queue_pending
    }
    last_seen_at
  }
`;

const VIDEO_PROJECT_FIELDS = gql`
  fragment VideoProjectFields on VideoGenProject {
    id
    name
    idea
    audience
    platform
    aspect
    length_s
    tone
    cta_label
    cta_url
    plan_status
    plan_error
    plan {
      strategy
      hook
      caption
      hashtags
      cta
      pacing
      music_mood
      scenes {
        id
        title
        visual_prompt
        negative_prompt
        on_screen_text
        seconds
      }
    }
    score {
      total
      parts {
        key
        score
        reason
      }
    }
    takes {
      scene_id
      job_id
    }
    reel_project_id
    created_by
    updated_at
  }
`;

const VIDEO_JOB_FIELDS = gql`
  fragment VideoJobFields on VideoGenJob {
    id
    scene_id
    quality
    profile_label
    status
    phase
    step
    steps
    queue_position
    width
    height
    step_downs
    error_code
    error
    url
    duration_ms
    render_ms
    gpu_name
  }
`;

const VIDEO_SHARE_FIELDS = gql`
  fragment VideoShareFields on VideoGenShare {
    id
    export_id
    title
    description
    cta_label
    cta_url
    visibility
    awaiting_approval
    watch_url
    short_url
    short_link_id
    download_url
    width
    height
    duration_ms
    size_bytes
    insights {
      views
      known_viewers
      link_clicks
      cta_clicks
      average_watch_ms
      engagement_rate
      completion_rate
      retention
    }
  }
`;

export const VIDEO_PROJECTS = gql`
  query MarketingVideoProjects {
    videoGenProjects {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const VIDEO_PROJECT = gql`
  query MarketingVideoProject($id: ID!) {
    videoGenProject(id: $id) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const VIDEO_JOBS = gql`
  query MarketingVideoJobs($project_id: ID!) {
    videoGenJobs(project_id: $project_id) {
      ...VideoJobFields
    }
  }
  ${VIDEO_JOB_FIELDS}
`;

export const VIDEO_JOB_PREVIEW = gql`
  query MarketingVideoJobPreview($id: ID!) {
    videoGenJob(id: $id) {
      id
      preview
    }
  }
`;

export const VIDEO_ESTIMATE = gql`
  query MarketingVideoEstimate($project_id: ID!, $quality: VideoGenQuality!, $profile_key: ID!) {
    videoGenEstimate(project_id: $project_id, quality: $quality, profile_key: $profile_key) {
      scene_id
      width
      height
      duration_ms
      eta_ms
      notes
    }
  }
`;

export const VIDEO_SHARES = gql`
  query MarketingVideoShares($project_id: ID!) {
    videoGenShares(project_id: $project_id) {
      ...VideoShareFields
    }
  }
  ${VIDEO_SHARE_FIELDS}
`;

export const START_VIDEO_PAIRING = gql`
  mutation MarketingStartVideoPairing {
    startVideoGenPairing {
      code
      expires_at
    }
  }
`;

export const REMOVE_VIDEO_DEVICE = gql`
  mutation MarketingRemoveVideoDevice($id: ID!) {
    removeVideoGenDevice(id: $id)
  }
`;

export const CREATE_VIDEO_PROJECT = gql`
  mutation MarketingCreateVideoProject($input: VideoGenProjectInput!) {
    createVideoGenProject(input: $input) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const UPDATE_VIDEO_PROJECT = gql`
  mutation MarketingUpdateVideoProject($id: ID!, $input: VideoGenProjectInput!) {
    updateVideoGenProject(id: $id, input: $input) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const DELETE_VIDEO_PROJECT = gql`
  mutation MarketingDeleteVideoProject($id: ID!) {
    deleteVideoGenProject(id: $id)
  }
`;

export const PLAN_VIDEO = gql`
  mutation MarketingPlanVideo($id: ID!) {
    planVideoGen(id: $id) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const SAVE_VIDEO_SCENES = gql`
  mutation MarketingSaveVideoScenes($id: ID!, $scenes: [VideoGenSceneInput!]!) {
    saveVideoGenScenes(id: $id, scenes: $scenes) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const GENERATE_VIDEO_CLIPS = gql`
  mutation MarketingGenerateVideoClips($id: ID!, $scene_ids: [ID!], $quality: VideoGenQuality!, $profile_key: ID!) {
    generateVideoGenClips(id: $id, scene_ids: $scene_ids, quality: $quality, profile_key: $profile_key) {
      ...VideoJobFields
    }
  }
  ${VIDEO_JOB_FIELDS}
`;

export const CALIBRATE_VIDEO = gql`
  mutation MarketingCalibrateVideo($profile_key: ID!) {
    calibrateVideoGen(profile_key: $profile_key) {
      id
      status
    }
  }
`;

export const CANCEL_VIDEO_JOB = gql`
  mutation MarketingCancelVideoJob($id: ID!) {
    cancelVideoGenJob(id: $id) {
      ...VideoJobFields
    }
  }
  ${VIDEO_JOB_FIELDS}
`;

export const RETRY_VIDEO_JOB = gql`
  mutation MarketingRetryVideoJob($id: ID!) {
    retryVideoGenJob(id: $id) {
      ...VideoJobFields
    }
  }
  ${VIDEO_JOB_FIELDS}
`;

export const PICK_VIDEO_TAKE = gql`
  mutation MarketingPickVideoTake($id: ID!, $scene_id: ID!, $job_id: ID!) {
    pickVideoGenTake(id: $id, scene_id: $scene_id, job_id: $job_id) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const BUILD_VIDEO_REEL = gql`
  mutation MarketingBuildVideoReel($id: ID!) {
    buildVideoGenReel(id: $id) {
      ...VideoProjectFields
    }
  }
  ${VIDEO_PROJECT_FIELDS}
`;

export const CREATE_VIDEO_SHARE = gql`
  mutation MarketingCreateVideoShare($project_id: ID!, $export_id: ID!, $input: VideoGenShareInput!) {
    createVideoGenShare(project_id: $project_id, export_id: $export_id, input: $input) {
      ...VideoShareFields
    }
  }
  ${VIDEO_SHARE_FIELDS}
`;

export const UPDATE_VIDEO_SHARE = gql`
  mutation MarketingUpdateVideoShare($id: ID!, $input: VideoGenShareInput!) {
    updateVideoGenShare(id: $id, input: $input) {
      ...VideoShareFields
    }
  }
  ${VIDEO_SHARE_FIELDS}
`;

export const SET_VIDEO_SHARE_VISIBILITY = gql`
  mutation MarketingSetVideoShareVisibility($id: ID!, $visibility: VideoGenVisibility!) {
    setVideoGenShareVisibility(id: $id, visibility: $visibility) {
      ...VideoShareFields
    }
  }
  ${VIDEO_SHARE_FIELDS}
`;

export const DELETE_VIDEO_SHARE = gql`
  mutation MarketingDeleteVideoShare($id: ID!) {
    deleteVideoGenShare(id: $id)
  }
`;
