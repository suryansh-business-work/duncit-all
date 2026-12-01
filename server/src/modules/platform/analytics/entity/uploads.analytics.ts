import { MEDIA_KINDS } from '@modules/platform/upload/mediaKind';
import { RELOCATION_STATUSES } from '@modules/platform/upload/mediaRelocation.model';
import { MEDIA_STORES } from '@modules/platform/upload/mediaStore';
import { MEDIA_FILE_SOURCES } from '@modules/platform/uploadedFile/uploadedFile.model';
import { UPLOAD_SESSION_STATUSES } from '@modules/platform/uploadedFile/uploadSession.model';
import { countOf, splitPeriod, sumBy, type PeriodTotals } from './aggregates';
import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  countUploaders,
  loadDeleteDays,
  loadLatestRelocations,
  loadOrigins,
  loadSessions,
  loadStored,
  loadUploadDays,
  type OriginRow,
  type StoredRow,
  type UploadDay,
} from './uploads.data';

/**
 * Analytics > Uploads: how many files are stored and how much room they take,
 * what is being added and removed, where files come from and which store holds
 * them, and whether large uploads and the Media Organizer get through.
 */

const PAGE = consoleLink('uploads', '/');
const FILES = consoleLink('uploads', '/files');
const SESSIONS = consoleLink('uploads', '/upload');
const ORGANIZER = consoleLink('uploads', '/organizer');

/** Where a file came from, as the records name it; `none` is a file with no recorded app. */
const SURFACES = ['PORTALS', 'MOBILE', 'MWEB', 'MCP', 'SYSTEM', 'none'] as const;
const BYTES = { format: 'BYTES' } as const;
const LIVE = { scope: 'ALL_TIME' } as const;

const filesOf = (row: StoredRow) => row.files;
const bytesOf = (row: StoredRow) => row.bytes;

function uploadTotals(days: readonly UploadDay[], window: AnalyticsWindow) {
  return {
    files: splitPeriod(days, window, (row) => row.files),
    bytes: splitPeriod(days, window, (row) => row.bytes),
    imagekit: splitPeriod(days, window, (row) => row.imagekit),
    vps: splitPeriod(days, window, (row) => row.vps),
  };
}

type UploadTotals = ReturnType<typeof uploadTotals>;

/** Whole bytes per file: a fraction of a byte is no size. */
const sizePerFile = (bytes: number, files: number) => (files > 0 ? Math.round(bytes / files) : 0);

interface KpiInput {
  stored: readonly StoredRow[];
  uploads: UploadTotals;
  deletes: PeriodTotals;
  uploaders: readonly [number, number];
  failedSessions: number;
}

function uploadKpis({ stored, uploads, deletes, uploaders, failedSessions }: KpiInput): AnalyticsKpi[] {
  const { files, bytes } = uploads;
  const storedBytes = total(stored.map(bytesOf));
  const vpsBytes = total(stored.filter((row) => row._id.store === 'VPS').map(bytesOf));
  const worse = { higherIsBetter: false } as const;
  return [
    kpi('upl_files', total(stored.map(filesOf)), null, { link: FILES }),
    kpi('upl_bytes', storedBytes, null, { ...BYTES, ...worse, link: FILES }),
    kpi('upl_vps_share', pct(vpsBytes, storedBytes), null, {
      format: 'PERCENT',
      link: consoleLink('uploads', '/files?store=VPS'),
    }),
    kpi('upl_uploaded', files.now, files.before, { link: FILES }),
    kpi('upl_uploaded_bytes', bytes.now, bytes.before, { ...BYTES, link: FILES }),
    kpi('upl_avg_size', sizePerFile(bytes.now, files.now), sizePerFile(bytes.before, files.before), {
      ...BYTES,
      ...worse,
      link: FILES,
    }),
    kpi('upl_uploaders', uploaders[0], uploaders[1], { link: FILES }),
    kpi('upl_deleted', deletes.now, deletes.before, { ...worse, link: FILES }),
    kpi('upl_sessions_failed', failedSessions, null, { ...worse, link: SESSIONS }),
  ];
}

