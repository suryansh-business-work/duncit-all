import { itemAt } from './indexed';
import type { AnchorPoint, Box, Point } from './types';

/** Clamps a coordinate into the frame (0..1). */
export function clamp01(value: number): number {
  'worklet';
  return Math.min(1, Math.max(0, value));
}

/** Intersection over union of two boxes, 0 (apart) .. 1 (identical). */
export function iou(a: Box, b: Box): number {
  'worklet';
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  const union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter;
  return inter / union;
}

/** The point that stands for a person: bottom-centre (`feet`) or the box centre. */
export function anchorOf(box: Box, anchor: AnchorPoint): Point {
  'worklet';
  const x = (box.x1 + box.x2) / 2;
  return { x, y: anchor === 'feet' ? box.y2 : (box.y1 + box.y2) / 2 };
}

/**
 * Even-odd ray casting. A polygon with fewer than three corners has no inside.
 * A point exactly on an edge may land either way — table zones are drawn with
 * room to spare, so that never decides an occupancy.
 */
export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
  'worklet';
  let inside = false;
  if (polygon.length < 3) return inside;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = itemAt(polygon, i);
    const b = itemAt(polygon, j);
    const crosses = a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}
