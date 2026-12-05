import { average, bottleneckOf, ratio, type FunnelLostRow, type FunnelResult, type FunnelStageRow, type FunnelTotals } from './leadFunnel.compute';
import { stageKey } from './leadStage.rules';

/**
 * "All lead types": every type's funnel folded into one. Stages are matched by
 * name; each type's Won stage is the same final step whatever it is called. A
 * type that has no stage of some name passes its leads straight through it (it
 * counts the leads that reached its next stage), so the merged funnel never
 * widens going down.
 */

const WON_KEY = '\u0000won';
const keyOf = (row: Pick<FunnelStageRow, 'name' | 'outcome'>) => (row.outcome === 'WON' ? WON_KEY : stageKey(row.name));

/** One order every list agrees with: a stage new to the order goes right after the stage before it in its own list. */
export function mergeOrder(lists: string[][]): string[] {
  const order: string[] = [];
  for (const list of lists) {
    let insertAt = 0;
    for (const key of list) {
      const found = order.indexOf(key);
      if (found >= 0) {
        insertAt = found + 1;
        continue;
      }
      order.splice(insertAt, 0, key);
      insertAt += 1;
    }
  }
  return order;
}

/** What a type contributes to stage `index` of the merged order: its own count, or the next stage it has. */
function reachedFor(rows: Map<string, FunnelStageRow>, order: string[], index: number): number {
  for (let i = index; i < order.length; i += 1) {
    const row = rows.get(order[i]);
    if (row) return row.reached;
  }
  return 0;
}

function mergedDef(key: string, results: FunnelResult[]): FunnelStageRow {
  const all = results.flatMap((r) => r.stages.filter((s) => keyOf(s) === key));
  const first = all[0];
  const name = key === WON_KEY ? [...new Set(all.map((s) => s.name))].join(' / ') : first.name;
  return { ...first, id: key === WON_KEY ? 'WON' : first.id, name, current: 0, reached: 0, lost_here: 0, stale: 0, samples: 0, drop_off: 0, avg_days_in_stage: null, conversion_from_previous: null, conversion_from_top: null };
}

function mergeStages(results: FunnelResult[]): FunnelStageRow[] {
  const byType = results.map((r) => new Map(r.stages.map((s) => [keyOf(s), s])));
  const order = mergeOrder(results.map((r) => r.stages.map(keyOf)));
  const rows = order.map((key, index) => {
    const row = mergedDef(key, results);
    let daySum = 0;
    for (const stages of byType) {
      row.reached += reachedFor(stages, order, index);
      const own = stages.get(key);
      if (!own) continue;
      row.current += own.current;
      row.lost_here += own.lost_here;
      row.stale += own.stale;
      row.samples += own.samples;
      daySum += (own.avg_days_in_stage ?? 0) * own.samples;
    }
    return { ...row, avg_days_in_stage: average(daySum, row.samples) };
  });
  const top = rows[0]?.reached ?? 0;
  return rows.map((row, i) => ({
    ...row,
    conversion_from_previous: i === 0 ? null : ratio(row.reached, rows[i - 1].reached),
    conversion_from_top: ratio(row.reached, top),
    drop_off: i === 0 ? 0 : rows[i - 1].reached - row.reached,
  }));
}

function mergeLost(results: FunnelResult[]): FunnelLostRow[] {
  const merged = new Map<string, FunnelLostRow>();
  for (const row of results.flatMap((r) => r.lost)) {
    const key = stageKey(row.name);
    const seen = merged.get(key);
    merged.set(key, seen ? { ...seen, count: seen.count + row.count } : { ...row });
  }
  return [...merged.values()];
}

function mergeTotals(results: FunnelResult[]): FunnelTotals {
  const sum = (pick: (t: FunnelTotals) => number) => results.reduce((n, r) => n + pick(r.totals), 0);
  const won = sum((t) => t.won);
  const lost = sum((t) => t.lost);
  const leads = sum((t) => t.leads);
  const unstaged = sum((t) => t.unstaged);
  const winSamples = sum((t) => t.win_samples);
  return {
    leads,
    open: sum((t) => t.open),
    won,
    lost,
    unstaged,
    stale: sum((t) => t.stale),
    win_rate: ratio(won, won + lost),
    conversion_rate: ratio(won, leads - unstaged),
    expected_wins: Math.round(sum((t) => t.expected_wins) * 10) / 10,
    avg_days_to_win: average(sum((t) => (t.avg_days_to_win ?? 0) * t.win_samples), winSamples),
    win_samples: winSamples,
  };
}

export function mergeFunnels(results: FunnelResult[]): FunnelResult {
  const stages = mergeStages(results);
  return { stages, lost: mergeLost(results), totals: mergeTotals(results), bottleneck: bottleneckOf(stages) };
}
