import { auditActorName } from '@utils/audit-actor';
import { readComponents } from '../shared/wx.component';
import { isoOrNull } from '../shared/wx.content';
import { WxIssues } from '../shared/wx.errors';
import { NO_FIGURES, dayRange, daysIn, figuresBy, type AnalyticsInput, type FigureFilter, type FigureRow } from '../shared/wx.figures';
import { stillAhead } from '../shared/wx.live';
import { hasHistory } from '../shared/wx.records';
import { nextWindow, occasionWindows, openWindow, statusOf, within, type LiveWindow } from '../shared/wx.schedule';
import { isSite, siteDef } from '../shared/wx.sites';
import { countStatuses } from '../shared/wx.status';
import { calendarDays, calendarEntry, inOrder } from '../shared/wx.view';
import type { WxStatus } from '../shared/wx.types';
import { WxOccasionModel, type WxOccasionDoc } from './wxOccasion.model';
import type { OccasionTemplate } from './wxOccasion.templates';

const windowView = (window: LiveWindow | null) => (window?.ends_at ? { starts_at: isoOrNull(window.starts_at), ends_at: isoOrNull(window.ends_at) } : null);

/** An occasion as the API answers it. */
export function occasionView(record: WxOccasionDoc, now = new Date()) {
  const { content } = record;
  const planned = record.live_windows.length > 0 ? record.live_windows : occasionWindows(content);
  return {
    id: String(record._id),
    name: content.name,
    occasion_type: content.occasion_type,
    description: content.description,
    sites: content.sites,
    components: content.components,
    pages: content.pages,
    exclude_pages: content.exclude_pages,
    starts_at: isoOrNull(content.starts_at),
    ends_at: isoOrNull(content.ends_at),
    timezone: content.timezone,
    recurrence: content.recurrence,
    windows: content.windows.map(windowView),
    current_window: windowView(openWindow(planned, now) ?? nextWindow(planned, now)),
    priority: content.priority,
    enabled: record.enabled,
    status: statusOf(record, now),
    version: record.version,
    live_version: record.live_version,
    has_unpublished_changes: record.live_version !== null && record.live_version !== record.version,
    has_history: () => hasHistory(String(record._id), record.published_at),
    created_by: () => auditActorName(record.created_by),
    created_at: isoOrNull(record.created_at),
    updated_by: () => auditActorName(record.updated_by),
    updated_at: isoOrNull(record.updated_at),
    published_at: isoOrNull(record.published_at),
  };
}

export async function templateView(template: OccasionTemplate) {
  return { ...template, components: await readComponents(template.components, [], new WxIssues()) };
}

/** Every showing between two moments, repeats included; a draft with dates is planned work and shows too. */
export async function occasionCalendar(from: Date, to: Date, now = new Date()) {
  const records = await WxOccasionModel.find({ state: { $ne: 'ARCHIVED' } }).lean<WxOccasionDoc[]>();
  const entries = records.flatMap((record) => {
    const windows: readonly LiveWindow[] = record.live_windows.length > 0 ? record.live_windows : occasionWindows(record.content);
    return windows.filter((window) => within(window, from, to)).map((window) => calendarEntry(record, window, statusOf(record, now)));
  });
  return inOrder(entries);
}

// ---- Figures

const figures = (row: FigureRow, label: string) => ({
  key: row._id,
  label,
  eligible_visits: row.eligible,
  impressions: row.impressions,
  unique_impressions: row.unique_impressions,
  interactions: row.interactions + row.clicks,
  cta_clicks: row.cta_clicks,
  dismissals: row.dismissals,
});

const HOUR_MS = 3_600_000;

/** Hours the live windows spent inside the days asked about, up to now. */
function hoursShown(record: WxOccasionDoc, from: Date, to: Date, now: Date): number {
  const until = Math.min(to.getTime(), now.getTime());
  const shown = record.live_windows.reduce((sum, window) => {
    const start = Math.max(window.starts_at.getTime(), from.getTime());
    const end = Math.min(window.ends_at?.getTime() ?? until, until);
    return sum + Math.max(0, end - start);
  }, 0);
  return Math.round((shown / HOUR_MS) * 10) / 10;
}

export async function occasionAnalytics(input: AnalyticsInput | null | undefined, now = new Date()) {
  const range = dayRange(input?.from, input?.to);
  const filter: FigureFilter = { kind: 'OCCASION', id: input?.id, sites: input?.sites, ...range };
  const [totals, occasions, sites, devices, components, days] = await Promise.all([
    figuresBy(filter, null),
    figuresBy(filter, 'entity_id'),
    figuresBy(filter, 'site'),
    figuresBy(filter, 'device'),
    figuresBy(filter, 'component_id'),
    figuresBy(filter, 'day'),
  ]);
  const asked = input?.id ? { _id: input.id } : { $or: [{ _id: { $in: occasions.map((row) => row._id) } }, { published_at: { $ne: null } }] };
  const records = await WxOccasionModel.find(asked).lean<WxOccasionDoc[]>();
  const names = new Map(records.map((record) => [String(record._id), record.name]));
  const parts = new Map(records.flatMap((record) => [...(record.live?.components ?? []), ...record.content.components].map((one) => [one.id, input?.id ? one.type : `${record.name}: ${one.type}`] as const)));
  const byDay = new Map(days.map((row) => [row._id, row]));
  const [from, to] = calendarDays(range.from, range.to);
  return {
    ...range,
    totals: figures(totals[0] ?? NO_FIGURES, ''),
    by_occasion: occasions.map((row) => figures(row, names.get(row._id) ?? row._id)),
    by_site: sites.map((row) => figures(row, isSite(row._id) ? siteDef(row._id).name : row._id)),
    by_device: devices.map((row) => figures(row, row._id)),
    // Visits are the occasion's, not a component's.
    by_component: components.filter((row) => row._id !== '').map((row) => figures(row, parts.get(row._id) ?? row._id)),
    by_day: daysIn(range).map((day) => figures(byDay.get(day) ?? { ...NO_FIGURES, _id: day }, day)),
    durations: records.map((record) => ({ id: String(record._id), name: record.name, hours: hoursShown(record, from, to, now) })).filter((one) => one.hours > 0),
  };
}

const SOON = 5;
const startOf = (record: WxOccasionDoc, now: Date): number => Math.min(...stillAhead(record.live_windows, now).map((window) => window.starts_at.getTime()));

export async function occasionOverview(now = new Date()) {
  const records = await WxOccasionModel.find({}).lean<WxOccasionDoc[]>();
  const of = (status: WxStatus) => records.filter((record) => statusOf(record, now) === status).sort((a, b) => startOf(a, now) - startOf(b, now));
  const [row] = await figuresBy({ kind: 'OCCASION', ...dayRange() }, null);
  return {
    ...countStatuses(records.map((record) => statusOf(record, now))),
    eligible_visits_30d: row?.eligible ?? 0,
    impressions_30d: row?.impressions ?? 0,
    interactions_30d: row ? row.interactions + row.clicks : 0,
    running: of('ACTIVE').slice(0, SOON).map((record) => occasionView(record, now)),
    upcoming: of('SCHEDULED').slice(0, SOON).map((record) => occasionView(record, now)),
  };
}
