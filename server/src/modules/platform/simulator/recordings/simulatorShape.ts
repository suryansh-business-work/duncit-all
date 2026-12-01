import { badInput } from '../simulator.errors';

/** The sizes a video can be made in, for a recording and for a render alike. */

export const VIDEO_PRESETS = ['720P', '1080P', '1440P', '2160P'] as const;
export type VideoPreset = (typeof VIDEO_PRESETS)[number];

export const VIDEO_ASPECTS = ['9:16', '16:9', '1:1', '4:5', 'DEVICE', 'CUSTOM'] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];

/** The short side of each preset. */
const SHORT_SIDE: Record<VideoPreset, number> = { '720P': 720, '1080P': 1080, '1440P': 1440, '2160P': 2160 };
const MAX_SIDE = 3840;
const MIN_SIDE = 320;

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

export interface VideoSize {
  width: number;
  height: number;
}

const RATIOS: Record<Exclude<VideoAspect, 'DEVICE' | 'CUSTOM'>, number> = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5 };

function fromRatio(ratio: number, shortSide: number): VideoSize {
  const size = ratio >= 1 ? { width: shortSide * ratio, height: shortSide } : { width: shortSide, height: shortSide / ratio };
  const fit = Math.min(1, MAX_SIDE / Math.max(size.width, size.height));
  return { width: even(size.width * fit), height: even(size.height * fit) };
}

/** The pixels of a preset in an aspect. DEVICE keeps the screen's own shape; CUSTOM is the caller's, checked. */
export function videoSize(preset: VideoPreset, aspect: VideoAspect, device: VideoSize, custom?: Partial<VideoSize> | null): VideoSize {
  if (aspect === 'CUSTOM') {
    const { width = 0, height = 0 } = custom ?? {};
    const ok = [width, height].every((side) => Number.isInteger(side) && side >= MIN_SIDE && side <= MAX_SIDE && side % 2 === 0);
    if (!ok) throw badInput(`A custom size must be even numbers from ${MIN_SIDE} to ${MAX_SIDE}.`, 'width');
    return { width, height };
  }
  const ratio = aspect === 'DEVICE' ? device.width / device.height : RATIOS[aspect];
  return fromRatio(ratio, SHORT_SIDE[preset]);
}

/** Where a picture sits inside a frame of another shape, as shares of it: whole, centred, with bars. */
export function containBox(picture: VideoSize, frame: VideoSize): { left: number; top: number; width: number; height: number } {
  const ratio = picture.width / picture.height;
  const frameRatio = frame.width / frame.height;
  const width = Math.min(1, ratio / frameRatio);
  const height = Math.min(1, frameRatio / ratio);
  return { left: (1 - width) / 2, top: (1 - height) / 2, width, height };
}

/** True when the file is larger than what the browser painted, so its detail is interpolated. */
export function isUpscaled(size: VideoSize, native: VideoSize): boolean {
  const ratio = Math.min(size.width / native.width, size.height / native.height);
  return ratio > 1.01;
}
