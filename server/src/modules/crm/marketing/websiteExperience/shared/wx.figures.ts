import { appFormat } from '@utils/app-time';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { badInput } from './wx.errors';
import { liveSet, type LiveSet } from './wx.live';
import { WX_COUNTERS, WxBatchModel, WxHealthModel, WxStatModel, type WxCounter, type WxStatDoc } from './wx.models';
import { normalizePath, pageKeyOf } from './wx.sites';
import type { CampaignContent, WxDevice, WxPlacement, WxSite, WxStatKind } from './wx.types';

/**
 * What the websites showed, as counters: one row a day for each record,
 * component, variant, website, page and device. Nothing about a visitor is
 * kept, and only visitors who allowed analytics are counted.
 */

export const dayOf = (moment: Date): string => appFormat(moment, 'yyyy-MM-dd');

export interface Slice {
  kind: WxStatKind;
  entity_id: string;
  component_id: string;
  variant: string;
  site: WxSite;
  path: string;
  device: WxDevice;
}

type Counters = Partial<Record<WxCounter, number>>;

const rowOf = (slice: Slice, day: string) => ({
  kind: slice.kind,
  entity_id: slice.entity_id,
  component_id: slice.component_id,
  variant: slice.variant,
  site: slice.site,
  page: pageKeyOf(slice.site, normalizePath(slice.path)),
  device: slice.device,
  day,
});

const addTo = (slice: Slice, day: string, counters: Counters) => ({ updateOne: { filter: rowOf(slice, day), update: { $inc: counters }, upsert: true } });
type Write = ReturnType<typeof addTo>;

/** The writes that lost a race to create the same row: the row exists now, so they go through the second time. */
function lostRaces(error: unknown, writes: readonly Write[]): Write[] {
  const failed = (error as { writeErrors?: { code?: number; index: number }[] } | null)?.writeErrors ?? [];
  return failed.every((one) => isDuplicateKeyError(one)) ? failed.map((one) => writes[one.index]) : [];
}

async function addAll(writes: Write[]): Promise<void> {
  if (writes.length === 0) return;
  try {
    await WxStatModel.bulkWrite(writes, { ordered: false });
  } catch (error) {
    const again = lostRaces(error, writes);
    if (again.length === 0) throw error;
    await WxStatModel.bulkWrite(again, { ordered: false });
  }
}

/** Adds to one slice of today. */
export const count = (slice: Slice, counters: Counters): Promise<void> => addAll([addTo(slice, dayOf(new Date()), counters)]);

export const WX_EVENTS = ['ELIGIBLE', 'IMPRESSION', 'CLICK', 'CTA_CLICK', 'DISMISS', 'INTERACTION', 'RENDER_ERROR'] as const;
export type WxEventType = (typeof WX_EVENTS)[number];

export interface WxEvent {
  type: WxEventType;
  kind: WxStatKind;
  entity_id: string;
  component_id: string;
  variant?: string | null;
  first?: boolean | null;
  message?: string | null;
}

export interface WxEventBatch {
  batch_id: string;
  site: WxSite;
  path: string;
  device: WxDevice;
  slots?: WxPlacement[] | null;
  events: WxEvent[];
}

export const BATCH_LIMITS = { events: 50, id: 64, message: 300 } as const;

const BATCH_ID = /^[\w-]{8,64}$/;

/**
 * A press on a button arrives as a CLICK and a CTA_CLICK, so it is one click. A
 * button that is the goal counts as a conversion too; a form is counted by the
 * server when it is sent.
 */
function countersOf(event: WxEvent, goalIsClick: boolean): Counters {
  switch (event.type) {
    case 'ELIGIBLE':
      return { eligible: 1 };
    case 'IMPRESSION':
      return event.first ? { impressions: 1, unique_impressions: 1 } : { impressions: 1 };
    case 'CLICK':
      return { clicks: 1 };
    case 'CTA_CLICK':
      return goalIsClick ? { cta_clicks: 1, conversions: 1 } : { cta_clicks: 1 };
    case 'DISMISS':
      return { dismissals: 1 };
    case 'INTERACTION':
      return { interactions: 1 };
    default:
      return { render_errors: 1 };
  }
}

interface Known {
  components: readonly { id: string }[];
  sites: readonly WxSite[];
  variants: readonly string[];
  goalIsClick: boolean;
}

/** What is published, by id. An event about anything else is made up, and is not counted. */
function knownRecords(set: LiveSet): Map<string, Known> {
  const known = new Map<string, Known>();
  for (const { _id, live } of set.campaigns) {
    known.set(`CAMPAIGN:${String(_id)}`, { ...live, variants: live.variants.map((one) => one.key), goalIsClick: goalIsClick(live) });
  }
  for (const { _id, live } of set.occasions) {
    known.set(`OCCASION:${String(_id)}`, { ...live, variants: [], goalIsClick: false });
  }
  // A banner has one component, named by its tracking id.
  for (const { _id, track_id, sites } of set.banners) {
    known.set(`BANNER:${String(_id)}`, { components: [{ id: track_id }], sites, variants: [], goalIsClick: false });
  }
  return known;
}

const goalIsClick = (content: CampaignContent): boolean => content.goal === 'CTA_CLICK';

