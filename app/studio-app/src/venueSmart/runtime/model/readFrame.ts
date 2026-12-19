import { shouldProcessFrame, type VisionFps } from '@duncit/venue-vision';

import { livePicture, livePictureDue, type LiveImage } from '../../live/livePicture';
import type { LiveTap } from '../../live/useLiveTap';
import { detectFrame, type FrameImage, type ModelLike } from './detectFrame';
import type { DetectorOutputs } from './outputs';

/** Turns a camera frame into a picture in native memory (VisionCamera's frame converter). */
export interface FrameConverter<F> {
  convertFrameToImage(frame: F): FrameImage & LiveImage;
}

/** The time of the last frame that went through the model, shared with the frame thread. */
export interface FrameClock {
  getDirty(): number;
  setBlocking(value: number): void;
}

/** What one frame is read for, and who gets the answer. */
export interface FrameJob {
  /** Missing while the model loads: the live view works without it. */
  model: ModelLike | undefined;
  fps: VisionFps;
  clock: FrameClock;
  tap: Pick<LiveTap, 'wanted' | 'last'>;
  onPicture: (jpeg: ArrayBuffer) => void;
  onDetections: (outputs: DetectorOutputs, at: number, ms: number) => void;
}

/**
 * One camera frame, on the frame thread: a JPEG for whoever watches and the
 * person detector, each only when its own rate says so. The frame is turned
 * into a picture once for both, and not at all when nobody needs it.
 */
export function readFrame<F>(
  frame: F,
  converter: FrameConverter<F>,
  job: FrameJob,
  now: () => number,
): void {
  'worklet';
  const { model, clock, tap } = job;
  const at = now();
  const live = livePictureDue(tap.wanted, tap.last, at);
  const detector = model && shouldProcessFrame(clock.getDirty(), at, job.fps) ? model : undefined;
  if (!live && !detector) return;
  const image = converter.convertFrameToImage(frame);
  try {
    if (live) {
      tap.last.setBlocking(at);
      job.onPicture(livePicture(image));
    }
    if (detector) {
      clock.setBlocking(at);
      const outputs = detectFrame(image, detector);
      if (outputs) job.onDetections(outputs, at, now() - at);
    }
  } finally {
    image.dispose();
  }
}
