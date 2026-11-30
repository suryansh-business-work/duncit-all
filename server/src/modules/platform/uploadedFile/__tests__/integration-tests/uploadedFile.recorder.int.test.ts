import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { MediaFileEventModel, MediaFileModel } from '../../uploadedFile.model';
import {
  appendFileEvent,
  markRecordDeleted,
  recordDeletedFiles,
  recordUploadedFile,
  writeDeletedFiles,
  writeUploadedFile,
  type RecordUploadInput,
} from '../../uploadedFile.recorder';

const upload = (over: Partial<RecordUploadInput> = {}): RecordUploadInput => ({
  store: 'IMAGEKIT',
  url: 'https://ik.imagekit.io/acme/production/pods/p1/media/a.jpg',
  fileId: 'ik-1',
  fileName: 'a.jpg',
  folder: '/production/pods/p1/media',
  sizeBytes: 2048.4,
  width: 640,
  height: 0,
  meta: { userId: 'u1', surface: 'portals', origin: 'admin.duncit.com', source: 'UPLOAD' },
  ...over,
});

/** Let a fire-and-forget write land. */
const settle = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 50; i += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('the write never landed');
};

describe('writeUploadedFile', () => {
  it('records the file with its kind, type, attribution and an UPLOADED event', async () => {
    await expect(writeUploadedFile(upload())).resolves.toBe(true);
    const doc = await MediaFileModel.findOne({ file_id: 'ik-1' }).lean();
    expect(doc).toMatchObject({
      store: 'IMAGEKIT',
      kind: 'IMAGE',
      status: 'ACTIVE',
      source: 'UPLOAD',
      mime_type: 'image/jpeg',
      size_bytes: 2048,
      width: 640,
      height: null,
      surface: 'PORTALS',
      origin: 'admin.duncit.com',
      uploaded_by_id: 'u1',
    });
    const events = await MediaFileEventModel.find({ file_id: doc?._id }).lean();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ action: 'UPLOADED', actor_id: 'u1', origin: 'admin.duncit.com', surface: 'PORTALS' });
  });

  it('is idempotent per store and file id: a second write adds no record and no event', async () => {
    await writeUploadedFile(upload());
    await expect(writeUploadedFile(upload({ fileName: 'renamed.jpg' }))).resolves.toBe(false);
    expect(await MediaFileModel.countDocuments()).toBe(1);
    expect(await MediaFileEventModel.countDocuments()).toBe(1);
    expect((await MediaFileModel.findOne().lean())?.file_name).toBe('a.jpg');
  });

  it('keeps the same file id apart across stores', async () => {
    await writeUploadedFile(upload());
    await writeUploadedFile(upload({ store: 'VPS', url: 'https://server.duncit.com/media/x.jpg' }));
    expect(await MediaFileModel.countDocuments()).toBe(2);
  });

  it('opens an import with IMPORTED, a backfill with BACKFILLED, and keeps a backfilled date', async () => {
    const createdAt = new Date('2025-01-02T03:04:05Z');
    await writeUploadedFile(upload({ fileId: 'imp', meta: { source: 'MCP', imported: true, mimeType: 'video/mp4' } }));
    await writeUploadedFile(upload({ fileId: 'old', meta: { source: 'BACKFILL' }, createdAt }));
    const imported = await MediaFileModel.findOne({ file_id: 'imp' }).lean();
    const old = await MediaFileModel.findOne({ file_id: 'old' }).lean();
    expect(imported).toMatchObject({ source: 'MCP', kind: 'VIDEO', mime_type: 'video/mp4' });
    expect(old?.created_at.toISOString()).toBe(createdAt.toISOString());
    const actions = (await MediaFileEventModel.find().lean()).map((e) => e.action).sort();
    expect(actions).toEqual(['BACKFILLED', 'IMPORTED']);
  });

  it('records a file with no id as a fresh record every time, with no attribution given', async () => {
    await writeUploadedFile(upload({ fileId: '', meta: undefined, width: null, height: undefined, folder: undefined }));
    const doc = await MediaFileModel.findOne().lean();
    expect(doc).toMatchObject({ file_id: '', source: 'UPLOAD', surface: '', origin: '', uploaded_by_id: null, folder: '' });
    expect((await MediaFileEventModel.findOne().lean())?.action).toBe('UPLOADED');
  });

  it('never throws: a failed write is logged and answers false', async () => {
    const logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const create = jest.spyOn(MediaFileEventModel, 'create').mockRejectedValueOnce(new Error('db down'));
    try {
      await expect(writeUploadedFile(upload())).resolves.toBe(false);
      expect(logError).toHaveBeenCalledWith('uploadedFile', 'record', expect.objectContaining({ store: 'IMAGEKIT' }));
    } finally {
      create.mockRestore();
      logError.mockRestore();
    }
  });

  it('does nothing without a database connection', async () => {
    Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 0 });
    try {
      await expect(writeUploadedFile(upload())).resolves.toBe(false);
      await expect(writeDeletedFiles({ store: 'IMAGEKIT', fileIds: ['ik-1'] })).resolves.toBe(0);
    } finally {
      Reflect.deleteProperty(mongoose.connection, 'readyState');
    }
    expect(await MediaFileModel.countDocuments()).toBe(0);
  });

  it('records without holding the caller up', async () => {
    expect(recordUploadedFile(upload())).toBeUndefined();
    await settle(async () => (await MediaFileEventModel.countDocuments()) === 1);
  });
});

