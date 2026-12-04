import { fromZonedTime } from 'date-fns-tz';
import { Types } from 'mongoose';
import { z } from 'zod';
import { OBJECT_ID_HEX, YMD_DATE } from '@utils/regex';
import { CLICKSTREAM_DATA_TYPES, DATA_TYPE_BY_KEY, type ClickstreamDataType } from './clickstreamDataTypes';

/**
 * What a bulk deletion covers (spec §14), as a validated spec and the exact
 * Mongo match per data type. Pure. Dates are calendar days in the zone the
 * person works in (Admin › Settings timezone), turned into instants here, and
 * the scope answers in words what it will delete and in which zone.
 */

export const DELETE_CONDITIONS = ['BEFORE', 'AFTER', 'BETWEEN', 'OLDER_THAN', 'ON_DATE', 'SELECTED_RECORDS', 'SELECTED_SESSIONS', 'USER', 'ALL_MATCHING'] as const;
export type DeleteCondition = (typeof DELETE_CONDITIONS)[number];

const DAY_MS = 24 * 3_600_000;

/** Types that hold no person and no session: a deletion naming one leaves them alone. */
const AGGREGATE_KEYS = new Set(['heatmap_aggregates', 'scroll_aggregates', 'aggregated_analytics', 'daily_summaries', 'conversion_aggregates', 'behaviour_intelligence']);

const day = z.string().regex(YMD_DATE, 'Use YYYY-MM-DD');

export const deletionSpecSchema = z
  .object({
    data_types: z.array(z.string().refine((key) => DATA_TYPE_BY_KEY.has(key), 'Unknown data type')).min(1).max(CLICKSTREAM_DATA_TYPES.length),
    condition: z.enum(DELETE_CONDITIONS),
    date: day.nullish(),
    from: day.nullish(),
    to: day.nullish(),
    older_than_days: z.number().int().min(1).max(3_650).nullish(),
    record_ids: z.array(z.string().regex(OBJECT_ID_HEX)).max(1_000).nullish(),
    session_ids: z.array(z.string().trim().min(1).max(120)).max(1_000).nullish(),
    user_id: z.string().regex(OBJECT_ID_HEX).nullish(),
    timezone: z.string().trim().min(1).max(60).default('Asia/Kolkata'),
    platform: z.string().trim().max(20).nullish(),
    app_version: z.string().trim().max(40).nullish(),
    screen_name: z.string().trim().max(120).nullish(),
    component_id: z.string().trim().max(120).nullish(),
    event_names: z.array(z.string().trim().min(1).max(64)).max(50).nullish(),
    recording_trigger: z.enum(['SAMPLED', 'ERROR', 'AUTHORIZED_USER']).nullish(),
  })
  .strict()
  .superRefine((spec, ctx) => {
    const need = (field: keyof typeof spec, message: string) => {
      if (spec[field] === null || spec[field] === undefined || (Array.isArray(spec[field]) && (spec[field] as unknown[]).length === 0)) {
        ctx.addIssue({ code: 'custom', path: [field], message });
      }
    };
    const NEEDS: Partial<Record<DeleteCondition, () => void>> = {
      BEFORE: () => need('date', 'Pick the date'),
      AFTER: () => need('date', 'Pick the date'),
      ON_DATE: () => need('date', 'Pick the date'),
      BETWEEN: () => {
        need('from', 'Pick the first day');
        need('to', 'Pick the last day');
        if (spec.from && spec.to && spec.from > spec.to) ctx.addIssue({ code: 'custom', path: ['to'], message: 'The last day must not be before the first' });
      },
      OLDER_THAN: () => need('older_than_days', 'Say how many days'),
      SELECTED_RECORDS: () => need('record_ids', 'Pick the records'),
      SELECTED_SESSIONS: () => need('session_ids', 'Pick the sessions'),
      USER: () => need('user_id', 'Pick the person'),
    };
    NEEDS[spec.condition]?.();
    if (spec.condition === 'SELECTED_RECORDS' && spec.data_types.some((key) => DATA_TYPE_BY_KEY.get(key)?.model !== DATA_TYPE_BY_KEY.get('raw_clickstream')?.model)) {
      ctx.addIssue({ code: 'custom', path: ['data_types'], message: 'Selected records are events: pick event data types only' });
    }
  });

export type DeletionSpec = z.infer<typeof deletionSpecSchema>;

/** Midnight of a calendar day in the zone, as an instant. */
const startOf = (date: string, zone: string) => fromZonedTime(`${date}T00:00:00`, zone);

