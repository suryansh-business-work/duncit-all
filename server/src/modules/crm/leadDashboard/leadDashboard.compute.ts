import { PRIORITIES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { average, ratio } from '@modules/crm/leadStage/leadFunnel.compute';
import { mergeOrder } from '@modules/crm/leadStage/leadFunnel.merge';
import type { PublicStage } from '@modules/crm/leadStage/leadStage.service';

/**
 * CRM › Leads › Leads Dashboard: every lead type's facets folded into one
 * report. Pure — the service reads, this adds up.
 */

/** A blank value (no source, no city) and the long tail past the top ones. */
export const NONE_KEY = '__none';
export const OTHER_KEY = '__other';
/** Sources, cities and owners each show their top ten. */
export const TOP = 10;

export const BAND_KEYS = ['B0', 'B1', 'B2', 'B3', 'B4'] as const;
export const UNSCORED_KEY = 'UNSCORED';
export const FOLLOW_UP_KEYS = ['OVERDUE', 'TODAY', 'UPCOMING', 'NONE'] as const;
export const AGE_KEYS = ['D0_7', 'D8_30', 'D31_90', 'D90_PLUS'] as const;
/** Highest first, as a team reads a priority list. */
const PRIORITY_ORDER = [...PRIORITIES].reverse();

export interface Tally {
  _id: string | number | null;
  count: number;
}

export interface FacetSummary {
  total: number;
  open: number;
  won: number;
  lost: number;
  unassigned: number;
  high_priority: number;
  overdue: number;
  scored: number;
  score_sum: number;
  qualified: number;
  with_phone: number;
  with_email: number;
  with_instagram: number;
  with_website: number;
}

export interface FacetOwner {
  _id: string;
  name?: string | null;
  total: number;
  open: number;
  won: number;
  overdue: number;
}

export interface DashboardFacets {
  summary: FacetSummary[];
  trend: Array<{ _id: string; count: number; won: number }>;
  stages: Tally[];
  priorities: Tally[];
  sources: Tally[];
  cities: Tally[];
  bands: Tally[];
  follow_ups: Tally[];
  ages: Tally[];
  owners: FacetOwner[];
}

export interface TypeFacets {
  type: CrmLeadEntityType;
  stages: readonly PublicStage[];
  facets: DashboardFacets;
}

export interface Slice {
  key: string;
  count: number;
}

export interface StageSlice {
  name: string;
  tone: string;
  outcome: string;
  count: number;
}

const EMPTY_SUMMARY: FacetSummary = {
  total: 0,
  open: 0,
  won: 0,
  lost: 0,
  unassigned: 0,
  high_priority: 0,
  overdue: 0,
  scored: 0,
  score_sum: 0,
  qualified: 0,
  with_phone: 0,
  with_email: 0,
  with_instagram: 0,
  with_website: 0,
};

const summaryOf = (facets: DashboardFacets): FacetSummary => facets.summary[0] ?? EMPTY_SUMMARY;

export function addSummaries(rows: readonly FacetSummary[]): FacetSummary {
  const sum = { ...EMPTY_SUMMARY };
  for (const row of rows) {
    for (const key of Object.keys(sum) as Array<keyof FacetSummary>) sum[key] += row[key];
  }
  return sum;
}

/**
 * Counts per key over every type; `keyOf` folds keys that mean the same (a city
 * in any case), named by the spelling most leads use.
 */
export function sumTallies(rows: readonly Tally[], keyOf: (key: string) => string = (key) => key): Map<string, { label: string; count: number }> {
  const spellings = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const label = row._id === null || row._id === undefined ? '' : String(row._id);
    const key = keyOf(label);
    const known = spellings.get(key) ?? new Map<string, number>();
    known.set(label, (known.get(label) ?? 0) + row.count);
    spellings.set(key, known);
  }
  const sums = new Map<string, { label: string; count: number }>();
  for (const [key, counts] of spellings) {
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    sums.set(key, { label: ranked[0][0], count: ranked.reduce((sum, [, count]) => sum + count, 0) });
  }
  return sums;
}

const byCount = (a: Slice, b: Slice) => b.count - a.count || a.key.localeCompare(b.key);

/** The top ten named values by count, then one slice for the rest and one for leads with none. */
export function topSlices(rows: readonly Tally[], foldCase = false): Slice[] {
  const sums = sumTallies(rows, foldCase ? (key) => key.toLowerCase() : undefined);
  const blank = sums.get('')?.count ?? 0;
  sums.delete('');
  const named = [...sums.values()].map(({ label, count }) => ({ key: label, count })).sort(byCount);
  const rest = named.slice(TOP).reduce((sum, slice) => sum + slice.count, 0);
  const out = named.slice(0, TOP);
  if (rest > 0) out.push({ key: OTHER_KEY, count: rest });
  if (blank > 0) out.push({ key: NONE_KEY, count: blank });
  return out;
}

/** Every key of a fixed list, zero when no lead has it, in the list's order. */
export function fixedSlices(keys: readonly string[], rows: readonly Tally[]): Slice[] {
  const sums = sumTallies(rows);
  return keys.map((key) => ({ key, count: sums.get(key)?.count ?? 0 }));
}

/** High, Medium, Low, then any other stored value, then leads with none. */
export function prioritySlices(rows: readonly Tally[]): Slice[] {
  const sums = sumTallies(rows);
  const known = new Set<string>(PRIORITY_ORDER);
  const extra = [...sums.keys()].filter((key) => key !== '' && !known.has(key)).sort((a, b) => a.localeCompare(b));
  const out = [...PRIORITY_ORDER, ...extra].map((key) => ({ key, count: sums.get(key)?.count ?? 0 }));
  const blank = sums.get('')?.count ?? 0;
  return blank > 0 ? [...out, { key: NONE_KEY, count: blank }] : out;
}

