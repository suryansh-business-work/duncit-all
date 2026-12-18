import { clamp01, iou } from './geometry';
import { itemAt } from './indexed';
import type { Box, Detection } from './types';

/**
 * The four output tensors of an EfficientDet-Lite0 TFLite model (the
 * `TFLite_Detection_PostProcess` op), exactly as LiteRT hands them back:
 * typed arrays straight from the interpreter work as they are.
 */
export interface RawDetectorOutputs {
  /** `[N, 4]` flattened: ymin, xmin, ymax, xmax per detection, normalized. */
  boxes: ArrayLike<number>;
  /** `[N]` class index per detection (a float in most exports). */
  classes: ArrayLike<number>;
  /** `[N]` confidence per detection, 0..1. */
  scores: ArrayLike<number>;
  /** How many of the N rows are filled: a scalar, or the 1-element count tensor. */
  count: number | ArrayLike<number>;
}

export interface DecodeConfig {
  /**
   * The class index that means "person". 0 for the TF Hub / Model Maker
   * exports (COCO labels without the background row); 1 for exports whose
   * label map keeps `???` (background) at index 0.
   */
  personClassId: number;
  /**
   * Lowest score kept. Deliberately low (ByteTrack's low-score pass is what
   * keeps a half-hidden person's id), so set the tracker's `trackThresh`, not
   * this, to decide what is confident.
   */
  scoreThreshold: number;
  /** Smallest width AND height (normalized) a person box may have; drops specks. */
  minBoxSize: number;
  /** Two person boxes overlapping more than this (IoU) are one person. */
  nmsIoU: number;
}

export const DEFAULT_DECODE_CONFIG: DecodeConfig = {
  personClassId: 0,
  scoreThreshold: 0.1,
  minBoxSize: 0.01,
  nmsIoU: 0.7,
};

/** How many rows of the tensors are real, never past the end of any of them. */
function rowCount(raw: RawDetectorOutputs): number {
  'worklet';
  // An empty count tensor declares no rows.
  const declared = typeof raw.count === 'number' ? raw.count : (raw.count[0] ?? 0);
  const n = Math.min(Math.floor(declared), raw.scores.length, raw.classes.length, Math.floor(raw.boxes.length / 4));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function boxAt(boxes: ArrayLike<number>, row: number): Box {
  'worklet';
  const o = row * 4;
  return {
    x1: clamp01(itemAt(boxes, o + 1)),
    y1: clamp01(itemAt(boxes, o)),
    x2: clamp01(itemAt(boxes, o + 3)),
    y2: clamp01(itemAt(boxes, o + 2)),
  };
}

function isUsable(box: Box, score: number, config: DecodeConfig): boolean {
  'worklet';
  const sized = box.x2 - box.x1 >= config.minBoxSize && box.y2 - box.y1 >= config.minBoxSize;
  return sized && score >= config.scoreThreshold && score <= 1;
}

/**
 * Class-agnostic non-maximum suppression: highest score first, and any box
 * overlapping an already-kept one by more than `iouThreshold` is dropped.
 * The input is not changed; the result is sorted by score, highest first.
 */
export function nonMaxSuppression(detections: readonly Detection[], iouThreshold: number): Detection[] {
  'worklet';
  const sorted = detections.slice().sort((a, b) => b.score - a.score);
  const kept: Detection[] = [];
  for (const candidate of sorted) {
    if (kept.every((k) => iou(k.box, candidate.box) <= iouThreshold)) kept.push(candidate);
  }
  return kept;
}

/**
 * The model's raw output → the people in this frame: person class only, score
 * at least `scoreThreshold`, boxes clamped to the frame, specks dropped, then
 * NMS. NaN rows (a corrupt tensor) never survive the score/size checks.
 */
export function decodeDetections(raw: RawDetectorOutputs, config: DecodeConfig): Detection[] {
  'worklet';
  const people: Detection[] = [];
  const n = rowCount(raw);
  for (let i = 0; i < n; i++) {
    if (Math.round(itemAt(raw.classes, i)) !== config.personClassId) continue;
    const box = boxAt(raw.boxes, i);
    const score = itemAt(raw.scores, i);
    if (isUsable(box, score, config)) people.push({ box, score });
  }
  return nonMaxSuppression(people, config.nmsIoU);
}