/** The instants the condition covers: from (inclusive) to (exclusive); either may be open. */
export function timeWindow(spec: DeletionSpec, now = new Date()): { from: Date | null; to: Date | null } {
  const zone = spec.timezone;
  switch (spec.condition) {
    case 'BEFORE':
      return { from: null, to: startOf(spec.date ?? '', zone) };
    case 'AFTER':
      return { from: new Date(startOf(spec.date ?? '', zone).getTime() + DAY_MS), to: null };
    case 'ON_DATE': {
      const from = startOf(spec.date ?? '', zone);
      return { from, to: new Date(from.getTime() + DAY_MS) };
    }
    case 'BETWEEN':
      return { from: startOf(spec.from ?? '', zone), to: new Date(startOf(spec.to ?? '', zone).getTime() + DAY_MS) };
    case 'OLDER_THAN':
      return { from: null, to: new Date(now.getTime() - (spec.older_than_days ?? 0) * DAY_MS) };
    default:
      return { from: null, to: null };
  }
}

const ymd = (at: Date) => at.toISOString().slice(0, 10);

function timeMatch(type: ClickstreamDataType, window: { from: Date | null; to: Date | null }): Record<string, unknown> {
  if (!window.from && !window.to) return {};
  const range: Record<string, unknown> = {};
  if (type.time.kind === 'YMD') {
    if (window.from) range.$gte = ymd(window.from);
    if (window.to) range.$lt = ymd(window.to);
  } else {
    if (window.from) range.$gte = window.from;
    if (window.to) range.$lt = window.to;
  }
  return { [type.time.field]: range };
}

function eventMatch(spec: DeletionSpec): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  if (spec.app_version) match.app_version = spec.app_version;
  if (spec.screen_name) match.screen_name = spec.screen_name;
  if (spec.component_id) match.element_id = spec.component_id;
  if (spec.event_names?.length) match.event_name = { $in: spec.event_names };
  if (spec.condition === 'SELECTED_RECORDS') match._id = { $in: (spec.record_ids ?? []).map((id) => new Types.ObjectId(id)) };
  return match;
}

/** Who and which sessions: every type that carries them is narrowed the same way. */
function identityMatch(type: ClickstreamDataType, spec: DeletionSpec): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  const hasIdentity = !AGGREGATE_KEYS.has(type.key);
  if (spec.user_id && hasIdentity) match.user_id = new Types.ObjectId(spec.user_id);
  if (spec.session_ids?.length && hasIdentity) match.session_id = { $in: spec.session_ids };
  if (spec.platform) match.platform = spec.platform;
  if (spec.recording_trigger && type.files === 'RECORDING') match.trigger = spec.recording_trigger;
  return match;
}

/** The exact match for one data type. Types without people or sessions are skipped when the spec names one. */
export function matchFor(type: ClickstreamDataType, spec: DeletionSpec, now = new Date()): Record<string, unknown> | null {
  const personal = spec.condition === 'USER' || spec.condition === 'SELECTED_SESSIONS' || Boolean(spec.user_id || spec.session_ids?.length);
  const aggregate = AGGREGATE_KEYS.has(type.key);
  if (personal && aggregate) return null;
  const parts = [type.base, timeMatch(type, timeWindow(spec, now)), identityMatch(type, spec), type.eventFilters ? eventMatch(spec) : {}];
  const present = parts.filter((part) => Object.keys(part).length > 0);
  // Mongo refuses an empty $and: a type with nothing to narrow it is matched whole.
  return present.length > 0 ? { $and: present } : {};
}

/** The scope in words, with the zone — what the confirmation dialog shows. */
export function describeScope(spec: DeletionSpec, now = new Date()): string {
  const window = timeWindow(spec, now);
  const when = [window.from ? `from ${window.from.toISOString()}` : '', window.to ? `until ${window.to.toISOString()} (exclusive)` : ''].filter(Boolean).join(' ') || 'at any time';
  const who = [spec.user_id ? `of person ${spec.user_id}` : '', spec.session_ids?.length ? `in ${spec.session_ids.length} session(s)` : '', spec.record_ids?.length ? `${spec.record_ids.length} selected record(s)` : ''].filter(Boolean).join(', ');
  const narrowed = [spec.platform && `platform ${spec.platform}`, spec.app_version && `version ${spec.app_version}`, spec.screen_name && `screen ${spec.screen_name}`, spec.component_id && `component ${spec.component_id}`, spec.event_names?.length && `events ${spec.event_names.join(', ')}`]
    .filter(Boolean)
    .join(', ');
  return `Delete ${spec.data_types.join(', ')} ${when}${who ? `, ${who}` : ''}${narrowed ? `, ${narrowed}` : ''} — days read in ${spec.timezone}.`;
}
