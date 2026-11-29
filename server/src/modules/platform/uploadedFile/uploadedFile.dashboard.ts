import type { PipelineStage } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import { dayKeys } from '@modules/ai/aiFeature/aiFeature.dashboard';
import { MediaScanLogModel } from '@modules/ai/aiMonitoring/aiMonitoring.model';
import { resolveEntities } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { vpsDiskUsage } from '@modules/platform/upload/vpsMediaStore';
import { MediaFileModel } from './uploadedFile.model';

/**
 * The Uploads portal's dashboard, in ONE aggregation (`$facet`) over the
 * records plus a statfs of the VPS media store's volume.
 *
 * Totals and the breakdowns are what is stored now (ACTIVE, all time); the
 * daily series, the top uploaders and the AI audit cover the last `days` days.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_UPLOADERS = 10;
const ACTIVE = { status: 'ACTIVE' } as const;

interface Bucket {
  _id: string | null;
  files: number;
  bytes: number;
}

interface DashboardFacets {
  totals: { _id: string; files: number; bytes: number }[];
  by_store: Bucket[];
  by_kind: Bucket[];
  by_surface: Bucket[];
  by_source: Bucket[];
  uploads_by_day: { _id: string; uploads: number; bytes: number }[];
  deletes_by_day: { _id: string; deletes: number }[];
  top_uploaders: Bucket[];
  scan: { _id: { status?: string | null; risk?: string | null }; n: number }[];
}

/** The window the dashboard covers: 30 days unless asked, never under 1 or over 365. */
export function clampDays(days?: number | null): number {
  const value = Math.round(Number(days ?? 30));
  if (!Number.isFinite(value)) return 30;
  return Math.min(365, Math.max(1, value));
}

const breakdown = (field: string): PipelineStage.FacetPipelineStage[] => [
  { $match: ACTIVE },
  { $group: { _id: `$${field}`, files: { $sum: 1 }, bytes: { $sum: '$size_bytes' } } },
  { $sort: { files: -1 } },
];

const perDay = (field: string, zone: string) => ({ $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: zone } });

function facets(since: Date, zone: string): Record<string, PipelineStage.FacetPipelineStage[]> {
  return {
    totals: [{ $group: { _id: '$status', files: { $sum: 1 }, bytes: { $sum: '$size_bytes' } } }],
    by_store: breakdown('store'),
    by_kind: breakdown('kind'),
    by_surface: breakdown('surface'),
    by_source: breakdown('source'),
    uploads_by_day: [
      { $match: { created_at: { $gte: since } } },
      { $group: { _id: perDay('created_at', zone), uploads: { $sum: 1 }, bytes: { $sum: '$size_bytes' } } },
    ],
    deletes_by_day: [
      { $match: { status: 'DELETED', deleted_at: { $gte: since } } },
      { $group: { _id: perDay('deleted_at', zone), deletes: { $sum: 1 } } },
    ],
    top_uploaders: [
      { $match: { created_at: { $gte: since }, uploaded_by_id: { $nin: [null, ''] } } },
      { $group: { _id: '$uploaded_by_id', files: { $sum: 1 }, bytes: { $sum: '$size_bytes' } } },
      { $sort: { files: -1, bytes: -1 } },
      { $limit: TOP_UPLOADERS },
    ],
    // The latest AI check of each image uploaded in the window (index: url + created_at).
    scan: [
      { $match: { ...ACTIVE, kind: 'IMAGE', created_at: { $gte: since } } },
      {
        $lookup: {
          from: MediaScanLogModel.collection.name,
          let: { url: '$url' },
          pipeline: [
            { $match: { $expr: { $eq: ['$url', '$$url'] } } },
            { $sort: { created_at: -1 } },
            { $limit: 1 },
            { $project: { _id: 0, status: 1, risk: 1 } },
          ],
          as: 'latest',
        },
      },
      { $project: { latest: { $arrayElemAt: ['$latest', 0] } } },
      { $group: { _id: { status: '$latest.status', risk: '$latest.risk' }, n: { $sum: 1 } } },
    ],
  };
}

const toBuckets = (rows: Bucket[]) => rows.map((row) => ({ key: row._id ?? '', files: row.files, bytes: row.bytes }));

/** Pending, then the verdicts; a check that never ended (failed, skipped) is not a verdict, so it reads as not scanned. */
function scanStats(rows: DashboardFacets['scan']) {
  const stats = { pending: 0, low: 0, medium: 0, high: 0, not_scanned: 0 };
  for (const { _id, n } of rows) {
    if (_id.status === 'PENDING') stats.pending += n;
    else if (_id.status === 'COMPLETED' && _id.risk === 'LOW') stats.low += n;
    else if (_id.status === 'COMPLETED' && _id.risk === 'MEDIUM') stats.medium += n;
    else if (_id.status === 'COMPLETED' && _id.risk === 'HIGH') stats.high += n;
    else stats.not_scanned += n;
  }
  return stats;
}

export async function uploadsDashboard(daysInput?: number | null) {
  const days = clampDays(daysInput);
  const now = new Date();
  const since = new Date(now.getTime() - days * DAY_MS);
  const zone = getAppTimeZone();
  const [[facet], disk] = await Promise.all([
    MediaFileModel.aggregate<DashboardFacets>([{ $facet: facets(since, zone) }]),
    vpsDiskUsage(),
  ]);
  const active = facet.totals.find((row) => row._id === 'ACTIVE');
  const deleted = facet.totals.find((row) => row._id === 'DELETED');
  const uploads = new Map(facet.uploads_by_day.map((row) => [row._id, row]));
  const deletes = new Map(facet.deletes_by_day.map((row) => [row._id, row.deletes]));
  const uploaders = facet.top_uploaders.map((row) => String(row._id));
  const names = await resolveEntities(uploaders);
  const vpsBytes = facet.by_store.find((row) => row._id === 'VPS')?.bytes ?? 0;
  return {
    total_files: active?.files ?? 0,
    total_bytes: active?.bytes ?? 0,
    deleted_files: deleted?.files ?? 0,
    by_store: toBuckets(facet.by_store),
    by_kind: toBuckets(facet.by_kind),
    by_surface: toBuckets(facet.by_surface),
    by_source: toBuckets(facet.by_source),
    // Every day of the window in the admin's time zone: a quiet day is a zero, not a gap.
    by_day: dayKeys(since, now, zone).map((date) => ({
      date,
      uploads: uploads.get(date)?.uploads ?? 0,
      deletes: deletes.get(date) ?? 0,
      bytes: uploads.get(date)?.bytes ?? 0,
    })),
    top_uploaders: facet.top_uploaders.map((row, i) => ({
      user: { id: uploaders[i], name: names.get(uploaders[i]) || uploaders[i] },
      files: row.files,
      bytes: row.bytes,
    })),
    disk: {
      total_bytes: disk?.total_bytes ?? 0,
      free_bytes: disk?.free_bytes ?? 0,
      used_by_media_bytes: vpsBytes,
      reserve_bytes: disk?.reserve_bytes ?? 0,
    },
    scan: scanStats(facet.scan),
  };
}
