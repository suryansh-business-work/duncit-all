/**
 * The constant-velocity Kalman filter ByteTrack (and DeepSORT before it) runs
 * per track, ported from ByteTrack's `kalman_filter.py`.
 *
 * State (8): centre x, centre y, aspect ratio a = w / h, height h, and the
 * velocity of each. Only (x, y, a, h) is measured. Noise scales with the box
 * height, so the same weights work for a person near the camera and far away.
 *
 * Matrices are flat, row-major `number[]` (8×8 = 64 entries): plain arrays
 * cross a worklet boundary, typed arrays and classes do not reliably.
 */

import { itemAt } from './indexed';

const DIM = 8;
const MEASURED = 4;
const STD_POSITION = 1 / 20;
const STD_VELOCITY = 1 / 160;

export interface KalmanTrack {
  /** [x, y, a, h, vx, vy, va, vh] */
  mean: number[];
  /** 8×8 row-major covariance. */
  covariance: number[];
}

function diagonal(values: readonly number[]): number[] {
  'worklet';
  const n = values.length;
  const out = new Array<number>(n * n).fill(0);
  values.forEach((value, i) => {
    out[i * n + i] = value * value;
  });
  return out;
}

/** A new track from its first measurement [x, y, a, h], velocities unknown (0). */
export function kalmanInitiate(measurement: readonly number[]): KalmanTrack {
  'worklet';
  const h = itemAt(measurement, 3);
  const p = 2 * STD_POSITION * h;
  const v = 10 * STD_VELOCITY * h;
  return {
    mean: [itemAt(measurement, 0), itemAt(measurement, 1), itemAt(measurement, 2), h, 0, 0, 0, 0],
    covariance: diagonal([p, p, 1e-2, p, v, v, 1e-5, v]),
  };
}

/** F·P·Fᵀ for F = [[I, I], [0, I]] (dt = 1 frame), without a general matmul. */
function propagate(p: readonly number[]): number[] {
  'worklet';
  const fp = new Array<number>(DIM * DIM);
  for (let r = 0; r < DIM; r++) {
    for (let c = 0; c < DIM; c++) fp[r * DIM + c] = itemAt(p, r * DIM + c) + (r < MEASURED ? itemAt(p, (r + MEASURED) * DIM + c) : 0);
  }
  const out = new Array<number>(DIM * DIM);
  for (let r = 0; r < DIM; r++) {
    for (let c = 0; c < DIM; c++) out[r * DIM + c] = itemAt(fp, r * DIM + c) + (c < MEASURED ? itemAt(fp, r * DIM + c + MEASURED) : 0);
  }
  return out;
}

/**
 * One frame forward. `freezeHeight` zeroes the height velocity first, as
 * ByteTrack does for a track that is currently lost (an unseen box should
 * drift, not grow or shrink without bound).
 */
export function kalmanPredict(track: KalmanTrack, freezeHeight: boolean): KalmanTrack {
  'worklet';
  const m = track.mean.slice();
  if (freezeHeight) m[7] = 0;
  const h = itemAt(m, 3);
  const p = STD_POSITION * h;
  const v = STD_VELOCITY * h;
  const q = diagonal([p, p, 1e-2, p, v, v, 1e-5, v]);
  const mean = m.map((value, i) => (i < MEASURED ? value + itemAt(m, i + MEASURED) : value));
  const covariance = propagate(track.covariance).map((value, i) => value + itemAt(q, i));
  return { mean, covariance };
}

/** Cholesky factor L (lower, row-major n×n) of a symmetric positive-definite matrix. */
function cholesky(s: readonly number[], n: number): number[] {
  'worklet';
  const l = new Array<number>(n * n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = itemAt(s, i * n + j);
      for (let k = 0; k < j; k++) sum -= itemAt(l, i * n + k) * itemAt(l, j * n + k);
      l[i * n + j] = i === j ? Math.sqrt(sum) : sum / itemAt(l, j * n + j);
    }
  }
  return l;
}

/** Solves S·X = B for X (n×cols) given S's Cholesky factor L. */
function choleskySolve(l: readonly number[], b: readonly number[], n: number, cols: number): number[] {
  'worklet';
  const y = new Array<number>(n * cols).fill(0);
  for (let c = 0; c < cols; c++) {
    for (let i = 0; i < n; i++) {
      let sum = itemAt(b, i * cols + c);
      for (let k = 0; k < i; k++) sum -= itemAt(l, i * n + k) * itemAt(y, k * cols + c);
      y[i * cols + c] = sum / itemAt(l, i * n + i);
    }
    for (let i = n - 1; i >= 0; i--) {
      let sum = itemAt(y, i * cols + c);
      for (let k = i + 1; k < n; k++) sum -= itemAt(l, k * n + i) * itemAt(y, k * cols + c);
      y[i * cols + c] = sum / itemAt(l, i * n + i);
    }
  }
  return y;
}

/**
 * Folds a matched measurement [x, y, a, h] into the track.
 *
 * With H = [I 0], the projected covariance is S = P[0:4, 0:4] + R and
 * B = H·P is simply P's first four rows. X = S⁻¹·B gives the Kalman gain
 * K = Xᵀ, so mean' = mean + Xᵀ·(z − H·mean) and P' = P − K·S·Kᵀ = P − Xᵀ·B.
 */
export function kalmanUpdate(track: KalmanTrack, measurement: readonly number[]): KalmanTrack {
  'worklet';
  const { mean, covariance } = track;
  const h = itemAt(mean, 3);
  const r = [STD_POSITION * h, STD_POSITION * h, 1e-1, STD_POSITION * h].map((s) => s * s);
  const s = new Array<number>(MEASURED * MEASURED);
  for (let i = 0; i < MEASURED; i++) {
    for (let j = 0; j < MEASURED; j++) s[i * MEASURED + j] = itemAt(covariance, i * DIM + j) + (i === j ? itemAt(r, i) : 0);
  }
  const b = covariance.slice(0, MEASURED * DIM);
  const x = choleskySolve(cholesky(s, MEASURED), b, MEASURED, DIM);
  const innovation = [0, 1, 2, 3].map((i) => itemAt(measurement, i) - itemAt(mean, i));
  const nextMean = mean.map((value, i) => {
    let gain = 0;
    for (let k = 0; k < MEASURED; k++) gain += itemAt(x, k * DIM + i) * itemAt(innovation, k);
    return value + gain;
  });
  const nextCov = covariance.map((value, idx) => {
    const i = Math.floor(idx / DIM);
    const j = idx % DIM;
    let correction = 0;
    for (let k = 0; k < MEASURED; k++) correction += itemAt(x, k * DIM + i) * itemAt(b, k * DIM + j);
    return value - correction;
  });
  return { mean: nextMean, covariance: nextCov };
}
