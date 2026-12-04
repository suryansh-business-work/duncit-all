import { describe, expect, it } from 'vitest';
import { canReparent, layoutSeats } from '../../../src/pages/team-structure/layout';
import { seat } from './support';

// root ─┬─ a ── a1
//       └─ b
const tree = [seat('root'), seat('a', { parent_id: 'root' }), seat('b', { parent_id: 'root' }), seat('a1', { parent_id: 'a' })];

describe('canReparent', () => {
  it('lets a seat move under another seat that is not its manager or one of its reports', () => {
    expect(canReparent(tree, 'b', 'a')).toBe(true);
    expect(canReparent(tree, 'a1', 'b')).toBe(true);
    expect(canReparent(tree, 'a1', 'root')).toBe(true);
  });

  it('refuses moving a seat under itself or under the manager it already has', () => {
    expect(canReparent(tree, 'a', 'a')).toBe(false);
    expect(canReparent(tree, 'a', 'root')).toBe(false);
  });

  it('refuses moving a seat under one of its own reports, however deep', () => {
    expect(canReparent(tree, 'a', 'a1')).toBe(false);
    expect(canReparent(tree, 'root', 'a1')).toBe(false);
  });

  it('stops walking up a chain that loops, instead of hanging', () => {
    const looped = [seat('x', { parent_id: 'y' }), seat('y', { parent_id: 'x' }), seat('z')];
    expect(canReparent(looped, 'z', 'x')).toBe(true);
  });
});

describe('layoutSeats with a loop in the data', () => {
  it('still places seats that point at each other, at the origin, so none goes missing', () => {
    const placed = layoutSeats([seat('x', { parent_id: 'y' }), seat('y', { parent_id: 'x' })]);
    expect(placed).toEqual([
      { id: 'x', x: 0, y: 0 },
      { id: 'y', x: 0, y: 0 },
    ]);
  });
});
