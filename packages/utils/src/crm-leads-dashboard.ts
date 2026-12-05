import { crmFunnelPercent } from './crm-lead-funnel';
import type { DashboardLayoutSlot, DashboardSlot } from './dashboard-layout';

/**
 * CRM › Leads › Leads Dashboard: the framework-free half shared by the CRM
 * portal (MUI) and the Duncit CRM app (Tamagui) — which figures the tiles
 * show and in what order, the words each slice key is shown with, and how
 * wide a bar is drawn. The keys mirror the server's leadDashboard.compute.ts.
 */

/** Leads with no value (no source, no city) and the rest past the top ten. */
export const CRM_LEADS_DASH_NONE = '__none';
export const CRM_LEADS_DASH_OTHER = '__other';
/** The WhatsApp leads' row beside the five CRM lead types. */
export const CRM_LEADS_DASH_WHATSAPP = 'WHATSAPP';

export type CrmLeadsDashTileFormat = 'COUNT' | 'PERCENT' | 'DECIMAL';
export type CrmLeadsDashTileTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export interface CrmLeadsDashTile {
  key: string;
  /** crmLeadsDash.tile.<key>. */
  labelKey: string;
  /** Null when there is nothing to divide: show "not enough data", never 0. */
  value: number | null;
  format: CrmLeadsDashTileFormat;
  tone: CrmLeadsDashTileTone;
}

export interface CrmLeadsDashTotalsLike {
  total: number;
  open: number;
  won: number;
  lost: number;
  conversion_rate?: number | null;
  win_rate?: number | null;
  unassigned: number;
  high_priority: number;
  overdue_follow_ups: number;
  qualified: number;
  avg_quality_score?: number | null;
}

export interface CrmLeadsDashLike {
  grand_total: number;
  totals: CrmLeadsDashTotalsLike;
  whatsapp?: { total: number } | null;
}

const tile = (key: string, value: number | null, format: CrmLeadsDashTileFormat = 'COUNT', tone: CrmLeadsDashTileTone = 'neutral'): CrmLeadsDashTile => ({
  key,
  labelKey: `crmLeadsDash.tile.${key}`,
  value,
  format,
  tone,
});

/**
 * The headline figures in the order both clients show them: the grand total
 * first, then the CRM leads, the WhatsApp leads when they are counted, the
 * pipeline, rates (whole percents) and the backlog to work on.
 */
export function crmLeadsDashTiles(dashboard: CrmLeadsDashLike): CrmLeadsDashTile[] {
  const t = dashboard.totals;
  return [
    tile('grandTotal', dashboard.grand_total, 'COUNT', 'primary'),
    tile('crmTotal', t.total),
    ...(dashboard.whatsapp ? [tile('whatsapp', dashboard.whatsapp.total)] : []),
    tile('open', t.open),
    tile('won', t.won, 'COUNT', 'success'),
    tile('lost', t.lost, 'COUNT', 'danger'),
    tile('conversion', crmFunnelPercent(t.conversion_rate), 'PERCENT', 'success'),
    tile('winRate', crmFunnelPercent(t.win_rate), 'PERCENT', 'success'),
    tile('avgQuality', t.avg_quality_score ?? null, 'DECIMAL'),
    tile('qualified', t.qualified),
    tile('unassigned', t.unassigned, 'COUNT', 'warning'),
    tile('highPriority', t.high_priority, 'COUNT', 'warning'),
    tile('overdue', t.overdue_follow_ups, 'COUNT', 'danger'),
  ];
}

/** A translator as both clients hold one: a key and its numbers in, the words out. */
export type CrmLeadsDashWords = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** A tile's figure as both clients show it: a count with separators, a whole percent or one decimal, and "Not enough data" when nothing could be divided. */
export function crmLeadsDashTileText(tile: CrmLeadsDashTile, t: CrmLeadsDashWords): string {
  if (tile.value === null) return t('crmFunnel.common.noValue');
  if (tile.format === 'PERCENT') return t('crmFunnel.common.percent', { vars: { value: tile.value } });
  return tile.value.toLocaleString();
}

/** The slice groups whose keys the clients word; the others (sources, cities, stages, owners) are named by the data. */
export type CrmLeadsDashWordedGroup = 'band' | 'followUp' | 'age' | 'waStage' | 'type';

/**
 * The words key for a slice: the shared "not set" / "others" for the two
 * reserved keys, the group's own word for a worded group, and null for a value
 * named by the data, which is shown as it is.
 */
export function crmLeadsDashSliceKey(key: string, group?: CrmLeadsDashWordedGroup): string | null {
  if (key === CRM_LEADS_DASH_NONE) return 'crmLeadsDash.slice.none';
  if (key === CRM_LEADS_DASH_OTHER) return 'crmLeadsDash.slice.other';
  return group ? `crmLeadsDash.${group}.${key}` : null;
}

/** A bar's width: its share of the largest bar, as a whole percent; at least 2 when it holds any lead, so it never vanishes. */
export function crmLeadsDashBarWidth(count: number, largest: number): number {
  if (count <= 0 || largest <= 0) return 0;
  return Math.max(2, Math.round((count / largest) * 100));
}

/** The largest count of a list of slices, for the bar widths. */
export const crmLeadsDashLargest = (slices: ReadonlyArray<{ count: number }>): number =>
  slices.reduce((largest, slice) => Math.max(largest, slice.count), 0);

/** A part's share of a whole as a whole percent, or null with no whole. */
export function crmLeadsDashShare(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

/** The dashboard a saved arrangement belongs to, in the portal. */
export const CRM_LEADS_DASHBOARD_ID = 'crm.leads';

/** Each widget's slot until the person moves it. The ids are stored with a saved arrangement: never rename one. */
export const CRM_LEADS_DASHBOARD_LAYOUT = {
  tiles: { x: 0, y: 0, w: 12, h: 3 },
  trend: { x: 0, y: 3, w: 8, h: 6 },
  'by-type': { x: 8, y: 3, w: 4, h: 6 },
  stages: { x: 0, y: 9, w: 6, h: 6 },
  priorities: { x: 6, y: 9, w: 3, h: 6 },
  quality: { x: 9, y: 9, w: 3, h: 6 },
  sources: { x: 0, y: 15, w: 4, h: 6 },
  cities: { x: 4, y: 15, w: 4, h: 6 },
  'follow-ups': { x: 8, y: 15, w: 4, h: 6 },
  ages: { x: 0, y: 21, w: 4, h: 5 },
  contact: { x: 4, y: 21, w: 4, h: 5 },
  whatsapp: { x: 8, y: 21, w: 4, h: 5 },
  'types-table': { x: 0, y: 26, w: 12, h: 6 },
  owners: { x: 0, y: 32, w: 12, h: 7 },
} as const satisfies Record<string, DashboardSlot>;

export type CrmLeadsDashSection = keyof typeof CRM_LEADS_DASHBOARD_LAYOUT;

/** The sections top to bottom, left to right: the order the CRM app stacks them in, as the portal lays them out. */
export const crmLeadsDashSections = (): CrmLeadsDashSection[] =>
  (Object.entries(CRM_LEADS_DASHBOARD_LAYOUT) as Array<[CrmLeadsDashSection, DashboardSlot]>)
    .sort(([, a], [, b]) => a.y - b.y || a.x - b.x)
    .map(([id]) => id);

/** Every section in its default slot, the arrangement a person starts from (the CRM app orders its sections by it). */
export const crmLeadsDashDefaults = (): DashboardLayoutSlot[] =>
  Object.entries(CRM_LEADS_DASHBOARD_LAYOUT).map(([id, slot]) => ({ id, ...slot }));
