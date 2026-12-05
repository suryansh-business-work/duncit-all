import { average, BOTTLENECK_MIN_LEADS, bottleneckOf, computeFunnel, days, ratio, stintsOf, type FunnelLead, type FunnelStageDef, type FunnelStageRow, type FunnelTransition } from '../../leadFunnel.compute';

/**
 * One lead type's funnel from its leads and their stage history: a lead counts
 * for every stage up to the furthest open stage it reached, lost leads count
 * where they were lost, and stale, timings, win rate and expected wins follow.
 */

const NOW = new Date('2026-12-05T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const def = (name: string, outcome: string, over: Partial<FunnelStageDef> = {}): FunnelStageDef => ({
  id: name.toLowerCase(),
  name,
  tone: 'PRIMARY',
  phase: 'SALES',
  outcome,
  probability: outcome === 'WON' ? 100 : 0,
  target_days: null,
  ...over,
});
const STAGES = [
  def('New', 'OPEN', { phase: 'MARKETING', probability: 10, target_days: 2 }),
  def('Talking', 'OPEN', { probability: 40, target_days: 5 }),
  def('Won', 'WON'),
  def('Lost', 'LOST', { tone: 'ERROR' }),
  def('No answer', 'LOST', { tone: 'NEUTRAL' }),
];
const lead = (id: string, status: string, created = 10): FunnelLead => ({ id, status, created_at: daysAgo(created) });
const move = (lead_id: string, from: string, to: string, ago: number): FunnelTransition => ({ lead_id, from, to, at: daysAgo(ago) });
const row = (result: ReturnType<typeof computeFunnel>, name: string) => {
  const found = result.stages.find((s) => s.name === name);
  if (!found) throw new Error(`no row ${name}`);
  return found;
};

describe('the small helpers', () => {
  it('ratio rounds to three places and is null when there is nothing to divide', () => {
    expect(ratio(1, 3)).toBe(0.333);
    expect(ratio(2, 2)).toBe(1);
    expect(ratio(1, 0)).toBeNull();
  });

  it('days and average round to one place; average is null with no samples', () => {
    expect(days(1.5 * 86_400_000)).toBe(1.5);
    expect(average(10, 3)).toBe(3.3);
    expect(average(10, 0)).toBeNull();
  });

  it('stintsOf: a lead with no history has one running stint in its status since it was added', () => {
    expect(stintsOf(lead('a', 'New', 3), [])).toEqual([{ status: 'New', from: daysAgo(3), to: null }]);
  });

  it('stintsOf: each change ends the stint before it, and the last one is still running', () => {
    const history = [move('a', 'New', 'Talking', 6), move('a', 'Talking', 'Won', 2)];
    expect(stintsOf(lead('a', 'Won', 10), history)).toEqual([
      { status: 'New', from: daysAgo(10), to: daysAgo(6) },
      { status: 'Talking', from: daysAgo(6), to: daysAgo(2) },
      { status: 'Won', from: daysAgo(2), to: null },
    ]);
  });
});

