import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { MediaScanLogModel } from '@modules/ai/aiMonitoring/aiMonitoring.model';
import { mediaLibraryService, type MediaItem } from '@modules/platform/upload/mediaLibrary.service';
import { uploadedFileResolvers } from '../../uploadedFile.resolver';
import { MediaFileEventModel, MediaFileModel } from '../../uploadedFile.model';
import { writeUploadedFile, type RecordUploadInput } from '../../uploadedFile.recorder';
import { clampDays } from '../../uploadedFile.dashboard';
import { childFolders, clampBrowseLimit, normalizeBrowsePath } from '../../uploadedFile.browse';

const { Query, Mutation } = uploadedFileResolvers;
const reader = () => makeContext({ id: new Types.ObjectId().toString(), roles: ['TECH_MANAGER'] });
const writer = (id = 'u-admin') => makeContext({ id, roles: ['UPLOADS_MANAGER'] });
const GB = 1024 * 1024 * 1024;
let n = 0;

const seed = async (over: Partial<RecordUploadInput> = {}) => {
  n += 1;
  await writeUploadedFile({
    store: 'IMAGEKIT',
    url: `https://ik.imagekit.io/acme/f${n}.jpg`,
    fileId: `ik-${n}`,
    fileName: `f${n}.jpg`,
    folder: '/production/pods/p1/media',
    sizeBytes: 100,
    meta: { userId: 'u1', surface: 'PORTALS', source: 'UPLOAD' },
    ...over,
  });
};

// The dashboard measures the VPS store's volume, which creates the store's folder: keep it out of the repo.
const vpsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uploads-dash-'));
const previousDir = process.env.VPS_MEDIA_DIR;
beforeAll(() => {
  process.env.VPS_MEDIA_DIR = vpsDir;
});
afterAll(() => {
  if (previousDir === undefined) delete process.env.VPS_MEDIA_DIR;
  else process.env.VPS_MEDIA_DIR = previousDir;
  fs.rmSync(vpsDir, { recursive: true, force: true });
});
afterEach(() => jest.restoreAllMocks());

