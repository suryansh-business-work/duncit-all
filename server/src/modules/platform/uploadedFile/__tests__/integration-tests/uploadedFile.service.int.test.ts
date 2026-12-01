jest.mock('../../uploadedFile.import', () => ({ importUploadFromUrl: jest.fn() }));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { MediaScanLogModel, type IMediaScanLog } from '@modules/ai/aiMonitoring/aiMonitoring.model';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { mediaLibraryService } from '@modules/platform/upload/mediaLibrary.service';
import { uploadSessionService } from '../../uploadSession.service';
import { privateEvidenceFolder } from '@modules/platform/upload/uploadFolder';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { importUploadFromUrl } from '../../uploadedFile.import';
import { uploadedFileResolvers } from '../../uploadedFile.resolver';
import { MediaFileEventModel, MediaFileModel } from '../../uploadedFile.model';
import * as recorder from '../../uploadedFile.recorder';

const Query = uploadedFileResolvers.Query;
const Mutation = uploadedFileResolvers.Mutation;
const ctxFor = (roles: string[], id = new Types.ObjectId().toString()) => makeContext({ id, roles });
const viaMcp = (ctx: GraphQLContext): GraphQLContext => ({ ...ctx, client: { surface: 'API', app: 'mcp-tools' } });
const withHeaders = (ctx: GraphQLContext, headers: Record<string, string>): GraphQLContext =>
  ({ ...ctx, req: { headers } }) as unknown as GraphQLContext;

const vpsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uploads-svc-'));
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

const seed = async (over: Partial<recorder.RecordUploadInput> = {}) => {
  const input: recorder.RecordUploadInput = {
    store: 'IMAGEKIT',
    url: `https://ik.imagekit.io/acme/${new Types.ObjectId().toString()}.jpg`,
    fileId: new Types.ObjectId().toString(),
    fileName: 'a.jpg',
    folder: '/production/pods/p1/media',
    sizeBytes: 100,
    meta: { userId: 'u1', surface: 'PORTALS', origin: 'admin.duncit.com' },
    ...over,
  };
  await recorder.writeUploadedFile(input);
  const doc = await MediaFileModel.findOne({ url: input.url }).lean();
  return String(doc?._id);
};

describe('role gates', () => {
  it('lets the Uploads seat, Tech and Super Admin read; refuses everyone else', async () => {
    for (const role of ['UPLOADS_MANAGER', 'TECH_MANAGER', 'SUPER_ADMIN']) {
      await expect(Query.uploadedFilesTable({}, {}, ctxFor([role]))).resolves.toMatchObject({ total: 0 });
    }
    expect(() => Query.uploadedFilesTable({}, {}, ctxFor(['USER']))).toThrow(expect.objectContaining({ extensions: { code: 'FORBIDDEN' } }));
    expect(() => Query.uploadedFile({}, { id: 'x' }, ctxFor(['CRM_MANAGER']))).toThrow('Access Denied');
    expect(() => Query.uploadsDashboard({}, {}, ctxFor(['USER']))).toThrow('Access Denied');
    expect(() => Query.uploadsBrowse({}, {}, makeContext(null))).toThrow('Not authenticated');
  });

  it('keeps every write to the Uploads seat and Super Admin — Tech reads only', () => {
    const tech = ctxFor(['TECH_MANAGER']);
    expect(() => Mutation.deleteUploadedFile({}, { id: 'x', reason: 'r' }, tech)).toThrow('Access Denied');
    expect(() => Mutation.rescanUploadedFile({}, { id: 'x' }, tech)).toThrow('Access Denied');
    expect(() => Mutation.backfillUploadedFiles({}, {}, tech)).toThrow('Access Denied');
    expect(() => Mutation.importUploadFromUrl({}, { url: 'https://x.test/a.png' }, tech)).toThrow('Access Denied');
  });

  it('hands an upload link to anyone signed in, and to nobody else', async () => {
    expect(() => Mutation.createUploadLink({}, {}, makeContext(null))).toThrow('Not authenticated');
    await expect(Mutation.createUploadLink({}, {}, ctxFor(['USER']))).resolves.toMatchObject({ max_bytes: UPLOAD_MAX_BYTES });
  });
});