describe('deletions', () => {
  it('marks an active record DELETED once, with who, why and an event', async () => {
    await writeUploadedFile(upload());
    const who = { actorId: 'u2', origin: 'uploads.duncit.com', surface: 'PORTALS', reason: `  ${'x'.repeat(600)}  ` };
    const doc = await markRecordDeleted({ store: 'IMAGEKIT', file_id: 'ik-1' }, who);
    expect(doc).toMatchObject({ status: 'DELETED', deleted_by_id: 'u2' });
    expect(doc?.delete_reason).toHaveLength(500);
    expect(doc?.deleted_at).toBeInstanceOf(Date);
    await expect(markRecordDeleted({ store: 'IMAGEKIT', file_id: 'ik-1' }, who)).resolves.toBeNull();
    const deleted = await MediaFileEventModel.find({ action: 'DELETED' }).lean();
    expect(deleted).toHaveLength(1);
    expect(deleted[0]).toMatchObject({ actor_id: 'u2', origin: 'uploads.duncit.com', surface: 'PORTALS' });
  });

  it('marks the records of files removed elsewhere, skipping unknown and repeated ids', async () => {
    await writeUploadedFile(upload());
    await writeUploadedFile(upload({ fileId: 'ik-2' }));
    await expect(writeDeletedFiles({ store: 'IMAGEKIT', fileIds: ['ik-1', 'ik-1', 'ik-2', 'nope', ''], actorId: 'u3' })).resolves.toBe(2);
    expect(await MediaFileModel.countDocuments({ status: 'DELETED', deleted_by_id: 'u3' })).toBe(2);
    await expect(writeDeletedFiles({ store: 'IMAGEKIT', fileIds: [] })).resolves.toBe(0);
  });

  it('logs a failed deletion record instead of throwing', async () => {
    await writeUploadedFile(upload());
    const logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const update = jest.spyOn(MediaFileModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('db down'));
    try {
      await expect(writeDeletedFiles({ store: 'IMAGEKIT', fileIds: ['ik-1'] })).resolves.toBe(0);
      expect(logError).toHaveBeenCalledWith('uploadedFile', 'recordDeleted', expect.objectContaining({ count: 1 }));
    } finally {
      update.mockRestore();
      logError.mockRestore();
    }
  });

  it('records deletions without holding the caller up', async () => {
    await writeUploadedFile(upload());
    expect(recordDeletedFiles({ store: 'IMAGEKIT', fileIds: ['ik-1'] })).toBeUndefined();
    await settle(async () => (await MediaFileModel.countDocuments({ status: 'DELETED' })) === 1);
  });
});

describe('appendFileEvent', () => {
  it('adds one event to a record’s history, trimmed to size', async () => {
    await writeUploadedFile(upload());
    const doc = await MediaFileModel.findOne().lean();
    await appendFileEvent({ fileId: String(doc?._id), action: 'RESCANNED', actorId: 'u4', surface: 'portals', note: 'n'.repeat(600) });
    await appendFileEvent({ fileId: String(doc?._id), action: 'RESCANNED' });
    const events = await MediaFileEventModel.find({ action: 'RESCANNED' }).sort({ _id: 1 }).lean();
    expect(events[0]).toMatchObject({ actor_id: 'u4', surface: 'PORTALS', origin: '' });
    expect(events[0].note).toHaveLength(500);
    expect(events[1]).toMatchObject({ actor_id: null, note: '', surface: '' });
  });
});
