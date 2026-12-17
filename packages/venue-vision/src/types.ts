/**
 * Every value this package passes around is a plain object or array of numbers
 * and strings — no classes, Maps or Sets — so a frame-processor worklet can
 * receive it, return it and hand it back to the JS thread unchanged.
 *
 * All coordinates are NORMALIZED to the camera frame: 0..1 left→right (x) and
 * top→bottom (y), whatever the sensor resolution.
 */

export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned box, normalized; (x1, y1) is the top-left corner. */
export interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** One person the detector found in one frame. */
export interface Detection {
  box: Box;
  /** Detector confidence, 0..1. */
  score: number;
}

/**
 * Which point of a person's box stands for "where they are":
 * `feet` (bottom-centre) for an angled wall camera, `center` for an overhead one.
 */
export type AnchorPoint = 'feet' | 'center';

/** A confirmed track the tracker saw in the current frame. */
export interface Track {
  /** Stable for the life of the track; never reused within one tracker state. */
  id: number;
  box: Box;
  score: number;
  /** Frames this track has been matched to a detection. */
  hits: number;
  /** Frames since the track was born. */
  age: number;
}

export type CrossingDirection = 'in' | 'out';

/** One person crossing the counting line. `at` is the frame time in ms. */
export interface CrossingEvent {
  trackId: number;
  direction: CrossingDirection;
  at: number;
}

/** A table's occupancy flipped. */
export interface ZoneChange {
  tableId: string;
  occupied: boolean;
  at: number;
}

/** A window with no counting: the stream stopped, or staff paused it. */
export interface StreamGap {
  start: number;
  end: number;
  reason: 'stream' | 'paused';
}
