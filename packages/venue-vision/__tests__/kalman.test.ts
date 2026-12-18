import { describe, expect, it } from 'vitest';
import { kalmanInitiate, kalmanPredict, kalmanUpdate } from '../src/kalman';
import type { KalmanTrack } from '../src/kalman';
import { itemAt } from '../src/indexed';

const at = (kf: KalmanTrack, r: number, c: number) => itemAt(kf.covariance, r * 8 + c);

describe('kalmanInitiate', () => {
  it('starts at the measurement with zero velocity and height-scaled uncertainty', () => {
    const kf = kalmanInitiate([0.5, 0.4, 0.4, 0.3]);
    expect(kf.mean).toEqual([0.5, 0.4, 0.4, 0.3, 0, 0, 0, 0]);
    // (2 · 1/20 · h)² for position, (10 · 1/160 · h)² for velocity.
    expect(at(kf, 0, 0)).toBeCloseTo((0.1 * 0.3) ** 2, 12);
    expect(at(kf, 4, 4)).toBeCloseTo((0.0625 * 0.3) ** 2, 12);
    expect(at(kf, 0, 1)).toBe(0);
  });
});

describe('kalmanPredict', () => {
  it('moves the box by its velocity and grows the uncertainty', () => {
    const kf = { ...kalmanInitiate([0.5, 0.4, 0.4, 0.3]) };
    kf.mean = [0.5, 0.4, 0.4, 0.3, 0.02, -0.01, 0, 0.005];
    const next = kalmanPredict(kf, false);
    expect(next.mean[0]).toBeCloseTo(0.52, 12);
    expect(next.mean[1]).toBeCloseTo(0.39, 12);
    expect(next.mean[3]).toBeCloseTo(0.305, 12);
    expect(at(next, 0, 0)).toBeGreaterThan(at(kf, 0, 0));
    // Position and velocity become correlated after a step.
    expect(at(next, 0, 4)).toBeGreaterThan(0);
    expect(at(next, 0, 4)).toBeCloseTo(at(next, 4, 0), 15);
  });

  it('freezes the height of a lost track instead of letting it grow', () => {
    const kf = { ...kalmanInitiate([0.5, 0.4, 0.4, 0.3]) };
    kf.mean = [0.5, 0.4, 0.4, 0.3, 0, 0, 0, 0.05];
    const next = kalmanPredict(kf, true);
    expect(next.mean[3]).toBeCloseTo(0.3, 12);
    expect(next.mean[7]).toBe(0);
    expect(kf.mean[7]).toBeCloseTo(0.05, 12);
  });
});

describe('kalmanUpdate', () => {
  it('pulls the state towards the measurement and shrinks the uncertainty', () => {
    const kf = kalmanPredict(kalmanInitiate([0.5, 0.4, 0.4, 0.3]), false);
    const next = kalmanUpdate(kf, [0.54, 0.4, 0.4, 0.3]);
    expect(next.mean[0]).toBeGreaterThan(0.5);
    expect(next.mean[0]).toBeLessThan(0.54);
    expect(next.mean[4]).toBeGreaterThan(0);
    expect(at(next, 0, 0)).toBeLessThan(at(kf, 0, 0));
    // A covariance stays symmetric.
    expect(at(next, 0, 4)).toBeCloseTo(at(next, 4, 0), 15);
  });

  it('learns a walking speed, so the prediction lands where the person will be', () => {
    let kf = kalmanInitiate([0.1, 0.5, 0.4, 0.3]);
    for (let frame = 1; frame <= 15; frame++) {
      kf = kalmanUpdate(kalmanPredict(kf, false), [0.1 + 0.03 * frame, 0.5, 0.4, 0.3]);
    }
    expect(kf.mean[4]).toBeCloseTo(0.03, 2);
    expect(kalmanPredict(kf, false).mean[0]).toBeCloseTo(0.1 + 0.03 * 16, 2);
  });
});