/** Quality bands 0-19 … 80-100, then the leads not scored yet. */
export function bandSlices(rows: readonly Tally[], total: number, scored: number): Slice[] {
  const bands = fixedSlices(['0', '1', '2', '3', '4'], rows).map((slice, index) => ({ key: BAND_KEYS[index], count: slice.count }));
  return [...bands, { key: UNSCORED_KEY, count: Math.max(0, total - scored) }];
}

/**
 * Each stage once, in an order every type's list agrees with, in its own colour
 * (the first type that has it); a status that is no longer any type's stage
 * comes last, drawn neutral.
 */
export function stageSlices(types: readonly TypeFacets[]): StageSlice[] {
  const counts = sumTallies(types.flatMap((item) => item.facets.stages));
  const known = new Map<string, PublicStage>();
  for (const item of types) for (const stage of item.stages) if (!known.has(stage.name)) known.set(stage.name, stage);
  const order = mergeOrder(types.map((item) => item.stages.map((stage) => stage.name)));
  const staged = [...known.values()]
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
    .map((stage) => ({ name: stage.name, tone: stage.tone, outcome: stage.outcome, count: counts.get(stage.name)?.count ?? 0 }));
  const unstaged = [...counts.entries()]
    .filter(([name, { count }]) => !known.has(name) && count > 0)
    .map(([name, { count }]) => ({ name: name || NONE_KEY, tone: 'NEUTRAL', outcome: 'OPEN', count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return [...staged, ...unstaged];
}

export interface TrendPoint {
  period: string;
  total: number;
  won: number;
  by_type: Array<{ entity_type: CrmLeadEntityType; count: number }>;
}

/** One point per period, every period drawn even when no lead was added in it. */
export function trendPoints(types: readonly TypeFacets[], periods: readonly string[]): TrendPoint[] {
  const perType = types.map((item) => ({ type: item.type, rows: new Map(item.facets.trend.map((row) => [row._id, row])) }));
  return periods.map((period) => {
    const by_type = perType.map(({ type, rows }) => ({ entity_type: type, count: rows.get(period)?.count ?? 0 }));
    const won = perType.reduce((sum, { rows }) => sum + (rows.get(period)?.won ?? 0), 0);
    return { period, total: by_type.reduce((sum, row) => sum + row.count, 0), won, by_type };
  });
}

export interface OwnerRow {
  id: string;
  name: string;
  total: number;
  open: number;
  won: number;
  overdue: number;
}

/** One row per CRM team member summed over every type, most leads first, the top ten. */
export function topOwners(rows: readonly FacetOwner[], names: ReadonlyMap<string, string>): OwnerRow[] {
  const owners = new Map<string, OwnerRow>();
  for (const row of rows) {
    const known = owners.get(row._id) ?? { id: row._id, name: row.name?.trim() || row._id, total: 0, open: 0, won: 0, overdue: 0 };
    owners.set(row._id, {
      ...known,
      total: known.total + row.total,
      open: known.open + row.open,
      won: known.won + row.won,
      overdue: known.overdue + row.overdue,
    });
  }
  return [...owners.values()]
    .map((owner) => ({ ...owner, name: names.get(owner.id) || owner.name }))
    .sort((a, b) => b.total - a.total || b.open - a.open || a.id.localeCompare(b.id))
    .slice(0, TOP);
}

export function typeSummary(item: TypeFacets) {
  const s = summaryOf(item.facets);
  return {
    entity_type: item.type,
    total: s.total,
    open: s.open,
    won: s.won,
    lost: s.lost,
    conversion_rate: ratio(s.won, s.total),
    avg_quality_score: average(s.score_sum, s.scored),
  };
}

export function totalsOf(summary: FacetSummary) {
  return {
    total: summary.total,
    open: summary.open,
    won: summary.won,
    lost: summary.lost,
    conversion_rate: ratio(summary.won, summary.total),
    win_rate: ratio(summary.won, summary.won + summary.lost),
    unassigned: summary.unassigned,
    high_priority: summary.high_priority,
    overdue_follow_ups: summary.overdue,
    scored: summary.scored,
    qualified: summary.qualified,
    avg_quality_score: average(summary.score_sum, summary.scored),
  };
}

/** Everything of the report that comes from the lead collections alone. */
export function foldTypes(types: readonly TypeFacets[], periods: readonly string[], names: ReadonlyMap<string, string>) {
  const summary = addSummaries(types.map((item) => summaryOf(item.facets)));
  const all = <K extends Exclude<keyof DashboardFacets, 'summary' | 'trend' | 'owners'>>(key: K) => types.flatMap((item) => item.facets[key]);
  return {
    totals: totalsOf(summary),
    by_type: types.map(typeSummary),
    trend: trendPoints(types, periods),
    stages: stageSlices(types),
    priorities: prioritySlices(all('priorities')),
    sources: topSlices(all('sources')),
    cities: topSlices(all('cities'), true),
    quality_bands: bandSlices(all('bands'), summary.total, summary.scored),
    follow_ups: fixedSlices(FOLLOW_UP_KEYS, all('follow_ups')),
    ages: fixedSlices(AGE_KEYS, all('ages')),
    contact: {
      with_phone: summary.with_phone,
      with_email: summary.with_email,
      with_instagram: summary.with_instagram,
      with_website: summary.with_website,
    },
    owners: topOwners(types.flatMap((item) => item.facets.owners), names),
  };
}
