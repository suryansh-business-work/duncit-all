import { describe, expect, it } from 'vitest';
import { decodeDetections, DEFAULT_DECODE_CONFIG, nonMaxSuppression } from '../src/detections';
import type { RawDetectorOutputs } from '../src/detections';
import { itemAt } from '../src/indexed';
import { det, personBox, rawOutputs } from './helpers';

const config = DEFAULT_DECODE_CONFIG;

describe('decodeDetections', () => {
  it('reads ymin, xmin, ymax, xmax rows into person boxes', () => {
    const box = personBox(0.5, 0.8);
    const person = itemAt(decodeDetections(rawOutputs([{ box, score: 0.8 }]), config), 0);
    expect(person.score).toBeCloseTo(0.8, 6);
    expect(person.box.x1).toBeCloseTo(box.x1, 6);
    expect(person.box.y1).toBeCloseTo(box.y1, 6);
    expect(person.box.x2).toBeCloseTo(box.x2, 6);
    expect(person.box.y2).toBeCloseTo(box.y2, 6);
  });

  it('keeps only the person class, and honours a label map with background at 0', () => {
    const raw = rawOutputs([
      { box: personBox(0.2, 0.6), cls: 0 },
      { box: personBox(0.6, 0.6), cls: 1 },
      { box: personBox(0.85, 0.6), cls: 62 },
    ]);
    expect(decodeDetections(raw, config).map((d) => Math.round(d.box.x1 * 100))).toEqual([14]);
    expect(decodeDetections(raw, { ...config, personClassId: 1 }).map((d) => Math.round(d.box.x1 * 100))).toEqual([54]);
  });

  it('drops scores below the threshold and scores that are not probabilities', () => {
    const raw = rawOutputs([
      { box: personBox(0.2, 0.6), score: 0.09 },
      { box: personBox(0.5, 0.6), score: 0.1 },
      { box: personBox(0.8, 0.6), score: 1.5 },
    ]);
    const kept = decodeDetections(raw, config);
    expect(kept).toHaveLength(1);
    expect(itemAt(kept, 0).score).toBeCloseTo(0.1, 6);
  });

  it('clamps a box that runs off the frame', () => {
    const raw = rawOutputs([{ box: { x1: -0.1, y1: 0.7, x2: 0.15, y2: 1.2 } }]);
    const person = itemAt(decodeDetections(raw, config), 0);
    expect(person.box.x1).toBe(0);
    expect(person.box.y2).toBe(1);
  });

  it('drops boxes narrower or shorter than minBoxSize', () => {
    const raw = rawOutputs([
      { box: { x1: 0.5, y1: 0.5, x2: 0.505, y2: 0.8 } },
      { box: { x1: 0.2, y1: 0.5, x2: 0.4, y2: 0.505 } },
      { box: personBox(0.8, 0.9) },
    ]);
    expect(decodeDetections(raw, config)).toHaveLength(1);
  });

  it('merges two boxes on the same person (NMS) and keeps the more confident', () => {
    const raw = rawOutputs([
      { box: personBox(0.5, 0.8), score: 0.6 },
      { box: personBox(0.505, 0.8), score: 0.95 },
      { box: personBox(0.2, 0.8), score: 0.7 },
    ]);
    const kept = decodeDetections(raw, config);
    expect(kept.map((d) => Number(d.score.toFixed(2)))).toEqual([0.95, 0.7]);
  });

  it('reads only `count` rows, and never past the end of a shorter tensor', () => {
    const raw = rawOutputs([{ box: personBox(0.2, 0.8) }, { box: personBox(0.6, 0.8) }]);
    expect(decodeDetections({ ...raw, count: 1 }, config)).toHaveLength(1);
    expect(decodeDetections({ ...raw, count: 25 }, config)).toHaveLength(2);
    expect(decodeDetections({ ...raw, scores: Float32Array.of(0.9) }, config)).toHaveLength(1);
  });

  it('treats a missing or corrupt count as no detections', () => {
    const raw = rawOutputs([{ box: personBox(0.2, 0.8) }]);
    expect(decodeDetections({ ...raw, count: Number.NaN }, config)).toEqual([]);
    expect(decodeDetections({ ...raw, count: new Float32Array(0) }, config)).toEqual([]);
    expect(decodeDetections({ ...raw, count: -3 }, config)).toEqual([]);
  });

  it('never lets a NaN row through', () => {
    const raw: RawDetectorOutputs = {
      boxes: Float32Array.of(Number.NaN, 0.1, 0.9, 0.3, 0.2, 0.5, 0.8, 0.7),
      classes: Float32Array.of(0, 0),
      scores: Float32Array.of(0.9, Number.NaN),
      count: 2,
    };
    expect(decodeDetections(raw, config)).toEqual([]);
  });
});

describe('nonMaxSuppression', () => {
  it('sorts by score and leaves the input untouched', () => {
    const input = [det(personBox(0.2, 0.8), 0.5), det(personBox(0.7, 0.8), 0.9)];
    const kept = nonMaxSuppression(input, 0.5);
    expect(kept.map((d) => d.score)).toEqual([0.9, 0.5]);
    expect(input.map((d) => d.score)).toEqual([0.5, 0.9]);
  });

  it('keeps two overlapping people when their overlap is below the threshold', () => {
    const a = det(personBox(0.5, 0.8), 0.9);
    const b = det(personBox(0.56, 0.8), 0.8);
    expect(nonMaxSuppression([a, b], 0.7)).toHaveLength(2);
    expect(nonMaxSuppression([a, b], 0.2)).toEqual([a]);
  });
});
