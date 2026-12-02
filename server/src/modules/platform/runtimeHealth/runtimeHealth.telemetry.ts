import type { PipelineStage } from 'mongoose';
import { SERVER_ENV } from '@observability/log';
import {
  BOUNDARY_CAUGHT_EVENT,
  BOUNDARY_LOG_COMPONENT,
  GLOBAL_ERROR_COMPONENT,
} from '@observability/crashComponents';
import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';

/**
 * Runtime Health's reads over the persisted logs (TelemetryLog).
 *
 * Every pipeline opens with created_at + level (+ environment), which the
 * collection's existing { level, created_at } and { environment, created_at }
 * indexes serve, so no new index is needed. Only this server's own environment
 * counts: a developer's localhost app pointed at staging must not show up as a
 * staging crash.
 */

const IS_ERROR = { $eq: ['$level', 'error'] };
const IS_WARN = { $eq: ['$level', 'warn'] };
/** A crash: a page's boundary caught it, or a global handler saw the surface go down. */
const IS_CRASH = {
  $and: [
    IS_ERROR,
    {
      $or: [
        { $and: [{ $eq: ['$component', BOUNDARY_LOG_COMPONENT] }, { $eq: ['$data.event', BOUNDARY_CAUGHT_EVENT] }] },
        { $and: [{ $eq: ['$component', GLOBAL_ERROR_COMPONENT] }, { $eq: ['$data.fatal', true] }] },
      ],
    },
  ],
};
const countIf = (condition: unknown) => ({ $sum: { $cond: [condition, 1, 0] } });
/** The newest value of a field: $max over { at, value } compares `at` first; rows without it lose. */
const newest = (field: string) => ({
  $max: { $cond: [{ $ifNull: [field, false] }, { at: '$created_at', value: field }, null] },
});


export function windowMatch(since: Date, levels: readonly string[]) {
  return { created_at: { $gte: since }, level: { $in: [...levels] }, environment: SERVER_ENV };
}

export interface AppRow {
  source: string;
  errors: number;
  crashes: number;
  warnings: number;
  lastSeenAt: string | null;
  latestRelease: string | null;
}

export async function appsInWindow(since: Date): Promise<AppRow[]> {
  const rows = await TelemetryLogModel.aggregate<{
    _id: string;
    errors: number;
    crashes: number;
    warnings: number;
    last: Date;
    release: { value: string } | null;
  }>([
    { $match: windowMatch(since, ['error', 'warn']) },
    {
      $group: {
        _id: '$source',
        errors: countIf(IS_ERROR),
        crashes: countIf(IS_CRASH),
        warnings: countIf(IS_WARN),
        last: { $max: '$created_at' },
        release: newest('$client.app_version'),
      },
    },
    { $sort: { crashes: -1, errors: -1, _id: 1 } },
  ]);
  return rows.map((row) => ({
    source: row._id,
    errors: row.errors,
    crashes: row.crashes,
    warnings: row.warnings,
    lastSeenAt: row.last.toISOString(),
    latestRelease: row.release?.value ?? null,
  }));
}

export interface RouteRow {
  source: string;
  page: string;
  errors: number;
  lastMessage: string | null;
  lastSeenAt: string | null;
}

export async function failedRoutesInWindow(since: Date, limit: number): Promise<RouteRow[]> {
  const rows = await TelemetryLogModel.aggregate<{
    _id: { source: string; page: string };
    errors: number;
    last: Date;
    message: { value: string } | null;
  }>([
    { $match: windowMatch(since, ['error']) },
    {
      $group: {
        _id: { source: '$source', page: '$page' },
        errors: { $sum: 1 },
        last: { $max: '$created_at' },
        message: newest('$error.message'),
      },
    },
    { $sort: { errors: -1, last: -1 } },
    { $limit: limit },
  ]);
  return rows.map((row) => ({
    source: row._id.source,
    page: row._id.page,
    errors: row.errors,
    lastMessage: row.message?.value.slice(0, 300) ?? null,
    lastSeenAt: row.last.toISOString(),
  }));
}

export interface TrendPoint {
  bucket: string;
  errors: number;
  crashes: number;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The bucket key both Mongo ($dateToString, UTC) and the gap filler below produce. */
function bucketKey(time: number, hourly: boolean): string {
  const at = new Date(time).toISOString();
  return hourly ? `${at.slice(0, 13)}:00:00.000Z` : at.slice(0, 10);
}

export async function trendInWindow(since: Date, hourly: boolean): Promise<TrendPoint[]> {
  const format = hourly ? '%Y-%m-%dT%H:00:00.000Z' : '%Y-%m-%d';
  const pipeline: PipelineStage[] = [
    { $match: windowMatch(since, ['error']) },
    {
      $group: {
        _id: { $dateToString: { format, date: '$created_at' } },
        errors: { $sum: 1 },
        crashes: countIf(IS_CRASH),
      },
    },
  ];
  const rows = await TelemetryLogModel.aggregate<{ _id: string; errors: number; crashes: number }>(pipeline);
  const byBucket = new Map(rows.map((row) => [row._id, row]));
  const step = hourly ? HOUR_MS : DAY_MS;
  const points: TrendPoint[] = [];
  // Every bucket from the window's first to now, zero-filled so a chart has no gaps.
  for (let time = Math.floor(since.getTime() / step) * step; time <= Date.now(); time += step) {
    const key = bucketKey(time, hourly);
    const row = byBucket.get(key);
    points.push({ bucket: key, errors: row?.errors ?? 0, crashes: row?.crashes ?? 0 });
  }
  return points;
}