describe('uploadedFilesTable and uploadedFile', () => {
  it('pages the records with the uploader’s name and each image’s latest AI check', async () => {
    const user = await UserModel.create({
      auth: { email: `uploads-riya-${Date.now()}@duncit.com` },
      profile: { first_name: 'Riya', last_name: 'Sen' },
    });
    const url = 'https://ik.imagekit.io/acme/scan.jpg';
    await seed({ url, meta: { userId: String(user._id), surface: 'MOBILE' } });
    await seed({ fileName: 'doc.pdf', url: 'https://ik.imagekit.io/acme/doc.pdf', meta: { userId: 'not-an-id' } });
    // Raw, so each check keeps the time it is given.
    await MediaScanLogModel.collection.insertMany([
      { url, status: 'COMPLETED', risk: 'LOW', action: 'ALLOWED', summary: 'old', ai_model: '', duration_ms: 5, created_at: new Date('2024-01-01') },
      { url, status: 'COMPLETED', risk: 'HIGH', action: 'FLAGGED', summary: 'latest', ai_model: 'gpt-4o-mini', duration_ms: 812.6, checked_at: new Date(), created_at: new Date() },
    ]);

    const page = await Query.uploadedFilesTable({}, { query: { page: 1, page_size: 10, sort_by: 'file_name', sort_dir: 'asc' } }, ctxFor(['UPLOADS_MANAGER']));
    expect(page.total).toBe(2);
    const [image, pdf] = page.rows;
    expect(pdf).toMatchObject({ file_name: 'doc.pdf', kind: 'DOCUMENT', scan: null, uploaded_by: { id: 'not-an-id', name: 'not-an-id' } });
    expect(image).toMatchObject({
      kind: 'IMAGE',
      surface: 'MOBILE',
      uploaded_by: { id: String(user._id), name: 'Riya Sen' },
      deleted_by: null,
      delete_reason: null,
      scan: { status: 'COMPLETED', risk: 'HIGH', action: 'FLAGGED', summary: 'latest', model: 'gpt-4o-mini', duration_ms: 813 },
    });
    expect(image.scan?.checked_at).toEqual(expect.any(String));
  });

  it('filters by store and uploader', async () => {
    await seed({ meta: { userId: 'a' } });
    await seed({ store: 'VPS', meta: { userId: 'b' } });
    const filters = [
      { field: 'store', op: 'eq' as const, value: 'VPS' },
      { field: 'uploaded_by', op: 'eq' as const, value: 'b' },
    ];
    const page = await Query.uploadedFilesTable({}, { query: { filters } }, ctxFor(['SUPER_ADMIN']));
    expect(page.rows.map((r) => r.store)).toEqual(['VPS']);
  });

  it('shows one file with its history, oldest first', async () => {
    const id = await seed();
    await MediaFileEventModel.create({ file_id: id, action: 'RESCANNED', actor_id: 'u9', origin: 'uploads.duncit.com', surface: 'PORTALS' });
    const detail = await Query.uploadedFile({}, { id }, ctxFor(['TECH_MANAGER']));
    expect(detail.file.id).toBe(id);
    expect(detail.events.map((e) => e.action)).toEqual(['UPLOADED', 'RESCANNED']);
    expect(detail.events[1]).toMatchObject({ actor: { id: 'u9', name: 'u9' }, origin: 'uploads.duncit.com', note: '' });
    expect(detail.events[0].at).toEqual(expect.any(String));
  });

  it('answers NOT_FOUND for an unknown or malformed id', async () => {
    await expect(Query.uploadedFile({}, { id: new Types.ObjectId().toString() }, ctxFor(['SUPER_ADMIN']))).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });
    await expect(Query.uploadedFile({}, { id: 'nope' }, ctxFor(['SUPER_ADMIN']))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});

describe('deleteUploadedFile', () => {
  const admin = () => withHeaders(ctxFor(['UPLOADS_MANAGER'], 'u7'), { origin: 'https://uploads.duncit.com' });

  it('needs a reason, and one of a sane length', async () => {
    const id = await seed();
    await expect(Mutation.deleteUploadedFile({}, { id, reason: '   ' }, admin())).rejects.toThrow('reason: Say why the file is being deleted.');
    await expect(Mutation.deleteUploadedFile({}, { id, reason: 'x'.repeat(501) }, admin())).rejects.toThrow('reason: Keep the reason under 500 characters.');
  });

  it('deletes an ImageKit file there, then marks the record with who, why and from where', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    const id = await seed({ fileId: 'ik-del' });
    const file = await Mutation.deleteUploadedFile({}, { id, reason: ' duplicate ' }, admin());
    expect(removeOne).toHaveBeenCalledWith('ik-del');
    expect(file).toMatchObject({ status: 'DELETED', delete_reason: 'duplicate', deleted_by: { id: 'u7', name: 'u7' } });
    const event = await MediaFileEventModel.findOne({ action: 'DELETED' }).lean();
    expect(event).toMatchObject({ actor_id: 'u7', origin: 'uploads.duncit.com', note: 'duplicate' });
  });

  it('answers an already deleted file as it stands, touching no store', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('MISSING');
    const id = await seed();
    await Mutation.deleteUploadedFile({}, { id, reason: 'first' }, admin());
    const again = await Mutation.deleteUploadedFile({}, { id, reason: 'second' }, admin());
    expect(again.delete_reason).toBe('first');
    expect(removeOne).toHaveBeenCalledTimes(1);
  });

  it('answers the record as the winner left it when a second delete lands first', async () => {
    jest.spyOn(mediaLibraryService, 'removeOne').mockResolvedValue('DELETED');
    const id = await seed();
    const racing = jest.spyOn(recorder, 'markRecordDeleted').mockImplementationOnce(async (filter, who) => {
      await recorder.markRecordDeleted(filter, { ...who, actorId: 'winner', reason: 'won the race' });
      return null;
    });
    const file = await Mutation.deleteUploadedFile({}, { id, reason: 'lost' }, admin());
    expect(racing).toHaveBeenCalled();
    expect(file).toMatchObject({ status: 'DELETED', delete_reason: 'won the race', deleted_by: { id: 'winner' } });
  });

  it('skips the ImageKit call for a record without a file id', async () => {
    const removeOne = jest.spyOn(mediaLibraryService, 'removeOne');
    const id = await seed({ fileId: '' });
    await expect(Mutation.deleteUploadedFile({}, { id, reason: 'r' }, admin())).resolves.toMatchObject({ status: 'DELETED' });
    expect(removeOne).not.toHaveBeenCalled();
  });

  it('removes a VPS file from disk', async () => {
    fs.writeFileSync(path.join(vpsDir, 'big.mp4'), 'x');
    const id = await seed({ store: 'VPS', fileId: 'vps:big.mp4', url: 'https://server.duncit.com/media/big.mp4', fileName: 'big.mp4' });
    await expect(Mutation.deleteUploadedFile({}, { id, reason: 'r' }, admin())).resolves.toMatchObject({ status: 'DELETED' });
    expect(fs.existsSync(path.join(vpsDir, 'big.mp4'))).toBe(false);
  });

  it('refuses a VPS record with no stored copy it can name', async () => {
    const id = await seed({ store: 'VPS', fileId: 'vps:../escape' });
    await expect(Mutation.deleteUploadedFile({}, { id, reason: 'r' }, admin())).rejects.toThrow(
      'id: This file has no stored copy the Uploads portal can delete.'
    );
  });

  it('leaves reel exports and app builds to the feature that owns them', async () => {
    const reel = await seed({ store: 'VPS', fileId: 'reel-exports/r.mp4', meta: { source: 'REEL_EXPORT' } });
    const build = await seed({ store: 'VPS', fileId: 'app-builds/b.apk', meta: { source: 'APP_BUILD' } });
    await expect(Mutation.deleteUploadedFile({}, { id: reel, reason: 'r' }, admin())).rejects.toThrow('delete it from Reel Studio');
    await expect(Mutation.deleteUploadedFile({}, { id: build, reason: 'r' }, admin())).rejects.toThrow('delete it from Tech portal > App builds');
    expect(await MediaFileModel.countDocuments({ status: 'DELETED' })).toBe(0);
  });
});

