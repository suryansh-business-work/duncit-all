import type { RawDetectorOutputs } from '../src/detections';
import type { Box, Detection, Track } from '../src/types';

/** A standing person seen from an angled wall camera: feet at (cx, feetY). */
export function personBox(cx: number, feetY: number, w = 0.12, h = 0.3): Box {
  return { x1: cx - w / 2, y1: feetY - h, x2: cx + w / 2, y2: feetY };
}

export function det(box: Box, score = 0.9): Detection {
  return { box, score };
}

export interface RawPerson {
  box: Box;
  score?: number;
  cls?: number;
}

/**
 * The four EfficientDet-Lite0 output tensors for these rows, as LiteRT returns
 * them: Float32Arrays, boxes as ymin, xmin, ymax, xmax.
 */
export function rawOutputs(people: readonly RawPerson[]): RawDetectorOutputs {
  const boxes = new Float32Array(people.length * 4);
  people.forEach((p, i) => boxes.set([p.box.y1, p.box.x1, p.box.y2, p.box.x2], i * 4));
  return {
    boxes,
    classes: Float32Array.from(people.map((p) => p.cls ?? 0)),
    scores: Float32Array.from(people.map((p) => p.score ?? 0.9)),
    count: Float32Array.of(people.length),
  };
}

/** A confirmed track at this box, for driving the counting stages directly. */
export function track(id: number, box: Box): Track {
  return { id, box, score: 0.9, hits: 5, age: 5 };
}

/** Evenly spaced values from `from` to `to` inclusive, `steps` + 1 of them. */
export function ramp(from: number, to: number, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
}
