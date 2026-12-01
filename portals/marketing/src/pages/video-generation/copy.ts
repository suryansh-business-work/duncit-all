import type { StatusColorMap } from '@duncit/ui';
import type { ComputeTier, GateReason, VideoAspect, VideoJobStatus, VideoPlan, VideoPlatform, VideoQuality } from './queries';

/**
 * The copy key of everything the server answers in a code. Written out, because
 * the localization gate finds a key by its literal text.
 */

export const REASON_LABEL: Readonly<Record<GateReason, string>> = {
  NO_DEVICE: 'marketing.videoGen.reason.noDevice',
  BRIDGE_OFFLINE: 'marketing.videoGen.reason.bridgeOffline',
  BRIDGE_OUTDATED: 'marketing.videoGen.reason.bridgeOutdated',
  COMFY_NOT_DETECTED: 'marketing.videoGen.reason.comfyNotDetected',
  NO_COMPATIBLE_GPU: 'marketing.videoGen.reason.noCompatibleGpu',
  LOW_VRAM: 'marketing.videoGen.reason.lowVram',
};

export const TIER_LABEL: Readonly<Record<ComputeTier, string>> = {
  LOW: 'marketing.videoGen.status.tierLow',
  MEDIUM: 'marketing.videoGen.status.tierMedium',
  HIGH: 'marketing.videoGen.status.tierHigh',
};

export const PLATFORM_LABEL: Readonly<Record<VideoPlatform, string>> = {
  REELS: 'marketing.videoGen.platform.reels',
  SHORTS: 'marketing.videoGen.platform.shorts',
  LINKEDIN: 'marketing.videoGen.platform.linkedin',
};

export const ASPECT_LABEL: Readonly<Record<VideoAspect, string>> = {
  PORTRAIT: 'marketing.videoGen.aspect.portrait',
  SQUARE: 'marketing.videoGen.aspect.square',
  LANDSCAPE: 'marketing.videoGen.aspect.landscape',
};

export const QUALITY_LABEL: Readonly<Record<VideoQuality, string>> = {
  DRAFT: 'marketing.videoGen.clips.draft',
  FINAL: 'marketing.videoGen.clips.final',
};

export const PACING_LABEL: Readonly<Record<VideoPlan['pacing'], string>> = {
  SLOW: 'marketing.videoGen.think.pacingSlow',
  MEDIUM: 'marketing.videoGen.think.pacingMedium',
  FAST: 'marketing.videoGen.think.pacingFast',
};

export const STATUS_LABEL: Readonly<Record<VideoJobStatus, string>> = {
  QUEUED: 'marketing.videoGen.clips.statusQueued',
  RUNNING: 'marketing.videoGen.clips.statusRunning',
  UPLOADING: 'marketing.videoGen.clips.statusUploading',
  READY: 'marketing.videoGen.clips.statusReady',
  FAILED: 'marketing.videoGen.clips.statusFailed',
  CANCELLED: 'marketing.videoGen.clips.statusCancelled',
};

export const STATUS_COLOR: StatusColorMap = { QUEUED: 'default', RUNNING: 'info', UPLOADING: 'info', READY: 'success', FAILED: 'error', CANCELLED: 'default' };

/** Keyed by whatever the bridge says; a phase it adds later shows as the status alone. */
export const PHASE_LABEL: Readonly<Record<string, string>> = {
  WAITING_MEMORY: 'marketing.videoGen.clips.phaseWaitingMemory',
  QUEUED: 'marketing.videoGen.clips.phaseQueued',
  LOADING: 'marketing.videoGen.clips.phaseLoading',
  SAMPLING: 'marketing.videoGen.clips.phaseSampling',
  DECODING: 'marketing.videoGen.clips.phaseDecoding',
  SAVING: 'marketing.videoGen.clips.phaseSaving',
  UPLOADING: 'marketing.videoGen.clips.phaseUploading',
};

export const NOTE_LABEL: Readonly<Record<string, string>> = {
  CLIP_SHORTENED: 'marketing.videoGen.clips.noteShortened',
  LOW_RAM: 'marketing.videoGen.clips.noteLowRam',
  TILED_DECODE: 'marketing.videoGen.clips.noteTiled',
};

export const MARK_LABEL: Readonly<Record<string, string>> = {
  HOOK: 'marketing.videoGen.mark.hook',
  CLARITY: 'marketing.videoGen.mark.clarity',
  VISUALS: 'marketing.videoGen.mark.visuals',
  CTA: 'marketing.videoGen.mark.cta',
  PLATFORM_FIT: 'marketing.videoGen.mark.platformFit',
  RENDERABLE: 'marketing.videoGen.mark.renderable',
};

/** The statuses a clip can still move on from. */
export const OPEN_STATUSES: ReadonlySet<VideoJobStatus> = new Set(['QUEUED', 'RUNNING', 'UPLOADING']);

/** `4:05` for 245 seconds. */
export function clock(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Megabytes as whole gigabytes, the way a card's memory is sold. */
export const gigabytes = (mb: number): string => (mb / 1024).toFixed(mb >= 10_240 ? 0 : 1);