describe('uploadsDashboard', () => {
  it('adds up what is stored, the window’s days, uploaders, AI audit and the disk in one answer', async () => {
    jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: (30 * GB) / 4096, blocks: (200 * GB) / 4096 } as fs.StatsFs);
    const uploader = await UserModel.create({ auth: { email: `uploads-dash-${Date.now()}@duncit.com` }, profile: { first_name: 'Kabir', last_name: 'Das' } });
    const uid = String(uploader._id);
    await seed({ meta: { userId: uid, surface: 'MOBILE' } });
    await seed({ meta: { userId: uid, surface: 'MOBILE' } });
    await seed({ store: 'VPS', fileName: 'big.mp4', url: 'https://server.duncit.com/media/big.mp4', sizeBytes: 30_000_000, meta: { userId: 'u2', source: 'IMPORT' } });
    await seed({ fileName: 'gone.pdf', url: 'https://ik.imagekit.io/acme/gone.pdf', meta: {} });
    await MediaFileModel.updateOne({ file_name: 'gone.pdf' }, { $set: { status: 'DELETED', deleted_at: new Date() } });
    // An old upload: in the totals, outside the window.
    await seed({ fileName: 'old.jpg', url: 'https://ik.imagekit.io/acme/old.jpg', meta: { userId: 'u3' }, createdAt: new Date(Date.now() - 90 * 86_400_000) });
    await MediaScanLogModel.collection.insertMany([
      { url: 'https://ik.imagekit.io/acme/f1.jpg', status: 'COMPLETED', risk: 'LOW', created_at: new Date(Date.now() - 1000) },
      { url: 'https://ik.imagekit.io/acme/f1.jpg', status: 'COMPLETED', risk: 'HIGH', created_at: new Date() },
      { url: 'https://ik.imagekit.io/acme/f2.jpg', status: 'PENDING', risk: 'PENDING', created_at: new Date() },
    ]);

    const dash = await Query.uploadsDashboard({}, { days: 7 }, reader());

    expect(dash).toMatchObject({ total_files: 4, total_bytes: 30_000_300, deleted_files: 1 });
    expect(dash.by_store).toEqual(
      expect.arrayContaining([
        { key: 'IMAGEKIT', files: 3, bytes: 300 },
        { key: 'VPS', files: 1, bytes: 30_000_000 },
      ])
    );
    expect(dash.by_kind).toEqual(expect.arrayContaining([{ key: 'IMAGE', files: 3, bytes: 300 }, { key: 'VIDEO', files: 1, bytes: 30_000_000 }]));
    expect(dash.by_surface).toEqual(expect.arrayContaining([{ key: 'MOBILE', files: 2, bytes: 200 }, { key: '', files: 2, bytes: 30_000_100 }]));
    expect(dash.by_source).toEqual(expect.arrayContaining([{ key: 'IMPORT', files: 1, bytes: 30_000_000 }]));
    expect(dash.by_day.length).toBeGreaterThanOrEqual(7);
    const today = dash.by_day.at(-1);
    expect(today).toMatchObject({ uploads: 4, deletes: 1, bytes: 30_000_300 });
    expect(dash.by_day.slice(0, -2).every((day) => day.uploads === 0)).toBe(true);
    expect(dash.top_uploaders[0]).toEqual({ user: { id: uid, name: 'Kabir Das' }, files: 2, bytes: 200 });
    expect(dash.top_uploaders.map((row) => row.user.id)).not.toContain('u3');
    expect(dash.disk).toEqual({ total_bytes: 200 * GB, free_bytes: 30 * GB, used_by_media_bytes: 30_000_000, reserve_bytes: 20 * GB });
    // f1 latest HIGH, f2 pending; the two other images in the window were never checked.
    expect(dash.scan).toEqual({ pending: 1, low: 0, medium: 0, high: 1, not_scanned: 0 });
  });

  it('answers zeros for an empty record and an unmeasurable disk', async () => {
    jest.spyOn(fs.promises, 'statfs').mockRejectedValue(new Error('ENOSYS'));
    const dash = await Query.uploadsDashboard({}, {}, reader());
    expect(dash).toMatchObject({ total_files: 0, total_bytes: 0, deleted_files: 0, by_store: [], top_uploaders: [] });
    expect(dash.by_day.length).toBeGreaterThanOrEqual(30);
    expect(dash.disk).toEqual({ total_bytes: 0, free_bytes: 0, used_by_media_bytes: 0, reserve_bytes: 0 });
    expect(dash.scan).toEqual({ pending: 0, low: 0, medium: 0, high: 0, not_scanned: 0 });
  });

  it('sorts every check that ended without a verdict, and every verdict, into its bucket', async () => {
    jest.spyOn(fs.promises, 'statfs').mockRejectedValue(new Error('ENOSYS'));
    for (let i = 0; i < 5; i += 1) await seed();
    const urls = Array.from({ length: 5 }, (_v, i) => `https://ik.imagekit.io/acme/f${n - 4 + i}.jpg`);
    await MediaScanLogModel.collection.insertMany([
      { url: urls[0], status: 'COMPLETED', risk: 'LOW', created_at: new Date() },
      { url: urls[1], status: 'COMPLETED', risk: 'MEDIUM', created_at: new Date() },
      { url: urls[2], status: 'FAILED', risk: 'PENDING', created_at: new Date() },
      { url: urls[3], status: 'SKIPPED', risk: 'PENDING', created_at: new Date() },
    ]);
    const dash = await Query.uploadsDashboard({}, { days: 1 }, reader());
    expect(dash.scan).toEqual({ pending: 0, low: 1, medium: 1, high: 0, not_scanned: 3 });
  });

  it('clamps the window to 1..365 days, 30 by default', () => {
    expect(clampDays(undefined)).toBe(30);
    expect(clampDays(0)).toBe(1);
    expect(clampDays(9999)).toBe(365);
    expect(clampDays(Number.NaN)).toBe(30);
    expect(clampDays(6.6)).toBe(7);
  });
});