function uploadTrends(uploads: UploadTotals, deletes: PeriodTotals, window: AnalyticsWindow): AnalyticsTrend[] {
  return [
    trend('upl_activity', window, [
      { key: 'upl_uploaded', values: uploads.files.series },
      { key: 'upl_deleted', values: deletes.series },
    ]),
    trend('upl_volume', window, [{ key: 'upl_uploaded_bytes', values: uploads.bytes.series }], 'BYTES'),
    trend('upl_stores', window, [
      { key: 'upl_to_imagekit', values: uploads.imagekit.series },
      { key: 'upl_to_vps', values: uploads.vps.series },
    ]),
  ];
}

function uploadBreakdowns(
  stored: readonly StoredRow[],
  sessions: ReadonlyMap<string, number>,
  relocations: ReadonlyMap<string, number>
): AnalyticsBreakdown[] {
  const byKind = sumBy(stored, (row) => row._id.kind, filesOf);
  const byStore = sumBy(stored, (row) => row._id.store, bytesOf);
  const bySurface = sumBy(stored, (row) => row._id.surface || 'none', filesOf);
  const bySource = sumBy(stored, (row) => row._id.source, filesOf);
  return [
    breakdown('upl_by_kind', fixedSlices(MEDIA_KINDS, byKind), { ...LIVE, link: FILES }),
    breakdown('upl_by_store', fixedSlices(MEDIA_STORES, byStore), { ...LIVE, ...BYTES, link: FILES }),
    breakdown('upl_by_surface', fixedSlices(SURFACES, bySurface), { ...LIVE, link: FILES }),
    breakdown('upl_by_source', fixedSlices(MEDIA_FILE_SOURCES, bySource), { ...LIVE, link: FILES }),
    breakdown('upl_sessions', fixedSlices(UPLOAD_SESSION_STATUSES, sessions), {
      ...LIVE,
      ordered: true,
      link: SESSIONS,
    }),
    breakdown('upl_relocations', fixedSlices(RELOCATION_STATUSES, relocations), {
      ...LIVE,
      ordered: true,
      link: ORGANIZER,
    }),
  ];
}

/** The apps and consoles that uploaded the most in the period. */
function originLeaderboard(origins: readonly OriginRow[]): AnalyticsLeaderboard {
  return {
    key: 'upl_origins',
    columns: [
      { key: 'upl_uploaded', format: 'COUNT' },
      { key: 'upl_uploaded_bytes', format: 'BYTES' },
      { key: 'upl_images', format: 'COUNT' },
      { key: 'upl_videos', format: 'COUNT' },
      { key: 'upl_deleted_since', format: 'COUNT' },
    ],
    link: FILES,
    rows: origins.map((row) => ({
      id: row._id,
      name: row._id,
      caption: null,
      values: [row.files, row.bytes, row.images, row.videos, row.deleted],
    })),
  };
}

export async function uploadsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [stored, days, deleteDays, uploaders, uploadersBefore, origins, sessionRows, relocations] = await Promise.all([
    loadStored(),
    loadUploadDays(window),
    loadDeleteDays(window),
    countUploaders(window.from, window.to),
    countUploaders(window.prevFrom, window.prevTo),
    loadOrigins(window.from, window.to),
    loadSessions(new Date()),
    loadLatestRelocations(),
  ]);
  const uploads = uploadTotals(days, window);
  const deletes = splitPeriod(deleteDays, window, countOf);
  const sessions = countMap(sessionRows);
  return linkEverything(
    {
      kpis: uploadKpis({
        stored,
        uploads,
        deletes,
        uploaders: [uploaders, uploadersBefore],
        failedSessions: sessions.get('FAILED') ?? 0,
      }),
      trends: uploadTrends(uploads, deletes, window),
      breakdowns: uploadBreakdowns(stored, sessions, countMap(relocations)),
      leaderboard: originLeaderboard(origins),
    },
    PAGE
  );
}
