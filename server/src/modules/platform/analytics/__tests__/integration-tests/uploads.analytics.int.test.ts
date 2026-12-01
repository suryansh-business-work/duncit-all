/**
 * Analytics > Uploads against a real database: what is stored now, what was
 * uploaded and deleted per period, where files come from, and how unfinished
 * uploads and the latest Media Organizer run ended.
 */
import { Types } from 'mongoose';
import { MediaRelocationModel } from '@modules/platform/upload/mediaRelocation.model';
import { UploadSessionModel } from '@modules/platform/uploadedFile/uploadSession.model';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { uploadsAnalytics } from '../../entity/uploads.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MB = 1024 * 1024;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((b) => b.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

let nextNo = 0;
interface FileSeed {
  at: Date;
  bytes: number;
  store?: string;
  kind?: string;
  surface?: string | null;
  source?: string;
  origin?: string;
  by?: string | null;
  deletedAt?: Date;
}
const file = ({ at, bytes, store = 'IMAGEKIT', kind = 'IMAGE', surface = 'PORTALS', source = 'UPLOAD', origin = '', by = null, deletedAt }: FileSeed) => {
  nextNo += 1;
  return {
    store, kind, source, origin,
    status: deletedAt ? 'DELETED' : 'ACTIVE',
    url: `https://x.test/${nextNo}`, file_id: `f${nextNo}`, file_name: `f${nextNo}.bin`, size_bytes: bytes,
    ...(surface === null ? {} : { surface }),
    uploaded_by_id: by, deleted_at: deletedAt ?? null, created_at: at,
  };
};
const session = (status: string, expires_at: Date) => ({
  kind: 'LINK', status, expires_at, user_id: 'u1', folder: '/x', created_at: ago(0),
});
const relocation = (run_id: string, status: string) => {
  nextNo += 1;
  return { _id: new Types.ObjectId(), run_id, file_path: `/f${nextNo}`, status, owners: [], refs: [] };
};
const soon = new Date(NOW.getTime() + 10 * 60_000);
const past = new Date(NOW.getTime() - 10 * 60_000);

async function seed() {
  await MediaFileModel.collection.insertMany([
    file({ at: ago(1), bytes: 2 * MB, origin: 'admin.duncit.com', by: 'u1' }),
    file({ at: ago(2), bytes: 4 * MB, origin: 'admin.duncit.com', by: 'u1', kind: 'DOCUMENT' }),
    file({ at: ago(3), bytes: 30 * MB, store: 'VPS', kind: 'VIDEO', surface: 'MOBILE', origin: 'MOBILE app', by: 'u2' }),
    // Deleted since: still an upload of the period, no longer stored.
    file({ at: ago(4), bytes: 4 * MB, origin: 'admin.duncit.com', by: 'u3', deletedAt: ago(1) }),
    // No origin, no uploader and no recorded app.
    file({ at: ago(5), bytes: 2 * MB, surface: '', by: '', source: 'BACKFILL' }),
    file({ at: ago(40), bytes: 6 * MB, surface: 'MCP', source: 'MCP', origin: 'mcp', by: 'u1' }),
    file({ at: ago(41), bytes: 2 * MB, by: 'u4', deletedAt: ago(35) }),
    // Before both periods, deleted before both periods, and recorded before surfaces were.
    file({ at: ago(90), bytes: 10 * MB, surface: null }),
    file({ at: ago(95), bytes: MB, deletedAt: ago(80) }),
  ] as never[]);
  await UploadSessionModel.collection.insertMany([
    session('OPEN', soon),
    // Past their time and never finished: the sweep is about to fail them.
    session('OPEN', past),
    session('PROCESSING', past),
    session('COMPLETED', past),
    session('FAILED', past),
    session('CANCELLED', soon),
  ] as never[]);
  await MediaRelocationModel.collection.insertMany([
    relocation('older', 'DONE'),
    relocation('older', 'FAILED'),
    relocation('latest', 'DONE'),
    relocation('latest', 'DONE'),
    relocation('latest', 'SHARED'),
  ] as never[]);
}

