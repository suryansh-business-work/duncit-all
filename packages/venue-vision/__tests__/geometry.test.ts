import { describe, expect, it } from 'vitest';
import { anchorOf, clamp01, iou, pointInPolygon } from '../src/geometry';

describe('clamp01', () => {
  it('keeps a coordinate inside the frame and passes in-frame values through', () => {
    expect(clamp01(-0.2)).toBe(0);
    expect(clamp01(1.3)).toBe(1);
    expect(clamp01(0.42)).toBeCloseTo(0.42, 12);
  });
});

describe('iou', () => {
  const a = { x1: 0, y1: 0, x2: 0.4, y2: 0.4 };

  it('is 1 for the same box and 0 for boxes that do not overlap', () => {
    expect(iou(a, a)).toBe(1);
    expect(iou(a, { x1: 0.5, y1: 0.5, x2: 0.9, y2: 0.9 })).toBe(0);
  });

  it('is 0 for boxes that only touch along an edge', () => {
    expect(iou(a, { x1: 0.4, y1: 0, x2: 0.8, y2: 0.4 })).toBe(0);
    expect(iou(a, { x1: 0, y1: 0.4, x2: 0.4, y2: 0.8 })).toBe(0);
  });

  it('is intersection over union for a partial overlap', () => {
    // Half of a overlaps an equal box: 0.08 / (0.16 + 0.16 − 0.08).
    expect(iou(a, { x1: 0.2, y1: 0, x2: 0.6, y2: 0.4 })).toBeCloseTo(1 / 3, 10);
  });
});

describe('anchorOf', () => {
  const box = { x1: 0.2, y1: 0.1, x2: 0.4, y2: 0.7 };

  it('uses the bottom-centre for feet and the middle for center', () => {
    const feet = anchorOf(box, 'feet');
    expect(feet.x).toBeCloseTo(0.3, 12);
    expect(feet.y).toBeCloseTo(0.7, 12);
    expect(anchorOf(box, 'center').y).toBeCloseTo(0.4, 10);
  });
});

describe('pointInPolygon', () => {
  const square = [
    { x: 0.2, y: 0.2 },
    { x: 0.6, y: 0.2 },
    { x: 0.6, y: 0.6 },
    { x: 0.2, y: 0.6 },
  ];
  // An L shape: the notch at the top-right is outside.
  const ell = [
    { x: 0, y: 0 },
    { x: 0.3, y: 0 },
    { x: 0.3, y: 0.3 },
    { x: 0.6, y: 0.3 },
    { x: 0.6, y: 0.6 },
    { x: 0, y: 0.6 },
  ];

  it('finds a point inside and rejects one outside', () => {
    expect(pointInPolygon({ x: 0.4, y: 0.4 }, square)).toBe(true);
    expect(pointInPolygon({ x: 0.7, y: 0.4 }, square)).toBe(false);
  });

  it('handles a concave table zone', () => {
    expect(pointInPolygon({ x: 0.1, y: 0.1 }, ell)).toBe(true);
    expect(pointInPolygon({ x: 0.5, y: 0.1 }, ell)).toBe(false);
    expect(pointInPolygon({ x: 0.5, y: 0.5 }, ell)).toBe(true);
  });

  it('gives a zone of fewer than three corners no inside', () => {
    expect(pointInPolygon({ x: 0.4, y: 0.2 }, square.slice(0, 2))).toBe(false);
    expect(pointInPolygon({ x: 0.4, y: 0.2 }, [])).toBe(false);
  });
});
