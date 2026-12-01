import type { VideoProfileFields } from './profile.model';
import { tierOf } from './videoGen.shared';
import type { ComputeTier, DeviceHardware, RenderParams, VideoAspect, VideoQuality } from './videoGen.types';

/**
 * How one clip is rendered on one computer. The AI writes the words; the size,
 * the number of frames and the steps are decided here, from the model's limits
 * and the memory the paired computer reports, so a plan can never ask a card
 * for a clip it cannot hold.
 */

type FrameRule = Pick<VideoProfileFields, 'fps' | 'frame_step' | 'frame_offset' | 'max_frames'>;
type Limits = FrameRule & Pick<VideoProfileFields, 'steps' | 'cfg' | 'shift' | 'sizes' | 'min_vram_mb' | 'min_ram_mb'>;

export interface BudgetInput {
  profile: Limits;
  hardware: Pick<DeviceHardware, 'vram_total_mb' | 'ram_total_mb'>;
  aspect: VideoAspect;
  quality: VideoQuality;
  seconds: number;
}

export const BUDGET_NOTES = ['CLIP_SHORTENED', 'LOW_RAM', 'TILED_DECODE'] as const;
export type BudgetNote = (typeof BUDGET_NOTES)[number];

export type Budget = Omit<RenderParams, 'prompt' | 'negative' | 'seed'> & {
  tier: ComputeTier;
  /** How long the clip really plays: the model's frame rule rounds the wish. */
  duration_ms: number;
  notes: BudgetNote[];
};

/** Shorter than this is not a shot, whatever memory it would save. */
const MIN_SECONDS = 1.5;
/** Memory above the model's own floor below which the decode is done in tiles. */
const TILED_HEADROOM_MB = 4500;
/** What a clip keeps of its length when the card ran out of memory. */
const SHORTER = 0.66;

/** The longest allowed clip that is no longer than the wish: `offset + step × n` frames. */
export function framesFor(seconds: number, rule: FrameRule): number {
  const shortest = rule.frame_offset + rule.frame_step;
  const wanted = Math.min(rule.max_frames, Math.max(shortest, Math.round(seconds * rule.fps)));
  return rule.frame_offset + Math.floor((wanted - rule.frame_offset) / rule.frame_step) * rule.frame_step;
}

export function planBudget({ profile, hardware, aspect, quality, seconds }: BudgetInput): Budget {
  const [width, height] = profile.sizes[aspect][quality];
  const tiled = hardware.vram_total_mb < profile.min_vram_mb + TILED_HEADROOM_MB;
  const lowRam = hardware.ram_total_mb > 0 && hardware.ram_total_mb < profile.min_ram_mb;
  const frames = framesFor(Math.max(MIN_SECONDS, seconds), profile);
  const notes: BudgetNote[] = [];
  if (seconds > profile.max_frames / profile.fps) notes.push('CLIP_SHORTENED');
  if (lowRam) notes.push('LOW_RAM');
  if (tiled) notes.push('TILED_DECODE');
  return {
    width,
    height,
    frames,
    fps: profile.fps,
    steps: profile.steps[quality],
    cfg: profile.cfg,
    shift: profile.shift,
    tiled,
    tier: tierOf(hardware.vram_total_mb),
    duration_ms: Math.round((frames / profile.fps) * 1000),
    notes,
  };
}

/** What the paired computer is asked to do, in one number: pixels × frames × steps, in billions. */
export const workOf = (params: Pick<RenderParams, 'width' | 'height' | 'frames' | 'steps'>): number =>
  (params.width * params.height * params.frames * params.steps) / 1_000_000_000;

/**
 * The same clip asked for with less memory, after the card ran out: a tiled
 * decode first, then fewer frames, then the draft's size. Null once there is
 * nothing left to give up, so a card that cannot do it fails instead of looping.
 */
export function stepDown(params: RenderParams, profile: FrameRule & Pick<VideoProfileFields, 'sizes'>, aspect: VideoAspect): RenderParams | null {
  if (!params.tiled) return { ...params, tiled: true };
  const fewer = framesFor((params.frames / params.fps) * SHORTER, profile);
  if (fewer < params.frames && fewer / params.fps >= MIN_SECONDS) return { ...params, frames: fewer };
  const [width, height] = profile.sizes[aspect].DRAFT;
  return params.width * params.height > width * height ? { ...params, width, height } : null;
}

/** How long that much work takes on this computer, from what it measured before; null with nothing measured. */
export function etaMs(measured: readonly { work: number; ms: number }[], work: number): number | null {
  const rates = measured.filter((item) => item.work > 0 && item.ms > 0).map((item) => item.ms / item.work);
  if (rates.length === 0) return null;
  rates.sort((a, b) => a - b);
  return Math.round(rates[Math.floor(rates.length / 2)] * work);
}
