import { shouldProcessFrame, type VisionFps } from '@duncit/venue-vision';

import { MODEL_INPUT_SIZE } from './modelSpec';
import { readDetectorOutputs, type DetectorOutputs } from './outputs';
import { isRgbLayout, pictureToModelInput } from './preprocess';

/** What the frame processor reads of a VisionCamera frame. */
export interface FrameLike {
  readonly width: number;
  readonly height: number;
  readonly bytesPerRow: number;
  readonly pixelFormat: string;
  getPixelBuffer(): ArrayBuffer;
}

/** What it needs of the loaded LiteRT model. */
export interface ModelLike {
  runSync(input: ArrayBuffer[]): ArrayBuffer[];
}

/** The time of the last frame that went through the model, shared with the frame thread. */
export interface FrameClock {
  getDirty(): number;
  setBlocking(value: number): void;
}

/**
 * One camera frame through the person detector, on the frame thread: skipped
 * when the rate says so (the camera runs faster than the model needs), then
 * stretched to the model's 320×320 input and run. Answers the model's outputs
 * and how long it took, or null when the frame was skipped or unreadable. The
 * pixels never leave this function: nothing is kept, saved or sent.
 */
export function detectFrame(
  frame: FrameLike,
  model: ModelLike,
  clock: FrameClock,
  fps: VisionFps,
  now: () => number,
): { outputs: DetectorOutputs; at: number; ms: number } | null {
  'worklet';
  const at = now();
  if (!shouldProcessFrame(clock.getDirty(), at, fps)) return null;
  const layout = frame.pixelFormat;
  if (!isRgbLayout(layout)) return null;
  clock.setBlocking(at);
  const picture = {
    pixels: new Uint8Array(frame.getPixelBuffer()),
    width: frame.width,
    height: frame.height,
    bytesPerRow: frame.bytesPerRow,
    layout,
  };
  // A fresh input each frame: nothing of the picture outlives the frame.
  const input = pictureToModelInput(picture, MODEL_INPUT_SIZE);
  const outputs = readDetectorOutputs(model.runSync([input.buffer]));
  return outputs ? { outputs, at, ms: now() - at } : null;
}