describe('rescanUploadedFile', () => {
  it('runs the AI check again for an image and logs the rescan', async () => {
    const rescan = jest.spyOn(mediaScanService, 'rescan').mockResolvedValue({} as IMediaScanLog);
    const url = 'https://ik.imagekit.io/acme/again.jpg';
    const id = await seed({ url });
    const file = await Mutation.rescanUploadedFile({}, { id }, ctxFor(['SUPER_ADMIN'], 'u5'));
    expect(file.id).toBe(id);
    expect(rescan).toHaveBeenCalledWith({ url, fileName: 'a.jpg', folder: '/production/pods/p1/media', surface: 'PORTALS', userId: 'u5' });
    expect(await MediaFileEventModel.countDocuments({ action: 'RESCANNED', actor_id: 'u5' })).toBe(1);
  });

  it('refuses anything that is not a live, public image', async () => {
    const rescan = jest.spyOn(mediaScanService, 'rescan');
    const pdf = await seed({ fileName: 'a.pdf' });
    const secret = await seed({ folder: privateEvidenceFolder('u1') });
    const gone = await seed();
    await MediaFileModel.updateOne({ _id: gone }, { $set: { status: 'DELETED' } });
    const admin = ctxFor(['UPLOADS_MANAGER']);
    await expect(Mutation.rescanUploadedFile({}, { id: pdf }, admin)).rejects.toThrow('Only images are checked by AI Monitoring.');
    await expect(Mutation.rescanUploadedFile({}, { id: gone }, admin)).rejects.toThrow('This file was deleted.');
    await expect(Mutation.rescanUploadedFile({}, { id: secret }, admin)).rejects.toThrow('Private files are never sent to AI Monitoring.');
    expect(rescan).not.toHaveBeenCalled();
  });
});

