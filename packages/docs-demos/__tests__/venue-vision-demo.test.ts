import { describe, expect, it } from 'vitest';
import venueVision from '../src/demos/venue-vision';

/** The camera-analytics demos the Tech portal's Package Documentation runs. */

const demo = (id: string) => {
  const found = venueVision.demos.find((d) => d.id === id);
  if (!found?.compute) throw new Error(`no computed demo ${id}`);
  return { mock: found.mock as Record<string, unknown>, compute: found.compute };
};

describe('venue-vision demos', () => {
  it('registers under the package folder name', () => {
    expect(venueVision.slug).toBe('venue-vision');
    expect(venueVision.demos.map((d) => d.id)).toEqual(['decode', 'door', 'tables', 'fps']);
  });

  it('decode keeps the confident guest and drops the chair and the duplicate box', () => {
    const { mock, compute } = demo('decode');
    const people = compute(mock).People as { score: number }[];
    expect(people.map((p) => p.score)).toEqual([0.91]);
    expect(compute({ ...mock, person_class_id: 56 }).People).toHaveLength(1);
  });

  it('door counts the two guests walking in side by side once each', () => {
    const { mock, compute } = demo('door');
    expect(compute(mock)).toEqual({
      Crossings: ['#1 IN at +700 ms', '#2 IN at +700 ms'],
      Totals: { in: 2, out: 0, insideNow: 2 },
    });
  });

  it('door never counts a guest who only stands on the line', () => {
    const { mock, compute } = demo('door');
    const onTheLine = Array.from({ length: 11 }, (_, i) => [{ x: 0.5, feet_y: 0.5 + (i % 2 === 0 ? 0.01 : -0.01) }]);
    expect(compute({ ...mock, frames: onTheLine })).toEqual({ Crossings: [], Totals: { in: 0, out: 0, insideNow: 0 } });
  });

  it('tables marks the table occupied after the threshold and leaves it occupied when the guests just left', () => {
    const { mock, compute } = demo('tables');
    expect(compute(mock)).toEqual({ Changes: ['T4 occupied at 10 s'] });
    expect(compute({ ...mock, occupied_after_ms: 20_000 })).toEqual({ Changes: [] });
  });

  it('tables frees the table a minute after the last guest was seen', () => {
    const { mock, compute } = demo('tables');
    const guests = [...new Array<number>(12).fill(2), ...new Array<number>(61).fill(0)];
    expect(compute({ ...mock, guests_per_second: guests })).toEqual({ Changes: ['T4 occupied at 10 s', 'T4 vacant at 71 s'] });
  });

  it('fps keeps 15 fps on a cool phone and steps down when it is hot', () => {
    const { mock, compute } = demo('fps');
    expect(compute(mock)).toEqual({ 'Suggested fps': 15 });
    expect(compute({ ...mock, thermal: 'serious' })).toEqual({ 'Suggested fps': 10 });
  });

  it('fps keeps a door camera at 10 fps even when critical, while a tables camera drops to 5', () => {
    const { mock, compute } = demo('fps');
    expect(compute({ ...mock, thermal: 'critical' })).toEqual({ 'Suggested fps': 10 });
    expect(compute({ ...mock, thermal: 'critical', camera: 'tables' })).toEqual({ 'Suggested fps': 5 });
  });
});
