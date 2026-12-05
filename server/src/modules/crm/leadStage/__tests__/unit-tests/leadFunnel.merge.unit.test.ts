import type { FunnelResult, FunnelStageRow, FunnelTotals } from '../../leadFunnel.compute';
import { mergeFunnels, mergeOrder } from '../../leadFunnel.merge';

/**
 * "All lead types": funnels folded into one. Stages meet by name, every Won
 * stage is one final step, and a type without some stage passes its leads
 * through it, so the merged funnel never widens going down.
 */

const stage = (name: string, reached: number, over: Partial<FunnelStageRow> = {}): FunnelStageRow => ({
  id: name.toLowerCase(),
  name,
  tone: 'PRIMARY',
  phase: 'SALES',
  outcome: 'OPEN',
  probability: 20,
  target_days: 7,
  current: 0,
  reached,
  conversion_from_previous: null,
  conversion_from_top: null,
  drop_off: 0,
  lost_here: 0,
  stale: 0,
  avg_days_in_stage: null,
  samples: 0,
  ...over,
});
const totals = (over: Partial<FunnelTotals> = {}): FunnelTotals => ({
  leads: 0, open: 0, won: 0, lost: 0, unstaged: 0, stale: 0, win_rate: null, conversion_rate: null, expected_wins: 0, avg_days_to_win: null, win_samples: 0, ...over,
});
const funnel = (stages: FunnelStageRow[], over: Partial<FunnelResult> = {}): FunnelResult => ({ stages, lost: [], totals: totals(), bottleneck: null, ...over });

describe('mergeOrder', () => {
  it('keeps one order every list agrees with', () => {
    expect(mergeOrder([['new', 'talk', 'won'], ['new', 'visit', 'talk', 'won']])).toEqual(['new', 'visit', 'talk', 'won']);
  });

  it('puts a stage new to the order right after the stage before it in its own list', () => {
    expect(mergeOrder([['new', 'won'], ['new', 'qualified', 'won'], ['brief', 'new']])).toEqual(['brief', 'new', 'qualified', 'won']);
  });

  it('is empty for no lists', () => {
    expect(mergeOrder([])).toEqual([]);
  });
});

describe('mergeFunnels', () => {
  const venue = funnel(
    [
      stage('New', 10, { current: 4, stale: 1, avg_days_in_stage: 2, samples: 2 }),
      stage('Talking', 6, { current: 3, lost_here: 1 }),
      stage('Won', 3, { id: 'w1', outcome: 'WON', current: 3, probability: 100, target_days: null }),
    ],
    { lost: [{ name: 'Lost', tone: 'ERROR', count: 2 }], totals: totals({ leads: 12, open: 7, won: 3, lost: 2, stale: 1, expected_wins: 2, avg_days_to_win: 10, win_samples: 2 }) }
  );
  const host = funnel(
    [
      stage('new', 8, { current: 2, avg_days_in_stage: 5, samples: 1 }),
      stage('Qualified', 5, { current: 3, stale: 2 }),
      stage('Talking', 4, { current: 2 }),
      stage('Signed up', 2, { id: 'w2', outcome: 'WON', current: 2, probability: 100 }),
    ],
    { lost: [{ name: 'lost', tone: 'ERROR', count: 1 }, { name: 'No answer', tone: 'NEUTRAL', count: 3 }], totals: totals({ leads: 12, open: 7, won: 2, lost: 4, unstaged: 1, stale: 2, expected_wins: 1.5, avg_days_to_win: 4, win_samples: 1 }) }
  );
  const merged = mergeFunnels([venue, host]);

  it('meets stages by name in one order, with every Won stage as one final step named for all of them', () => {
    expect(merged.stages.map((s) => [s.id, s.name])).toEqual([
      ['new', 'New'],
      ['qualified', 'Qualified'],
      ['talking', 'Talking'],
      ['WON', 'Won / Signed up'],
    ]);
  });

  it('passes a type’s leads through a stage it does not have, so the funnel never widens', () => {
    // Venue has no Qualified: its 6 leads that reached Talking count there.
    expect(merged.stages.map((s) => s.reached)).toEqual([18, 11, 10, 5]);
    expect(merged.stages.map((s) => s.drop_off)).toEqual([0, 7, 1, 5]);
    expect(merged.stages.map((s) => s.conversion_from_previous)).toEqual([null, 0.611, 0.909, 0.5]);
    expect(merged.stages.map((s) => s.conversion_from_top)).toEqual([1, 0.611, 0.556, 0.278]);
  });

  it('adds the counts only where a type has the stage', () => {
    expect(merged.stages.map((s) => [s.current, s.stale, s.lost_here])).toEqual([
      [6, 1, 0],
      [3, 2, 0],
      [5, 0, 1],
      [5, 0, 0],
    ]);
  });

  it('weights each stage’s average stay by how many stays it rests on', () => {
    // (2 days × 2 + 5 days × 1) / 3
    expect(merged.stages[0]).toMatchObject({ avg_days_in_stage: 3, samples: 3 });
    expect(merged.stages[1]).toMatchObject({ avg_days_in_stage: null, samples: 0 });
  });

  it('meets Lost stages by name and keeps the rest apart', () => {
    expect(merged.lost).toEqual([
      { name: 'Lost', tone: 'ERROR', count: 3 },
      { name: 'No answer', tone: 'NEUTRAL', count: 3 },
    ]);
  });

  it('sums the totals and works the rates out again from the sums', () => {
    expect(merged.totals).toEqual({
      leads: 24,
      open: 14,
      won: 5,
      lost: 6,
      unstaged: 1,
      stale: 3,
      win_rate: 0.455,
      conversion_rate: 0.217,
      expected_wins: 3.5,
      avg_days_to_win: 8,
      win_samples: 3,
    });
  });

  it('finds the bottleneck on the merged steps', () => {
    expect(merged.bottleneck).toBe('Won / Signed up');
  });

  it('counts nothing for a type that has no stage from that point on', () => {
    const noWon = funnel([stage('New', 4)]);
    const result = mergeFunnels([noWon, funnel([stage('New', 2), stage('Won', 1, { outcome: 'WON' })])]);
    expect(result.stages.map((s) => [s.name, s.reached])).toEqual([
      ['New', 6],
      ['Won', 1],
    ]);
  });

  it('answers no funnels with an empty one', () => {
    expect(mergeFunnels([])).toEqual({
      stages: [],
      lost: [],
      totals: { leads: 0, open: 0, won: 0, lost: 0, unstaged: 0, stale: 0, win_rate: null, conversion_rate: null, expected_wins: 0, avg_days_to_win: null, win_samples: 0 },
      bottleneck: null,
    });
  });
});