describe('uploadsAnalytics', () => {
  it('reads what is stored now and what was uploaded and deleted in both periods', async () => {
    await seed();
    const page = await uploadsAnalytics(window);

    expect(kpi(page, 'upl_files')).toMatchObject({ value: 6, previous: null });
    expect(kpi(page, 'upl_bytes')).toMatchObject({ value: 54 * MB, previous: null, format: 'BYTES' });
    // 30 of the 54 MB stored are on the VPS.
    expect(kpi(page, 'upl_vps_share')).toMatchObject({ value: 55.6, previous: null, format: 'PERCENT' });
    expect(kpi(page, 'upl_uploaded')).toMatchObject({ value: 5, previous: 2 });
    expect(kpi(page, 'upl_uploaded_bytes')).toMatchObject({ value: 42 * MB, previous: 8 * MB });
    expect(kpi(page, 'upl_avg_size')).toMatchObject({ value: Math.round((42 * MB) / 5), previous: 4 * MB });
    expect(kpi(page, 'upl_uploaders')).toMatchObject({ value: 3, previous: 2 });
    expect(kpi(page, 'upl_deleted')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
    expect(kpi(page, 'upl_sessions_failed')).toMatchObject({ value: 3, previous: null });
  });

  it('splits what is stored by kind, store, app and source', async () => {
    await seed();
    const page = await uploadsAnalytics(window);

    expect(slices(page, 'upl_by_kind')).toEqual({ IMAGE: 4, VIDEO: 1, AUDIO: 0, DOCUMENT: 1, ARCHIVE: 0, OTHER: 0 });
    expect(breakdownOf(page, 'upl_by_store')).toMatchObject({ format: 'BYTES', scope: 'ALL_TIME' });
    expect(slices(page, 'upl_by_store')).toEqual({ IMAGEKIT: 24 * MB, VPS: 30 * MB });
    expect(slices(page, 'upl_by_surface')).toEqual({ PORTALS: 2, MOBILE: 1, MWEB: 0, MCP: 1, SYSTEM: 0, none: 2 });
    expect(slices(page, 'upl_by_source')).toEqual({
      UPLOAD: 4, IMPORT: 0, REEL_EXPORT: 0, APP_BUILD: 0, MCP: 1, BACKFILL: 1,
    });
  });

  it('counts an unfinished upload past its time as failed, and reads only the latest organizer run', async () => {
    await seed();
    const page = await uploadsAnalytics(window);

    expect(slices(page, 'upl_sessions')).toEqual({ OPEN: 1, PROCESSING: 0, COMPLETED: 1, FAILED: 3, CANCELLED: 1 });
    expect(slices(page, 'upl_relocations')).toEqual({
      PENDING: 0, DONE: 2, IN_PLACE: 0, SHARED: 1, FAILED: 0, ROLLED_BACK: 0,
    });
  });

  it('draws uploads, deletions, bytes and stores per day', async () => {
    await seed();
    const page = await uploadsAnalytics(window);

    expect(sum(series(page, 'upl_activity', 'upl_uploaded'))).toBe(5);
    expect(sum(series(page, 'upl_activity', 'upl_deleted'))).toBe(1);
    expect(page.trends.find((t) => t.key === 'upl_volume')?.format).toBe('BYTES');
    expect(sum(series(page, 'upl_volume', 'upl_uploaded_bytes'))).toBe(42 * MB);
    expect(sum(series(page, 'upl_stores', 'upl_to_imagekit'))).toBe(4);
    const day = window.buckets.indexOf(dayKeyIn(ago(3), window.zone));
    expect(series(page, 'upl_stores', 'upl_to_vps')[day]).toBe(1);
  });

  it('ranks where files came from, and files with no origin nowhere', async () => {
    await seed();
    const board = (await uploadsAnalytics(window)).leaderboard;

    expect(board?.rows).toEqual([
      { id: 'admin.duncit.com', name: 'admin.duncit.com', caption: null, values: [3, 10 * MB, 2, 0, 1] },
      { id: 'MOBILE app', name: 'MOBILE app', caption: null, values: [1, 30 * MB, 0, 1, 0] },
    ]);
  });

  it('links every widget to the Uploads console', async () => {
    const page = await uploadsAnalytics(window);
    expect(page.link).toEqual({ surface: 'uploads', path: '/' });
    expect(kpi(page, 'upl_vps_share')?.link).toEqual({ surface: 'uploads', path: '/files?store=VPS' });
    expect(breakdownOf(page, 'upl_relocations')?.link).toEqual({ surface: 'uploads', path: '/organizer' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
  });

  it('reads an empty database as zeros', async () => {
    const page = await uploadsAnalytics(window);
    expect(page.kpis).toHaveLength(9);
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.breakdowns.every((b) => b.slices.every((s) => s.value === 0))).toBe(true);
    expect(page.trends.every((t) => t.series.every((s) => sum(s.values) === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