describe('computeFunnel', () => {
  it('counts a lead for every stage it got to, and only a Won lead for Won', () => {
    const leads = [lead('a', 'New', 1), lead('b', 'Talking', 1), lead('c', 'Won', 10)];
    const result = computeFunnel(STAGES, leads, [move('c', 'New', 'Won', 2)], NOW);
    expect(result.stages.map((s) => [s.name, s.reached, s.current])).toEqual([
      ['New', 3, 1],
      ['Talking', 2, 1],
      ['Won', 1, 1],
    ]);
    expect(result.stages.map((s) => [s.conversion_from_previous, s.conversion_from_top, s.drop_off])).toEqual([
      [null, 1, 0],
      [0.667, 0.667, 1],
      [0.5, 0.333, 1],
    ]);
  });

  it('keeps counting a lead for the furthest stage it reached after it went back a step', () => {
    const history = [move('a', 'New', 'Talking', 5), move('a', 'Talking', 'New', 1)];
    const result = computeFunnel(STAGES, [lead('a', 'New')], history, NOW);
    expect([row(result, 'New').current, row(result, 'Talking').reached, row(result, 'Talking').current]).toEqual([1, 1, 0]);
  });

  it('files a lost lead under the open stage it was lost from, and under its own Lost stage', () => {
    const history = [move('a', 'New', 'Talking', 6), move('a', 'Talking', 'No answer', 1)];
    const result = computeFunnel(STAGES, [lead('a', 'No answer'), lead('b', 'Lost')], history, NOW);
    expect(row(result, 'Talking')).toMatchObject({ reached: 1, lost_here: 1, current: 0 });
    // Lost with no history: lost from the first stage.
    expect(row(result, 'New')).toMatchObject({ reached: 2, lost_here: 1 });
    expect(result.lost).toEqual([
      { name: 'Lost', tone: 'ERROR', count: 1 },
      { name: 'No answer', tone: 'NEUTRAL', count: 1 },
    ]);
    expect(result.totals).toMatchObject({ lost: 2, won: 0, open: 0, win_rate: 0, conversion_rate: 0 });
  });

  it('counts a lead whose status is no longer a stage as unstaged only', () => {
    const result = computeFunnel(STAGES, [lead('a', 'Retired stage'), lead('b', 'Won')], [], NOW);
    expect(result.totals).toMatchObject({ leads: 2, unstaged: 1, won: 1, conversion_rate: 1 });
    expect(row(result, 'New').reached).toBe(1);
  });

  it('marks an open lead stale once it waits longer than its stage allows, and never on a stage with no limit', () => {
    const noLimit = STAGES.map((s) => (s.name === 'Talking' ? { ...s, target_days: null } : s));
    const leads = [lead('fresh', 'New', 1), lead('old', 'New', 3), lead('talk', 'Talking', 30)];
    const result = computeFunnel(noLimit, leads, [move('talk', 'New', 'Talking', 20)], NOW);
    expect([row(result, 'New').stale, row(result, 'Talking').stale, result.totals.stale]).toEqual([1, 0, 1]);
  });

  it('measures staleness from when the lead entered its stage, not when it was added', () => {
    const result = computeFunnel(STAGES, [lead('a', 'Talking', 30)], [move('a', 'New', 'Talking', 1)], NOW);
    expect(row(result, 'Talking').stale).toBe(0);
  });

  it('averages the finished stays in each stage, leaving running ones out', () => {
    const history = [move('a', 'New', 'Talking', 8), move('b', 'New', 'Talking', 6), move('a', 'Talking', 'Won', 4)];
    const result = computeFunnel(STAGES, [lead('a', 'Won', 10), lead('b', 'Talking', 10)], history, NOW);
    expect(row(result, 'New')).toMatchObject({ avg_days_in_stage: 3, samples: 2 });
    expect(row(result, 'Talking')).toMatchObject({ avg_days_in_stage: 4, samples: 1 });
    expect(row(result, 'Won')).toMatchObject({ avg_days_in_stage: null, samples: 0 });
  });

  it('reads history in time order whatever order it arrives in', () => {
    const history = [move('a', 'Talking', 'Won', 4), move('a', 'New', 'Talking', 8)];
    const result = computeFunnel(STAGES, [lead('a', 'Won', 10)], history, NOW);
    expect(result.totals).toMatchObject({ avg_days_to_win: 6, win_samples: 1 });
  });

  it('times a win from the day the lead was added, and leaves a win with no history out of the average', () => {
    const result = computeFunnel(STAGES, [lead('a', 'Won', 10), lead('b', 'Won', 3)], [move('a', 'New', 'Won', 4)], NOW);
    expect(result.totals).toMatchObject({ won: 2, avg_days_to_win: 6, win_samples: 1, win_rate: 1 });
  });

  it('expects each open lead to be won at its stage’s win chance', () => {
    const leads = [lead('a', 'New', 1), lead('b', 'Talking', 1), lead('c', 'Talking', 1)];
    expect(computeFunnel(STAGES, leads, [], NOW).totals.expected_wins).toBe(0.9);
  });

  it('counts a lead from its current stage when the log names no stage at all', () => {
    const result = computeFunnel(STAGES, [lead('a', 'Talking')], [move('a', 'Old', 'Older', 3)], NOW);
    expect(row(result, 'Talking')).toMatchObject({ reached: 1, current: 1 });
    expect(row(result, 'New').samples).toBe(0);
  });

  it('answers an empty funnel with nulls, never a made-up rate', () => {
    const result = computeFunnel(STAGES, [], [], NOW);
    expect(result.totals).toMatchObject({ leads: 0, win_rate: null, conversion_rate: null, avg_days_to_win: null, expected_wins: 0 });
    expect(result.stages.every((s) => s.reached === 0)).toBe(true);
    expect(result.bottleneck).toBeNull();
    expect(computeFunnel([], [], [], NOW)).toMatchObject({ stages: [], lost: [], bottleneck: null });
  });
});

describe('bottleneckOf', () => {
  const step = (name: string, reached: number, conversion: number | null): FunnelStageRow =>
    ({ ...def(name, 'OPEN'), reached, conversion_from_previous: conversion }) as FunnelStageRow;

  it('is the step with the lowest conversion, the earlier one on a tie', () => {
    expect(bottleneckOf([step('A', 20, null), step('B', 10, 0.5), step('C', 2, 0.2), step('D', 1, 0.5)])).toBe('C');
    expect(bottleneckOf([step('A', 20, null), step('B', 10, 0.5), step('C', 5, 0.5)])).toBe('B');
  });

  it('ignores a step with too few leads arriving to judge', () => {
    expect(bottleneckOf([step('A', BOTTLENECK_MIN_LEADS - 1, null), step('B', 0, 0)])).toBeNull();
    expect(bottleneckOf([step('A', BOTTLENECK_MIN_LEADS, null), step('B', 0, 0)])).toBe('B');
  });

  it('skips a step with no conversion', () => {
    expect(bottleneckOf([step('A', 10, null), step('B', 0, null)])).toBeNull();
  });
});