function sliceOf(event: WxEvent, batch: WxEventBatch, record: Known): Slice | null {
  // An occasion's visit belongs to the whole occasion, so it carries no component.
  const isWhole = event.type === 'ELIGIBLE' && event.component_id === '';
  if (!isWhole && !record.components.some((component) => component.id === event.component_id)) return null;
  if (!record.sites.includes(batch.site)) return null;
  const variant = record.variants.find((key) => key === event.variant) ?? '';
  return { kind: event.kind, entity_id: event.entity_id, component_id: event.component_id, variant, site: batch.site, path: batch.path, device: batch.device };
}

/** True the first time a batch is seen. */
async function claimBatch(batch_id: string): Promise<boolean> {
  try {
    await WxBatchModel.create({ batch_id });
    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

/** What each website last reported: its slots, and what failed to draw. */
async function reportHealth(batch: WxEventBatch): Promise<void> {
  const now = new Date();
  const day = dayOf(now);
  const slots = Object.fromEntries((batch.slots ?? []).map((slot) => [`slots.${slot}`, now]));
  const failed = batch.events.filter((event) => event.type === 'RENDER_ERROR');
  const loads = batch.slots?.length ? 1 : 0;
  const last = failed.at(-1);
  const error = last ? { last_error: (last.message ?? '').slice(0, BATCH_LIMITS.message), last_error_at: now } : {};
  await WxHealthModel.updateOne({ site: batch.site, day: { $ne: day } }, { $set: { day, loads: 0, render_errors: 0 } });
  await WxHealthModel.updateOne({ site: batch.site }, { $set: { day, ...slots, ...error }, $inc: { loads, render_errors: failed.length } }, { upsert: true });
}

/** Counts one page's batch. Sent by the websites; always answers true, so it says nothing about what exists. */
export async function recordEvents(batch: WxEventBatch): Promise<true> {
  if (!BATCH_ID.test(batch.batch_id)) throw badInput('batch_id', 'Not a batch id.');
  if (batch.events.length > BATCH_LIMITS.events) throw badInput('events', `At most ${BATCH_LIMITS.events} at once.`);
  if (!(await claimBatch(batch.batch_id))) return true;
  const known = knownRecords(await liveSet());
  const day = dayOf(new Date());
  const writes = batch.events.flatMap((event) => {
    const record = known.get(`${event.kind}:${event.entity_id}`);
    const slice = record && sliceOf(event, batch, record);
    if (!record || !slice) return [];
    return [addTo(slice, day, countersOf(event, record.goalIsClick))];
  });
  await addAll(writes);
  await reportHealth(batch);
  return true;
}

// ---- Reading

export interface FigureFilter {
  kind: WxStatKind;
  id?: string | null;
  sites?: readonly WxSite[] | null;
  from: string;
  to: string;
}

/** One slice's counters. */
export type FigureRow = { _id: string } & Record<WxCounter, number>;

export const NO_FIGURES: FigureRow = { _id: '', eligible: 0, impressions: 0, unique_impressions: 0, clicks: 0, cta_clicks: 0, dismissals: 0, interactions: 0, submissions: 0, conversions: 0, render_errors: 0 };

/** What an analytics page asks for. */
export interface AnalyticsInput {
  id?: string | null;
  sites?: WxSite[] | null;
  from?: string | null;
  to?: string | null;
}

const SUMS = Object.fromEntries(WX_COUNTERS.map((counter) => [counter, { $sum: `$${counter}` }]));

/** The days of a filter that lists nothing sums to nothing, so every read is bounded. */
function matchOf(filter: FigureFilter): Record<string, unknown> {
  return {
    kind: filter.kind,
    day: { $gte: filter.from, $lte: filter.to },
    ...(filter.id ? { entity_id: filter.id } : {}),
    ...(filter.sites?.length ? { site: { $in: [...filter.sites] } } : {}),
  };
}

/** The counters of a filter, one row for each value of a field; the biggest first. */
export function figuresBy(filter: FigureFilter, field: keyof WxStatDoc | null): Promise<FigureRow[]> {
  const group = field ? `$${field}` : '';
  return WxStatModel.aggregate<FigureRow>([{ $match: matchOf(filter) }, { $group: { _id: group, ...SUMS } }, { $sort: field === 'day' ? { _id: 1 } : { impressions: -1, _id: 1 } }]).exec();
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const DEFAULT_DAYS = 29;
const MAX_DAYS = 400;

/** The days asked for, 30 by default and at most about a year. */
export function dayRange(from?: string | null, to?: string | null): { from: string; to: string } {
  const last = to ?? dayOf(new Date());
  const first = from ?? dayOf(new Date(Date.now() - DEFAULT_DAYS * DAY_MS));
  if (!DAY.test(first) || Number.isNaN(Date.parse(first))) throw badInput('from', 'A day as yyyy-mm-dd.');
  if (!DAY.test(last) || Number.isNaN(Date.parse(last))) throw badInput('to', 'A day as yyyy-mm-dd.');
  const days = (Date.parse(last) - Date.parse(first)) / DAY_MS;
  if (days < 0) throw badInput('to', 'The last day is before the first.');
  if (days > MAX_DAYS) throw badInput('from', `At most ${MAX_DAYS} days at once.`);
  return { from: first, to: last };
}

/** Every day of a range, so a chart shows the quiet ones too. */
export function daysIn(range: { from: string; to: string }): string[] {
  const days: string[] = [];
  for (let at = Date.parse(range.from); at <= Date.parse(range.to); at += DAY_MS) days.push(new Date(at).toISOString().slice(0, 10));
  return days;
}