describe('createUploadLink', () => {
  it('signs a one-time link into the caller’s folder, with a curl example and the route ceiling', async () => {
    const ctx = withHeaders(ctxFor(['USER'], 'u8'), { origin: 'https://mweb.duncit.com' });
    const link = await Mutation.createUploadLink({}, { folder: '/posts', file_name: ' my clip.mp4 ', surface: 'mweb' }, ctx);
    const url = new URL(link.upload_url);
    expect(url.pathname).toBe('/upload');
    expect(url.searchParams.get('fileName')).toBe('my clip.mp4');
    expect(link.curl_example).toBe(`curl -F "file=@<path>" "${link.upload_url}"`);
    expect(new Date(link.expires_at).getTime()).toBeGreaterThan(Date.now() + 9 * 60 * 1000);
    expect(await uploadSessionService.claimLink(url.searchParams.get('ticket') ?? '')).toMatchObject({
      user_id: 'u8',
      storage: 'AUTO',
      visibility: 'PUBLIC',
      folder: expect.stringMatching(/\/users\/u8\/posts$/),
      settings_surface: 'MWEB',
      origin: 'mweb.duncit.com',
      source: 'UPLOAD',
      surface: 'MWEB',
    });
  });

  it('files a link an AI client asked for under MCP, on the staff Upload Settings', async () => {
    const link = await Mutation.createUploadLink({}, { surface: 'MCP' }, viaMcp(ctxFor(['USER'], 'u6')));
    const session = await uploadSessionService.claimLink(new URL(link.upload_url).searchParams.get('ticket') ?? '');
    expect(new URL(link.upload_url).searchParams.has('fileName')).toBe(false);
    expect(session).toMatchObject({ settings_surface: 'PORTALS', origin: 'mcp', source: 'MCP', surface: 'MCP' });
  });
});

describe('importUploadFromUrl', () => {
  it('imports as the caller, attributed as an IMPORT from the console', async () => {
    (importUploadFromUrl as jest.Mock).mockResolvedValue({ url: 'https://ik.test/a.png', fileId: 'ik-a' });
    const ctx = withHeaders(ctxFor(['UPLOADS_MANAGER'], 'u4'), { origin: 'https://uploads.duncit.com' });
    await expect(Mutation.importUploadFromUrl({}, { url: 'https://cdn.test/a.png', folder: '/branding', file_name: 'logo' }, ctx)).resolves.toEqual({
      url: 'https://ik.test/a.png',
      fileId: 'ik-a',
    });
    expect(importUploadFromUrl).toHaveBeenCalledWith({
      url: 'https://cdn.test/a.png',
      folder: '/branding',
      fileName: 'logo',
      userId: 'u4',
      meta: { userId: 'u4', surface: 'PORTALS', origin: 'uploads.duncit.com', source: 'IMPORT' },
    });
  });
});
