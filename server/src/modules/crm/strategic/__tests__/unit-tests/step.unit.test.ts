import { configOf } from '../fixtures.upper';
import { progressOf, tasksFor } from '../../strategic.step';
import type { StrategicJobDoc } from '../../strategic.model';

type Progress = Parameters<typeof progressOf>[0];
const at = (over: Partial<Progress>): Progress => ({ status: 'RUNNING', phase: 'LOCATE', cursor: 0, queue: [], tasks: [] as unknown as StrategicJobDoc['tasks'], config: configOf({ targets: ['HOST', 'VENUE'] }), ...over });

describe('tasksFor', () => {
  it('looks for venues on the map first and once on Instagram', () => {
    expect(tasksFor('VENUE', ['board game cafe', 'studio hire'], 'Bengaluru', 5)).toEqual([
      { target: 'VENUE', source: 'INSTAGRAM', query: 'board game cafe Bengaluru', attempts: 0 },
      { target: 'VENUE', source: 'GOOGLE_MAPS', query: 'board game cafe Bengaluru', attempts: 0 },
      { target: 'VENUE', source: 'GOOGLE_MAPS', query: 'studio hire Bengaluru', attempts: 0 },
    ]);
  });

  it('looks for hosts and communities on Instagram first', () => {
    expect(tasksFor('HOST', ['pottery teacher'], 'Pune', 5).map((task) => task.source)).toEqual(['GOOGLE_MAPS', 'INSTAGRAM']);
    expect(tasksFor('COMMUNITY', ['running club'], 'Pune', 5).map((task) => task.source)).toEqual(['GOOGLE_MAPS', 'INSTAGRAM']);
  });

  it('names the city once, leaves it out when unknown, and keeps to its share of searches', () => {
    expect(tasksFor('VENUE', ['Cafe in BENGALURU'], 'Bengaluru', 1)).toEqual([{ target: 'VENUE', source: 'INSTAGRAM', query: 'Cafe in BENGALURU', attempts: 0 }]);
    expect(tasksFor('VENUE', ['cafe'], '', 2).map((task) => task.query)).toEqual(['cafe', 'cafe']);
  });
});

describe('progressOf', () => {
  it('gives every phase an equal share, filled by its own queue', () => {
    expect(progressOf(at({}))).toBe(0);
    expect(progressOf(at({ phase: 'INTERNAL', cursor: 1 }))).toBe(19);
    expect(progressOf(at({ phase: 'PLAN' }))).toBe(25);
    expect(progressOf(at({ phase: 'SYNC', cursor: 1, queue: ['a', 'b'] }))).toBe(56);
  });

  it('says 100 only once the research is complete', () => {
    expect(progressOf(at({ phase: 'DONE' }))).toBe(99);
    expect(progressOf(at({ phase: 'DONE', status: 'COMPLETED' }))).toBe(100);
  });
});
