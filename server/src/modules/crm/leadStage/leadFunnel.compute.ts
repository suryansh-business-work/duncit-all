/**
 * The CRM Leads Funnel for ONE lead type, from the leads and their stage
 * history. PURE (no imports) so every rule here is unit-tested directly.
 *
 * "Reached" is the furthest open stage a lead ever got to — its current stage,
 * any stage its history shows, and for a lost lead the stage it was lost from —
 * so a lead that went back a step still counts for the stage it reached. Only a
 * lead that is Won now counts for the Won stage. Leads whose status is no longer
 * a stage are counted once, as `unstaged`, and never drawn.
 */

export interface FunnelStageDef {
  id: string;
  name: string;
  tone: string;
  phase: string;
  outcome: string;
  probability: number;
  target_days: number | null;
}

export interface FunnelLead {
  id: string;
  status: string;
  created_at: Date;
}

/** One `lead_status` change from the change log. */
export interface FunnelTransition {
  lead_id: string;
  from: string;
  to: string;
  at: Date;
}

export interface FunnelStageRow extends FunnelStageDef {
  current: number;
  reached: number;
  conversion_from_previous: number | null;
  conversion_from_top: number | null;
  drop_off: number;
  lost_here: number;
  stale: number;
  avg_days_in_stage: number | null;
  /** Finished stints behind avg_days_in_stage — what a merge weights by. */
  samples: number;
}

export interface FunnelLostRow { name: string; tone: string; count: number }

export interface FunnelTotals {
  leads: number;
  open: number;
  won: number;
  lost: number;
  unstaged: number;
  stale: number;
  win_rate: number | null;
  conversion_rate: number | null;
  expected_wins: number;
  avg_days_to_win: number | null;
  win_samples: number;
}

export interface FunnelResult {
  stages: FunnelStageRow[];
  lost: FunnelLostRow[];
  totals: FunnelTotals;
  bottleneck: string | null;
}

const DAY_MS = 86_400_000;
/** A stage needs this many leads arriving before its conversion can be called the bottleneck. */
export const BOTTLENECK_MIN_LEADS = 5;

export const ratio = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 1000) / 1000 : null);
export const days = (ms: number): number => Math.round((ms / DAY_MS) * 10) / 10;
export const average = (sum: number, n: number): number | null => (n > 0 ? Math.round((sum / n) * 10) / 10 : null);

interface Stint { status: string; from: Date; to: Date | null }

/** The lead's stays in each status, oldest first; the last one is still running. */
export function stintsOf(lead: FunnelLead, history: FunnelTransition[]): Stint[] {
  if (!history.length) return [{ status: lead.status, from: lead.created_at, to: null }];
  const stints: Stint[] = [{ status: history[0].from, from: lead.created_at, to: history[0].at }];
  history.forEach((change, i) => stints.push({ status: change.to, from: change.at, to: history[i + 1]?.at ?? null }));
  return stints;
}

/** reach: the furthest stage the lead counts for — for a lost lead, the open stage it was lost from. */
interface LeadFacts { reach: number; stints: Stint[] }

function factsOf(lead: FunnelLead, history: FunnelTransition[], position: Map<string, number>, lastOpen: number, wonIndex: number): LeadFacts {
  const stints = stintsOf(lead, history);
  const current = position.get(lead.status);
  const seen = stints.map((s) => position.get(s.status)).filter((n): n is number => n !== undefined && n <= lastOpen);
  const furthestOpen = seen.length ? Math.max(...seen) : null;
  if (current === wonIndex) return { reach: wonIndex, stints };
  if (current !== undefined) return { reach: Math.max(current, furthestOpen ?? 0), stints };
  return { reach: furthestOpen ?? 0, stints };
}

type Row = FunnelStageDef & { current: number; reached: number; lost_here: number; stale: number; daySum: number; samples: number };
type Tally = { leads: number; open: number; won: number; lost: number; unstaged: number; stale: number; expected: number; winDays: number; win_samples: number };

interface Pass {
  rows: Row[];
  position: Map<string, number>;
  lostNames: Set<string>;
  lostCounts: Map<string, number>;
  totals: Tally;
  wonIndex: number;
  lastOpen: number;
  now: Date;
}

function groupHistory(transitions: FunnelTransition[]): Map<string, FunnelTransition[]> {
  const byLead = new Map<string, FunnelTransition[]>();
  for (const t of [...transitions].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const list = byLead.get(t.lead_id) ?? [];
    list.push(t);
    byLead.set(t.lead_id, list);
  }
  return byLead;
}

/** Counts the lead for every stage up to the furthest it reached, and its finished stints for the stage timings. */
function addJourney(pass: Pass, facts: LeadFacts): void {
  for (let i = 0; i <= facts.reach; i += 1) pass.rows[i].reached += 1;
  for (const stint of facts.stints) {
    const at = pass.position.get(stint.status);
    if (at === undefined || !stint.to) continue;
    pass.rows[at].daySum += stint.to.getTime() - stint.from.getTime();
    pass.rows[at].samples += 1;
  }
}