describe('uploadsBrowse', () => {
  it('lists a folder’s sub-folders with what each holds, and the files directly in it', async () => {
    await seed({ folder: '/production/pods/p1/media', sizeBytes: 10 });
    await seed({ folder: '/production/pods/p1/media', sizeBytes: 20 });
    await seed({ folder: '/production/pods/p2/reels', sizeBytes: 5 });
    await seed({ folder: '/production/pods', fileName: 'top.jpg', url: 'https://ik.imagekit.io/acme/top.jpg' });
    await seed({ folder: '/production/podsX', fileName: 'decoy.jpg', url: 'https://ik.imagekit.io/acme/decoy.jpg' });
    await seed({ folder: '/production/pods/p3', fileName: 'gone.jpg', url: 'https://ik.imagekit.io/acme/gone.jpg' });
    await MediaFileModel.updateOne({ file_name: 'gone.jpg' }, { $set: { status: 'DELETED' } });

    const res = await Query.uploadsBrowse({}, { path: 'production/pods/' }, reader());
    expect(res.path).toBe('/production/pods');
    expect(res.folders).toEqual([
      { name: 'p1', path: '/production/pods/p1', files: 2, bytes: 30 },
      { name: 'p2', path: '/production/pods/p2', files: 1, bytes: 5 },
    ]);
    expect(res.files.map((f) => f.file_name)).toEqual(['top.jpg']);
    expect(res.total_files).toBe(1);
  });

  it('starts at the root, narrows by store and name, and caps the page', async () => {
    await seed({ folder: '/production/a', fileName: 'cat.jpg', url: 'https://ik.imagekit.io/acme/cat.jpg' });
    await seed({ folder: '/staging/b', store: 'VPS', fileName: 'cat-video.mp4', url: 'https://server.duncit.com/media/cat-video.mp4' });
    await seed({ folder: '/production/a', fileName: 'dog.jpg', url: 'https://ik.imagekit.io/acme/dog.jpg' });

    const root = await Query.uploadsBrowse({}, {}, reader());
    expect(root.folders.map((f) => f.name)).toEqual(['production', 'staging']);
    expect(root.files).toEqual([]);

    const vpsCats = await Query.uploadsBrowse({}, { path: '/', store: 'VPS', search: 'CAT' }, reader());
    expect(vpsCats.folders).toEqual([{ name: 'staging', path: '/staging', files: 1, bytes: 100 }]);

    const page = await Query.uploadsBrowse({}, { path: '/production/a', limit: 1 }, reader());
    expect(page.files).toHaveLength(1);
    expect(page.total_files).toBe(2);
  });

  it('normalizes paths, limits and folder rows', () => {
    expect(normalizeBrowsePath(undefined)).toBe('/');
    expect(normalizeBrowsePath(' / a // b / ')).toBe('/a/b');
    expect(clampBrowseLimit(undefined)).toBe(200);
    expect(clampBrowseLimit(0)).toBe(200);
    expect(clampBrowseLimit(Number.NaN)).toBe(200);
    expect(clampBrowseLimit(9999)).toBe(500);
    expect(clampBrowseLimit(12)).toBe(12);
    expect(childFolders('/a', [{ _id: '/a', files: 1, bytes: 1 }, { _id: '/a/', files: 1, bytes: 1 }, { _id: '/b/c', files: 1, bytes: 1 }])).toEqual([]);
  });
});

describe('backfillUploadedFiles', () => {
  const item = (i: number, over: Partial<MediaItem> = {}): MediaItem => ({
    fileId: `bf-${i}`,
    name: `b${i}.jpg`,
    filePath: `/production/legacy/b${i}.jpg`,
    url: `https://ik.imagekit.io/acme/production/legacy/b${i}.jpg`,
    thumbnail: null,
    type: 'file',
    fileType: 'image',
    mime: 'image/jpeg',
    size: 1000 + i,
    width: 10,
    height: 20,
    tags: [],
    createdAt: '2025-03-04T05:06:07.000Z',
    updatedAt: null,
    versionId: null,
    ...over,
  });

  it('adds a BACKFILL record for every library file not yet recorded, and nothing the second time', async () => {
    await seed({ fileId: 'bf-1', url: 'https://ik.imagekit.io/acme/production/legacy/b1.jpg' });
    const page = [item(1), item(2), item(3, { createdAt: 'not a date' }), item(4, { type: 'folder' }), item(5, { createdAt: null })];
    const listPage = jest.spyOn(mediaLibraryService, 'listPage').mockResolvedValue({ items: page, fetched: page.length });

    await expect(Mutation.backfillUploadedFiles({}, {}, writer('u-bf'))).resolves.toEqual({ scanned: 4, added: 3 });
    expect(listPage).toHaveBeenCalledWith({ skip: 0, limit: 1000, sort: 'ASC_CREATED' });
    const two = await MediaFileModel.findOne({ file_id: 'bf-2' }).lean();
    expect(two).toMatchObject({ source: 'BACKFILL', kind: 'IMAGE', folder: '/production/legacy', surface: 'SYSTEM', size_bytes: 1002, width: 10, height: 20 });
    expect(two?.created_at.toISOString()).toBe('2025-03-04T05:06:07.000Z');
    expect(await MediaFileEventModel.countDocuments({ action: 'BACKFILLED', actor_id: 'u-bf' })).toBe(3);
    // The file recorded at upload keeps its record untouched.
    expect((await MediaFileModel.findOne({ file_id: 'bf-1' }).lean())?.source).toBe('UPLOAD');

    await expect(Mutation.backfillUploadedFiles({}, {}, writer())).resolves.toEqual({ scanned: 4, added: 0 });
    expect(await MediaFileModel.countDocuments({ source: 'BACKFILL' })).toBe(3);
  });

  it('pages on while ImageKit sends full pages, counting what it sent rather than what survived the private filter', async () => {
    const full = Array.from({ length: 999 }, (_v, i) => item(100 + i));
    const listPage = jest
      .spyOn(mediaLibraryService, 'listPage')
      .mockResolvedValueOnce({ items: full, fetched: 1000 })
      .mockResolvedValueOnce({ items: [], fetched: 0 });
    await expect(Mutation.backfillUploadedFiles({}, {}, writer())).resolves.toEqual({ scanned: 999, added: 999 });
    expect(listPage).toHaveBeenCalledTimes(2);
    expect(listPage).toHaveBeenLastCalledWith({ skip: 1000, limit: 1000, sort: 'ASC_CREATED' });
  });
});
