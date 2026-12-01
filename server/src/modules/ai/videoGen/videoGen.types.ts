/**
 * Video Generation — the words every part of the module shares.
 *
 * A marketing video is planned here, its clips are rendered by ComfyUI on a
 * GPU the marketer owns (through the bridge they paired), and the finished
 * clips become a Reel Studio reel that is edited, exported and shared.
 * Nothing in this module generates video on a server.
 */

export const VIDEO_PLATFORMS = ['REELS', 'SHORTS', 'LINKEDIN'] as const;
export type VideoPlatform = (typeof VIDEO_PLATFORMS)[number];

export const VIDEO_ASPECTS = ['PORTRAIT', 'SQUARE', 'LANDSCAPE'] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];

/** A DRAFT is small and quick, to judge the idea; a FINAL is what goes in the video. */
export const VIDEO_QUALITIES = ['DRAFT', 'FINAL'] as const;
export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

/** Which ComfyUI graph a model runs on; one builder per family in `workflow.build.ts`. */
export const WORKFLOW_FAMILIES = ['WAN21_T2V', 'WAN21_T2V_GGUF', 'WAN22_TI2V', 'LTXV', 'MINIMAX_H3'] as const;
export type WorkflowFamily = (typeof WORKFLOW_FAMILIES)[number];

/** How much this computer can do, from the GPU memory ComfyUI reports. */
export const COMPUTE_TIERS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type ComputeTier = (typeof COMPUTE_TIERS)[number];

export const JOB_KINDS = ['CLIP', 'CALIBRATION'] as const;
export type VideoJobKind = (typeof JOB_KINDS)[number];

/**
 *   QUEUED     waiting for the paired computer
 *   RUNNING    handed to the bridge (queued in ComfyUI, or sampling)
 *   UPLOADING  rendered; the clip is on its way to the media store
 *   READY      stored
 *   FAILED     stopped, with the reason
 *   CANCELLED  stopped by a person
 */
export const JOB_STATUSES = ['QUEUED', 'RUNNING', 'UPLOADING', 'READY', 'FAILED', 'CANCELLED'] as const;
export type VideoJobStatus = (typeof JOB_STATUSES)[number];
export const OPEN_JOB_STATUSES: readonly VideoJobStatus[] = ['QUEUED', 'RUNNING', 'UPLOADING'];
/** A job the bridge holds: handed over and not finished. */
export const HELD_JOB_STATUSES: readonly VideoJobStatus[] = ['RUNNING', 'UPLOADING'];

/** What the bridge says about ComfyUI on the paired computer. */
export const COMFY_STATES = ['CONNECTED', 'NOT_DETECTED'] as const;
export type ComfyState = (typeof COMFY_STATES)[number];

/** Why generation is locked; each has one fix on the page. */
export const GATE_REASONS = ['NO_DEVICE', 'BRIDGE_OFFLINE', 'BRIDGE_OUTDATED', 'COMFY_NOT_DETECTED', 'NO_COMPATIBLE_GPU', 'LOW_VRAM'] as const;
export type GateReason = (typeof GATE_REASONS)[number];

/** A ComfyUI folder a model file belongs in. */
export const MODEL_FOLDERS = ['diffusion_models', 'checkpoints', 'text_encoders', 'vae', 'loras'] as const;
export type ModelFolder = (typeof MODEL_FOLDERS)[number];

export interface DeviceHardware {
  gpu_name: string;
  /** `cuda`, `mps`, `xpu`, `cpu` … as ComfyUI names the device; '' until ComfyUI answered. */
  gpu_kind: string;
  vram_total_mb: number;
  vram_free_mb: number;
  driver: string;
  cpu_name: string;
  cpu_cores: number;
  ram_total_mb: number;
  ram_free_mb: number;
  os: string;
}

export interface DeviceComfy {
  state: ComfyState;
  url: string;
  version: string;
  queue_running: number;
  queue_pending: number;
  /** Every model file ComfyUI lists, written `folder/name`. */
  models: string[];
  /** The node classes ComfyUI has, out of the ones our graphs use. */
  nodes: string[];
}

export const EMPTY_HARDWARE: DeviceHardware = {
  gpu_name: '',
  gpu_kind: '',
  vram_total_mb: 0,
  vram_free_mb: 0,
  driver: '',
  cpu_name: '',
  cpu_cores: 0,
  ram_total_mb: 0,
  ram_free_mb: 0,
  os: '',
};

export const EMPTY_COMFY: DeviceComfy = { state: 'NOT_DETECTED', url: '', version: '', queue_running: 0, queue_pending: 0, models: [], nodes: [] };

/** Everything one clip is rendered with. Decided by code (`budget.ts`), never by the model that wrote the prompt. */
export interface RenderParams {
  width: number;
  height: number;
  frames: number;
  fps: number;
  steps: number;
  cfg: number;
  shift: number;
  seed: number;
  prompt: string;
  negative: string;
  /** Decode in tiles, for a card that cannot hold a whole clip. */
  tiled: boolean;
}

/** The fewest megabytes a card may report and still count as 8 GB (drivers keep some back). */
export const MIN_VRAM_MB = 7600;
/** A 12 GB card, as a driver reports it. */
export const HIGH_VRAM_MB = 11_600;

/** The oldest bridge this server still talks to. */
export const MIN_BRIDGE_VERSION = '1.0.0';

/** A paired computer not heard from for this long is offline. */
export const DEVICE_ONLINE_MS = 45_000;