function addLost(pass: Pass, lead: FunnelLead, facts: LeadFacts): void {
  pass.totals.lost += 1;
  pass.lostCounts.set(lead.status, (pass.lostCounts.get(lead.status) ?? 0) + 1);
  pass.rows[facts.reach].lost_here += 1;
}

function addWon(pass: Pass, lead: FunnelLead, history: FunnelTransition[]): void {
  pass.totals.won += 1;
  // The last time the lead reached its won stage (ES2022 has no findLast).
  let winAt: Date | undefined;
  for (const t of history) if (t.to === lead.status) winAt = t.at;
  if (!winAt) return;
  pass.totals.winDays += winAt.getTime() - lead.created_at.getTime();
  pass.totals.win_samples += 1;
}

function addOpen(pass: Pass, row: Row, facts: LeadFacts): void {
  pass.totals.open += 1;
  pass.totals.expected += row.probability / 100;
  const [current] = facts.stints.slice(-1);
  const enteredAt = current.from;
  if (row.target_days && pass.now.getTime() - enteredAt.getTime() > row.target_days * DAY_MS) {
    row.stale += 1;
    pass.totals.stale += 1;
  }
}

function tallyLead(pass: Pass, lead: FunnelLead, history: FunnelTransition[]): void {
  const isLost = pass.lostNames.has(lead.status);
  const at = pass.position.get(lead.status);
  if (at === undefined && !isLost) {
    pass.totals.unstaged += 1;
    return;
  }
  const facts = factsOf(lead, history, pass.position, pass.lastOpen, pass.wonIndex);
  addJourney(pass, facts);
  if (at === undefined) {
    addLost(pass, lead, facts);
    return;
  }
  const row = pass.rows[at];
  row.current += 1;
  if (row.outcome === 'WON') addWon(pass, lead, history);
  else addOpen(pass, row, facts);
}

/** The type's funnel; `now` decides how long the stints still running have lasted. */
export function computeFunnel(stages: FunnelStageDef[], leads: FunnelLead[], transitions: FunnelTransition[], now: Date): FunnelResult {
  const path = stages.filter((s) => s.outcome !== 'LOST');
  const lostStages = stages.filter((s) => s.outcome === 'LOST');
  const pass: Pass = {
    rows: path.map((s) => ({ ...s, current: 0, reached: 0, lost_here: 0, stale: 0, daySum: 0, samples: 0 })),
    position: new Map(path.map((s, i) => [s.name, i])),
    lostNames: new Set(lostStages.map((s) => s.name)),
    lostCounts: new Map(),
    totals: { leads: leads.length, open: 0, won: 0, lost: 0, unstaged: 0, stale: 0, expected: 0, winDays: 0, win_samples: 0 },
    wonIndex: path.findIndex((s) => s.outcome === 'WON'),
    lastOpen: path.map((s) => s.outcome).lastIndexOf('OPEN'),
    now,
  };
  const byLead = groupHistory(transitions);
  for (const lead of leads) tallyLead(pass, lead, byLead.get(lead.id) ?? []);
  const { rows, totals, lostCounts } = pass;

  const top = rows[0]?.reached ?? 0;
  const stageRows: FunnelStageRow[] = rows.map(({ daySum, ...row }, i) => ({
    ...row,
    conversion_from_previous: i === 0 ? null : ratio(row.reached, rows[i - 1].reached),
    conversion_from_top: ratio(row.reached, top),
    drop_off: i === 0 ? 0 : rows[i - 1].reached - row.reached,
    avg_days_in_stage: average(daySum / DAY_MS, row.samples),
  }));
  return {
    stages: stageRows,
    lost: lostStages.map((s) => ({ name: s.name, tone: s.tone, count: lostCounts.get(s.name) ?? 0 })),
    totals: finishTotals(totals),
    bottleneck: bottleneckOf(stageRows),
  };
}

function finishTotals(t: Tally): FunnelTotals {
  return {
    leads: t.leads,
    open: t.open,
    won: t.won,
    lost: t.lost,
    unstaged: t.unstaged,
    stale: t.stale,
    win_rate: ratio(t.won, t.won + t.lost),
    conversion_rate: ratio(t.won, t.leads - t.unstaged),
    expected_wins: Math.round(t.expected * 10) / 10,
    avg_days_to_win: average(t.winDays / DAY_MS, t.win_samples),
    win_samples: t.win_samples,
  };
}

/** The step with the lowest conversion among those with enough leads arriving; ties go to the earlier stage. */
export function bottleneckOf(rows: FunnelStageRow[]): string | null {
  let worst: { name: string; rate: number } | null = null;
  for (const [i, row] of rows.entries()) {
    const rate = row.conversion_from_previous;
    if (i === 0 || rate === null || rows[i - 1].reached < BOTTLENECK_MIN_LEADS) continue;
    if (worst === null || rate < worst.rate) worst = { name: row.name, rate };
  }
  return worst?.name ?? null;
}
