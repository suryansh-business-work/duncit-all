import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';
import { ReelExportModel } from '../../reel.export.model';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { reelExportService, type ReelExportStartInput } from '../../reel.export.service';
import { reelService } from '../../reel.service';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { spendUploadTicket } from '@modules/platform/upload/uploadTicket';

const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-exports-'));

jest.mock('@modules/platform/upload/buildArtifactStore', () => ({
  artifactsRoot: () => mockRoot,
  servedFileUrl: async (folder: string, name: string) => `https://api.test/app-builds/${folder}/${name}`,
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test/' }) }));
jest.mock('../../reel.media', () => ({
  reelMediaLinks: async () => ({ media: (id: string) => `media:${id}`, thumbnail: (id: string) => `thumb:${id}` }),
}));

const ACTOR = { id: 'user-1', email: 'reels@duncit.com' };
const GB = 1024 * 1024 * 1024;
const BAD_INPUT = { extensions: { code: 'BAD_USER_INPUT' } };
const CONFLICT = { extensions: { code: 'CONFLICT' } };

/** A disk of `freeGb` free out of `totalGb`, as statfs reports it in 1 KiB blocks. */
function disk(freeGb: number, totalGb = 100) {
  return jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 1024, bavail: (freeGb * GB) / 1024, blocks: (totalGb * GB) / 1024 } as fs.StatsFs);
}

const input = async (over: Partial<ReelExportStartInput> = {}): Promise<ReelExportStartInput> => {
  const reel = await reelService.create({ name: 'Jam night recap' }, ACTOR);
  return { project_id: reel.id, container: 'mp4', video_codec: 'h264', width: 1080, height: 1920, fps: 30, duration_ms: 15_000, ...over };
};

const filePath = (storedName: string) => path.join(mockRoot, 'reel-exports', storedName);

async function uploaded(bytes = 'mp4-bytes') {
  const started = await reelExportService.startBrowser(await input(), ACTOR);
  const target = await reelExportService.prepareUpload(started.id, bytes.length, ACTOR);
  const doc = await ReelExportModel.findById(started.id).orFail();
  fs.writeFileSync(filePath(doc.stored_name), bytes);
  return { started, target, storedName: doc.stored_name };
}

beforeEach(() => {
  disk(50);
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  fs.rmSync(mockRoot, { recursive: true, force: true });
});

describe('reelExportService.startBrowser', () => {
  it('keeps a RENDERING record from the first frame, with the type the server decides', async () => {
    const started = await reelExportService.startBrowser(await input({ container: ' MP4 ', file_name: 'jam.mp4', scale: 2, muted: true }), ACTOR);
    expect(started).toMatchObject({
      project_name: 'Jam night recap',
      engine: 'BROWSER',
      status: 'RENDERING',
      file_name: 'jam.mp4',
      container: 'mp4',
      mime_type: 'video/mp4',
      video_codec: 'h264',
      width: 1080,
      height: 1920,
      scale: 2,
      muted: true,
      requested_by: ACTOR.email,
      download_url: null,
      error: null,
    });
  });

  it('names the file after the reel when no name is given', async () => {
    const started = await reelExportService.startBrowser(await input({ container: 'webm', video_codec: 'vp9' }), ACTOR);
    expect(started).toMatchObject({ file_name: 'Jam night recap.webm', mime_type: 'video/webm' });
  });

  it.each([
    [{ container: 'exe' }, 'That file type cannot be exported.'],
    [{ video_codec: 'divx' }, 'That video codec cannot be exported.'],
    [{ scale: 9 }, 'The export size is out of range.'],
    [{ width: -1 }, 'The width is out of range.'],
    [{ fps: 500 }, 'The frame rate is out of range.'],
    [{ duration_ms: Number.NaN }, 'The length is out of range.'],
  ])('refuses %p', async (over, message) => {
    await expect(reelExportService.startBrowser(await input(over), ACTOR)).rejects.toMatchObject({ ...BAD_INPUT, message });
    expect(await ReelExportModel.countDocuments()).toBe(0);
  });

  it('refuses a reel that does not exist', async () => {
    const missing = { ...(await input()), project_id: new Types.ObjectId().toString() };
    await expect(reelExportService.startBrowser(missing, ACTOR)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('reelExportService.prepareUpload and complete', () => {
  it('hands out a one-time ticket for a named file, then measures the file and keeps it READY', async () => {
    const { started, target, storedName } = await uploaded('twelve bytes');
    expect(target.upload_url).toBe('https://api.test/upload');
    expect(target.export.status).toBe('UPLOADING');
    expect(storedName).toMatch(/^[\da-f-]{36}-Jam_night_recap\.mp4$/);
    expect(spendUploadTicket(target.ticket)).toMatchObject({ store: 'reel-exports', destination: storedName, userId: ACTOR.id });

    const ready = await reelExportService.complete(started.id);
    expect(ready).toMatchObject({
      status: 'READY',
      size_bytes: 12,
      progress: 1,
      download_url: `https://api.test/app-builds/reel-exports/${storedName}`,
    });
    expect(ready.completed_at).toMatch(/^\d{4}-/);
    // Completing twice is harmless: the record is already final.
    await expect(reelExportService.complete(started.id)).resolves.toMatchObject({ status: 'READY' });
  });

  it('fails the record when the file never arrived', async () => {
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    await reelExportService.prepareUpload(started.id, 100, ACTOR);
    await expect(reelExportService.complete(started.id)).rejects.toMatchObject({ ...BAD_INPUT, message: 'The file did not reach the server. Export again.' });
    await expect(reelExportService.get(started.id)).resolves.toMatchObject({ status: 'FAILED', error: 'The file did not reach the server.' });
  });

  it.each([
    [0, 'The rendered file is empty.'],
    [Number.NaN, 'The rendered file is empty.'],
    [UPLOAD_MAX_BYTES + 1, 'The file is larger than 300 MB, the most an export can keep. Export a shorter or smaller file.'],
  ])('refuses a file of %p bytes', async (size, message) => {
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    await expect(reelExportService.prepareUpload(started.id, size, ACTOR)).rejects.toMatchObject({ ...BAD_INPUT, message });
  });

  it('refuses a file that would leave the shared disk short, so the database keeps its room', async () => {
    jest.restoreAllMocks();
    disk(6);
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    // Under the per-file cap, so it is the disk that refuses it: 6 GB free of 100 is below the 10% reserve.
    await expect(reelExportService.prepareUpload(started.id, 200 * 1024 * 1024, ACTOR)).rejects.toMatchObject({ extensions: { code: 'STORAGE_FULL' } });
    await expect(reelExportService.get(started.id)).resolves.toMatchObject({ status: 'RENDERING' });
  });

  it('lets an upload through when the disk cannot be measured', async () => {
    jest.restoreAllMocks();
    jest.spyOn(fs.promises, 'statfs').mockRejectedValue(new Error('ENOSYS'));
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    await expect(reelExportService.prepareUpload(started.id, 10, ACTOR)).resolves.toMatchObject({ export: { status: 'UPLOADING' } });
  });

  it('refuses an upload for a finished export and for a cloud render', async () => {
    const { started } = await uploaded();
    await reelExportService.complete(started.id);
    await expect(reelExportService.prepareUpload(started.id, 10, ACTOR)).rejects.toMatchObject(CONFLICT);
    const cloud = await ReelExportModel.create({ project_id: started.project_id, engine: 'CLOUD', status: 'RENDERING' });
    await expect(reelExportService.prepareUpload(String(cloud._id), 10, ACTOR)).rejects.toMatchObject(CONFLICT);
  });

  it('refuses to complete an export that is not uploading, and one that does not exist', async () => {
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    await expect(reelExportService.complete(started.id)).rejects.toMatchObject(CONFLICT);
    await expect(reelExportService.complete('nope')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('reelExportService.fail, cancel and remove', () => {
  it('keeps why an export failed and removes its part-file', async () => {
    const { started, storedName } = await uploaded();
    await expect(reelExportService.fail(started.id, '  Encoder ran out of memory  ')).resolves.toMatchObject({ status: 'FAILED', error: 'Encoder ran out of memory' });
    expect(fs.existsSync(filePath(storedName))).toBe(false);
  });

  it('gives a failure with no reason a generic one', async () => {
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    await expect(reelExportService.fail(started.id, '   ')).resolves.toMatchObject({ error: 'The export failed.' });
  });

  it('never fails a READY export after the fact, and keeps its file', async () => {
    const { started, storedName } = await uploaded();
    await reelExportService.complete(started.id);
    await expect(reelExportService.fail(started.id, 'late')).resolves.toMatchObject({ status: 'READY' });
    expect(fs.existsSync(filePath(storedName))).toBe(true);
  });

  it('cancels an export still going and refuses one already finished', async () => {
    const started = await reelExportService.startBrowser(await input(), ACTOR);
    await expect(reelExportService.cancel(started.id)).resolves.toMatchObject({ status: 'CANCELLED', error: 'Cancelled.' });
    await expect(reelExportService.cancel(started.id)).rejects.toMatchObject(CONFLICT);
  });

  it('deletes the record and its file; a file already gone does not block it', async () => {
    const { started, storedName } = await uploaded();
    await reelExportService.complete(started.id);
    fs.rmSync(filePath(storedName));
    await expect(reelExportService.remove(started.id)).resolves.toBe(true);
    await expect(reelExportService.get(started.id)).resolves.toBeNull();
    await expect(reelExportService.remove(started.id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('records a finished export for the Uploads portal, and marks it deleted with the export', async () => {
    const { started, storedName } = await uploaded('twelve bytes');
    await reelExportService.complete(started.id);
    const fileId = `reel-exports/${storedName}`;
    const landed = async (status: string) => {
      for (let i = 0; i < 50; i += 1) {
        if (await MediaFileModel.exists({ store: 'VPS', file_id: fileId, status })) return true;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return false;
    };
    expect(await landed('ACTIVE')).toBe(true);
    expect(await MediaFileModel.findOne({ file_id: fileId }).lean()).toMatchObject({
      source: 'REEL_EXPORT',
      kind: 'VIDEO',
      size_bytes: 12,
      url: `https://api.test/app-builds/reel-exports/${storedName}`,
      uploaded_by_id: ACTOR.id,
      folder: '/reel-exports',
    });
    await reelExportService.remove(started.id);
    expect(await landed('DELETED')).toBe(true);
  });

  it('takes every export of a deleted reel with it, files included', async () => {
    const { started, storedName } = await uploaded();
    await reelExportService.complete(started.id);
    await reelService.remove(started.project_id);
    expect(await ReelExportModel.countDocuments({ project_id: started.project_id })).toBe(0);
    expect(fs.existsSync(filePath(storedName))).toBe(false);
  });
});

describe('reelExportService.list', () => {
  it('lists one reel’s exports newest first, and nothing for a bad id', async () => {
    const first = await reelExportService.startBrowser(await input(), ACTOR);
    const second = await reelExportService.startBrowser({ ...(await input()), project_id: first.project_id }, ACTOR);
    const listed = await reelExportService.list(first.project_id);
    expect(listed.map((one) => one.id)).toEqual([second.id, first.id]);
    await expect(reelExportService.list('bad')).resolves.toEqual([]);
    await expect(reelExportService.get('bad')).resolves.toBeNull();
  });

  it('closes exports that went silent past their deadline, each with its reason', async () => {
    const reel = await input();
    const old = new Date(Date.now() - 4 * 60 * 60_000);
    const recent = new Date(Date.now() - 30 * 60_000);
    const docs = await ReelExportModel.insertMany([
      { project_id: reel.project_id, engine: 'BROWSER', status: 'UPLOADING', stored_name: 'gone.mp4' },
      { project_id: reel.project_id, engine: 'CLOUD', status: 'RENDERING' },
      { project_id: reel.project_id, engine: 'CLOUD', status: 'QUEUED' },
    ]);
    await ReelExportModel.collection.updateOne({ _id: docs[0]._id }, { $set: { updated_at: old } });
    await ReelExportModel.collection.updateOne({ _id: docs[1]._id }, { $set: { updated_at: new Date(Date.now() - 2 * 60 * 60_000) } });
    await ReelExportModel.collection.updateOne({ _id: docs[2]._id }, { $set: { updated_at: recent } });
    const byId = new Map((await reelExportService.list(reel.project_id)).map((one) => [one.id, one]));
    expect(byId.get(String(docs[0]._id))).toMatchObject({ status: 'FAILED', error: expect.stringContaining('studio tab was closed') });
    expect(byId.get(String(docs[1]._id))).toMatchObject({ status: 'FAILED', error: expect.stringContaining('cloud render stopped reporting') });
    expect(byId.get(String(docs[2]._id))).toMatchObject({ status: 'QUEUED' });
  });

  it('judges a queued cloud render from its dispatch, not from the last write', async () => {
    const reel = await input();
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
    const queued = { project_id: reel.project_id, engine: 'CLOUD', status: 'QUEUED' };
    const [waiting, gaveUp, undated] = await ReelExportModel.insertMany([
      { ...queued, dispatched_at: ago(90) },
      { ...queued, dispatched_at: ago(121) },
      queued,
    ]);
    // Past the 60 minutes a running render may stay silent, but still inside the queue limit.
    await ReelExportModel.collection.updateMany({ _id: { $in: [waiting._id, gaveUp._id] } }, { $set: { created_at: ago(300), updated_at: ago(90) } });
    await ReelExportModel.collection.updateOne({ _id: undated._id }, { $set: { created_at: ago(121) } });
    const byId = new Map((await reelExportService.list(reel.project_id)).map((one) => [one.id, one]));
    expect(byId.get(String(waiting._id))).toMatchObject({ status: 'QUEUED', error: null });
    const reason = 'No GitHub Actions runner picked up the render in time. Export again.';
    expect(byId.get(String(gaveUp._id))).toMatchObject({ status: 'FAILED', error: reason });
    expect(byId.get(String(undated._id))).toMatchObject({ status: 'FAILED', error: reason });
  });

  it('starts the 60-minute clock of a cloud render when it starts rendering', async () => {
    const reel = await input();
    const doc = await ReelExportModel.create({ project_id: reel.project_id, engine: 'CLOUD', status: 'RENDERING', dispatched_at: new Date(Date.now() - 170 * 60_000) });
    await expect(reelExportService.list(reel.project_id)).resolves.toMatchObject([{ id: String(doc._id), status: 'RENDERING' }]);
  });
});
