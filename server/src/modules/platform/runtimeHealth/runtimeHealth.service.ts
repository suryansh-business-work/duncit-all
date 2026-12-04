import { GraphQLError } from 'graphql';
import { SERVER_ENV } from '@observability/log';
import { currentRelease } from '@observability/release';
import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';
import {
  ALL_OPERATIONS_KEY,
  GraphqlOperationModel,
  GraphqlOperationStatModel,
} from '@modules/platform/graphqlMonitor/graphqlMonitor.model';
import { appsInWindow, failedRoutesInWindow, trendInWindow, windowMatch } from './runtimeHealth.telemetry';
import { recentDeployments } from './runtimeHealth.deployments';

/**
 * Tech > Runtime Health: is the release running here healthy, and if not,
 * which app, which page, which API call. Read-only; every number comes from
 * logs and monitor rollups the platform already keeps.
 */

const HOUR_MS = 3_600_000;
export const DEFAULT_HOURS = 24;
export const MAX_HOURS = 720;
/** Up to two days the trend is hourly; past that, daily. */
const HOURLY_TREND_MAX_HOURS = 48;
const TOP = 20;
const STACK_LINES = 8;
const MAX_FILTER_LENGTH = 300;

export function clampHours(value: number | null | undefined): number {
  const hours = Math.floor(Number(value));
  if (!Number.isFinite(hours) || hours < 1) return value == null ? DEFAULT_HOURS : 1;
  return Math.min(MAX_HOURS, hours);
}

export interface ApiFailureRow {
  operation: string;
  errors: number;
  requests: number;
  /** errors / requests, 0..1. */
  errorRate: number;
}

/** The operations that failed most, from the GraphQL Monitor's hourly rollups. */
export async function apiFailuresInWindow(since: Date, limit: number): Promise<ApiFailureRow[]> {
  const rows = await GraphqlOperationStatModel.aggregate<{ _id: string; requests: number; errors: number }>([
    {
      $match: {
        granularity: 'HOUR',
        // Hourly rows are stamped with their hour's start, so read from the top of the first one.
        bucket_start: { $gte: new Date(Math.floor(since.getTime() / HOUR_MS) * HOUR_MS) },
        op_key: { $ne: ALL_OPERATIONS_KEY },
      },
    },
    { $group: { _id: '$op_key', requests: { $sum: '$requests' }, errors: { $sum: '$errors' } } },
    { $match: { errors: { $gt: 0 } } },
    { $sort: { errors: -1, _id: 1 } },
    { $limit: limit },
  ]);
  const names = await GraphqlOperationModel.find({ op_key: { $in: rows.map((row) => row._id) } }, { op_key: 1, name: 1 }).lean();
  const nameOf = new Map(names.map((doc) => [doc.op_key, doc.name]));
  return rows.map((row) => ({
    operation: nameOf.get(row._id) ?? row._id,
    errors: row.errors,
    requests: row.requests,
    errorRate: row.requests > 0 ? Math.round((row.errors / row.requests) * 10_000) / 10_000 : 0,
  }));
}

async function overview(hoursArg?: number | null) {
  const hours = clampHours(hoursArg);
  const since = new Date(Date.now() - hours * HOUR_MS);
  const [apps, failedRoutes, apiFailures, trend, deployments] = await Promise.all([
    appsInWindow(since),
    failedRoutesInWindow(since, TOP),
    apiFailuresInWindow(since, TOP),
    trendInWindow(since, hours <= HOURLY_TREND_MAX_HOURS),
    recentDeployments(TOP),
  ]);
  return {
    environment: SERVER_ENV,
    hours,
    generatedAt: new Date().toISOString(),
    release: currentRelease(),
    totalErrors: apps.reduce((sum, app) => sum + app.errors, 0),
    totalCrashes: apps.reduce((sum, app) => sum + app.crashes, 0),
    apps,
    failedRoutes,
    apiFailures,
    trend,
    deployments,
  };
}

function boundedFilter(value: string, name: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_FILTER_LENGTH) {
    throw new GraphQLError(`${name} must be 1-${MAX_FILTER_LENGTH} characters.`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return trimmed;
}

/**
 * The latest errors on one page of one app — what failed, where in the code,
 * on which release. Deliberately leaves out who: no user, email, phone or IP.
 */
async function routeErrors(source: string, page: string, hoursArg?: number | null) {
  const since = new Date(Date.now() - clampHours(hoursArg) * HOUR_MS);
  const docs = await TelemetryLogModel.find(
    { ...windowMatch(since, ['error']), source: boundedFilter(source, 'source'), page: boundedFilter(page, 'page') },
    { error: 1, component: 1, url: 1, created_at: 1, 'client.app_version': 1, 'data.release': 1 },
  )
    .sort({ created_at: -1 })
    .limit(TOP)
    .lean();
  return docs.map((doc) => {
    const release = doc.client?.app_version ?? doc.data?.release;
    return {
      id: String(doc._id),
      message: (doc.error?.message || doc.component).slice(0, 500),
      name: doc.error?.name ?? null,
      stack: doc.error?.stack ? doc.error.stack.split('\n').slice(0, STACK_LINES).join('\n') : null,
      release: typeof release === 'string' ? release : null,
      url: doc.url ?? null,
      createdAt: doc.created_at.toISOString(),
    };
  });
}

export const runtimeHealthService = { overview, routeErrors };
