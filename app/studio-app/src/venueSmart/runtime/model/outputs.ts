import type { RawDetectorOutputs } from '@duncit/venue-vision';

/**
 * The model's four outputs as plain number arrays: small (25 rows), so they
 * cross from the frame thread to the JS thread as they are.
 */
export interface DetectorOutputs {
  boxes: number[];
  classes: number[];
  scores: number[];
  count: number;
}

const isWhole = (values: readonly number[]): boolean => {
  'worklet';
  return values.every((value) => Number.isInteger(value));
};

const inUnitRange = (values: readonly number[]): boolean => {
  'worklet';
  return values.every((value) => value >= 0 && value <= 1);
};

/**
 * Which of the two [1, N] tensors is classes and which is scores. Their order
 * differs between exports (the TF Hub file lists `StatefulPartitionedCall:2`
 * classes before `:1` scores), so they are told apart by content: class ids
 * are whole numbers, scores are fractions in 0..1.
 */
function classesAndScores(a: number[], b: number[]): { classes: number[]; scores: number[] } {
  'worklet';
  // Both whole only when nothing was found (all zeros): then either order decodes to no one.
  const aIsClasses = isWhole(a) && (!isWhole(b) || !inUnitRange(a));
  return aIsClasses ? { classes: a, scores: b } : { classes: b, scores: a };
}

/**
 * The interpreter's output buffers (float32) → boxes, classes, scores and
 * count, whatever order the export lists them in: the one-value tensor is the
 * count, the single longest (4 per row) the boxes. Null when the outputs are
 * not the post-processed detector's four — the frame is skipped, never
 * miscounted.
 */
export function readDetectorOutputs(buffers: readonly ArrayBuffer[]): DetectorOutputs | null {
  'worklet';
  if (buffers.length !== 4) return null;
  const arrays = buffers.map((buffer) => Array.from(new Float32Array(buffer)));
  const count = arrays.find((values) => values.length === 1);
  const others = arrays.filter((values) => values !== count);
  const longest = Math.max(...others.map((values) => values.length));
  const longestOnes = others.filter((values) => values.length === longest);
  const boxes = longestOnes.length === 1 && longest % 4 === 0 ? longestOnes[0] : undefined;
  const [first, second] = others.filter((values) => values !== boxes);
  const countValue = count?.[0];
  if (countValue === undefined || !boxes || !first || !second) return null;
  return { boxes, ...classesAndScores(first, second), count: countValue };
}

/** The outputs as venue-vision's decoder reads them. */
export const asRawOutputs = (outputs: DetectorOutputs): RawDetectorOutputs => ({
  boxes: outputs.boxes,
  classes: outputs.classes,
  scores: outputs.scores,
  count: outputs.count,
});
