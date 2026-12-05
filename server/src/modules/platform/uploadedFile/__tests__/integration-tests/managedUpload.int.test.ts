/**
 * Managed uploads end to end: the real upload route over HTTP, the real
 * resolvers, real files on a real directory and real records — only ImageKit's
 * own HTTP call and the AI scan are stood in for. Every file is made of real
 * JPEG / PNG / PDF / MP4 bytes, because the content is what is checked.
 */
jest.mock('@utils/outboundFetch', () => ({
  ...jest.requireActual('@utils/outboundFetch'),
  outboundFetch: jest.fn(),
}));
jest.mock('@modules/platform/upload/safeDownload', () => ({
  ...jest.requireActual('@modules/platform/upload/safeDownload'),
  downloadToFile: jest.fn(),
}));

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import sharp from 'sharp';
import request from 'supertest';
import { makeContext } from '@test/harness';
import type { GraphQLContext } from '@context';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { UploadSettingModel } from '@modules/platform/uploadSetting/uploadSetting.model';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { downloadToFile } from '@modules/platform/upload/safeDownload';
import { outboundFetch } from '@utils/outboundFetch';
import { jpegSourceUrl } from '@utils/url';
import { buildUploadRouter } from '../../../../../routes/upload.router';
import { uploadedFileResolvers } from '../../uploadedFile.resolver';
import { MediaFileEventModel, MediaFileModel } from '../../uploadedFile.model';
import * as recorder from '../../uploadedFile.recorder';
import { UploadSessionModel } from '../../uploadSession.model';
import { MAX_OPEN_SESSIONS, sweepUploadSessions } from '../../uploadSession.service';

jest.setTimeout(60_000);

const { Query, Mutation } = uploadedFileResolvers;
const imagekit = outboundFetch as jest.Mock;
const download = downloadToFile as jest.Mock;
const app = express().use('/upload', buildUploadRouter());

const publicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'managed-public-'));
const privateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'managed-private-'));
const before = { media: process.env.VPS_MEDIA_DIR, secret: process.env.VPS_PRIVATE_DIR };
const GB = 1024 ** 3;
const diskWith = (freeGb: number) =>
  jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: (freeGb * GB) / 4096, blocks: (200 * GB) / 4096 } as fs.StatsFs);

const operator = (id = 'op-1'): GraphQLContext => makeContext({ id, roles: ['UPLOADS_MANAGER'] });
const viaMcp = (ctx: GraphQLContext): GraphQLContext => ({ ...ctx, client: { surface: 'API', app: 'mcp-tools' } });
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
/** An ISO base-media header (ftyp isom) followed by an empty mdat — what an MP4 starts with. */
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom'),
  Buffer.from([0, 0, 2, 0]),
  Buffer.from('isomiso2'),
  Buffer.from([0, 0, 0, 8]),
  Buffer.from('mdat'),
]);
let JPEG: Buffer;
let PNG: Buffer;

/** A name that differs per call, so no test finds another's file. */
let n = 0;
const distinct = (bytes: Buffer): Buffer => Buffer.concat([bytes, Buffer.from(`\n%${(n += 1)}`)]);

const content = (bytes: Buffer, file_name: string, over: Record<string, unknown> = {}, ctx = operator()) =>
  Mutation.uploadFileContent({}, { file_base64: bytes.toString('base64'), file_name, storage: 'VPS', ...over }, ctx);

const onDisk = (fileId: string) => path.join(publicDir, fileId.replace(/^vps:/, ''));

beforeAll(async () => {
  process.env.VPS_MEDIA_DIR = publicDir;
  process.env.VPS_PRIVATE_DIR = privateDir;
  const picture = sharp({ create: { width: 48, height: 32, channels: 4, background: { r: 200, g: 30, b: 40, alpha: 0.5 } } });
  PNG = await picture.clone().png().toBuffer();
  JPEG = await picture.clone().flatten({ background: '#ffffff' }).jpeg().toBuffer();
});
beforeEach(() => {
  diskWith(150);
  jest.spyOn(mediaScanService, 'record').mockResolvedValue(undefined as never);
  imagekit.mockReset();
  download.mockReset();
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  if (before.media === undefined) delete process.env.VPS_MEDIA_DIR;
  else process.env.VPS_MEDIA_DIR = before.media;
  if (before.secret === undefined) delete process.env.VPS_PRIVATE_DIR;
  else process.env.VPS_PRIVATE_DIR = before.secret;
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.rmSync(privateDir, { recursive: true, force: true });
});

describe('content sent straight to the VPS', () => {
  it('keeps a JPEG under 1 MB on the VPS, never on ImageKit, and answers with its permanent link', async () => {
    const res = await content(JPEG, 'poster.jpg', { folder: 'marketing/posters', description: ' Launch poster ' }, viaMcp(operator('ai-1')));

    expect(res).toMatchObject({
      storage: 'VPS',
      visibility: 'PUBLIC',
      mime_type: 'image/jpeg',
      folder: expect.stringMatching(/\/marketing\/posters$/),
      description: 'Launch poster',
      checksum_sha256: sha(JPEG),
      duplicate: false,
      social_media_ready: true,
    });
    expect(res.file_id).toMatch(/^vps:[\da-f-]{36}-poster\.jpg$/);
    expect(res.public_url).toMatch(/^https?:\/\/[^/]+\/media\/[\da-f-]{36}-poster\.jpg$/);
    expect(res.public_url).not.toContain('ticket');
    expect(imagekit).not.toHaveBeenCalled();
    const kept = fs.readFileSync(onDisk(res.file_id));
    expect(kept).toHaveLength(res.size_bytes);
    expect((await sharp(kept).metadata()).format).toBe('jpeg');

    // It is in the Uploads console, with who sent it and from where.
    const { file, events } = await Query.uploadedFile({}, { id: res.id }, operator());
    expect(file).toMatchObject({ store: 'VPS', surface: 'MCP', origin: 'mcp', source: 'MCP', public_url: res.public_url, uploaded_by: { id: 'ai-1' } });
    expect(events.map((event) => event.action)).toEqual(['UPLOADED']);
  });

  it.each([
    ['PNG', 'logo.png', 'image/png', () => PNG],
    ['PDF', 'plan.pdf', 'application/pdf', () => distinct(PDF)],
    ['MP4', 'clip.mp4', 'video/mp4', () => distinct(MP4)],
  ])('keeps a %s on the VPS under its real type', async (_kind, name, mime, bytes) => {
    const body = bytes();
    const res = await content(body, name);
    expect(res).toMatchObject({ storage: 'VPS', mime_type: mime, checksum_sha256: sha(body) });
    expect(fs.existsSync(onDisk(res.file_id))).toBe(true);
    expect(imagekit).not.toHaveBeenCalled();
    const page = await Query.uploadedFilesTable({}, { query: { filters: [{ field: 'store', op: 'eq', value: 'VPS' }], page: 1, page_size: 50 } }, operator());
    expect(page.rows.map((row) => row.id)).toContain(res.id);
  });

  it('gives a nameless extension the one its content calls for', async () => {
    const res = await content(distinct(PDF), 'brochure');
    expect(res.file_name).toBe('brochure.pdf');
  });

  it('takes a data: URL and checks the type it names', async () => {
    const res = await Mutation.uploadFileContent(
      {},
      { file_base64: `data:image/png;base64,${PNG.toString('base64')}`, file_name: 'shot.png', storage: 'VPS', folder: 'shots' },
      operator()
    );
    expect(res.mime_type).toBe('image/png');
  });

  it.each([
    ['a program', Buffer.from('MZ\x90\x00 this is an exe'), 'setup.jpg', /not accepted/],
    ['a shell script', Buffer.from('#!/bin/sh\nrm -rf /\n'), 'notes.txt', /not accepted/],
    ['a web page', Buffer.from('<!doctype html><script>alert(1)</script>'), 'page.txt', /not accepted/],
    ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'), 'icon.png', /not accepted/],
    ['a PDF named as a picture', PDF, 'photo.jpg', /the name ends in \.jpg/],
    ['a blocked extension', PDF, 'report.php', /the name ends in \.php/],
  ])('refuses %s', async (_what, bytes, name, message) => {
    await expect(content(bytes, name)).rejects.toMatchObject({ message: expect.stringMatching(message), extensions: { code: 'BAD_USER_INPUT' } });
    expect(await MediaFileModel.countDocuments()).toBe(0);
  });

  it('refuses a declared type the content is not, base64 that is not base64, and a missing name', async () => {
    await expect(content(PDF, 'a.pdf', { mime_type: 'image/png' })).rejects.toThrow(/not image\/png/);
    await expect(Mutation.uploadFileContent({}, { file_base64: 'not*base64', file_name: 'a.png' }, operator())).rejects.toThrow('file_base64:');
    await expect(Mutation.uploadFileContent({}, { file_base64: 'data:image/png;base64,', file_name: 'a.png' }, operator())).rejects.toThrow('empty');
    await expect(content(PDF, '../..')).rejects.toThrow('file_name:');
  });

  it('never lets a name leave the store', async () => {
    const res = await content(distinct(PDF), '../../etc/cron.d/evil.pdf');
    expect(res.file_name).toBe('evil.pdf');
    expect(path.dirname(onDisk(res.file_id))).toBe(publicDir);
  });

  it('keeps the disk reserve: refuses before writing anything when the volume would be left short', async () => {
    diskWith(1);
    const listed = fs.readdirSync(publicDir).length;
    await expect(content(distinct(PDF), 'big.pdf')).rejects.toMatchObject({ extensions: { code: 'STORAGE_FULL' } });
    expect(fs.readdirSync(publicDir)).toHaveLength(listed);
    expect(await MediaFileModel.countDocuments()).toBe(0);
  });

  it('takes the stored copy back when it could not be recorded', async () => {
    jest.spyOn(recorder, 'writeUploadedFile').mockResolvedValue(false);
    const listed = fs.readdirSync(publicDir).length;
    await expect(content(distinct(PDF), 'lost.pdf')).rejects.toThrow('could not be recorded');
    expect(fs.readdirSync(publicDir)).toHaveLength(listed);
  });
});

describe('pictures keep their full quality, whatever the Upload Settings compress', () => {
  /** Production's PORTALS settings (5 Dec 2026), with the size cap at its lowest so any resize shows. */
  const squeezing = (allowed = ['jpg', 'jpeg', 'png', 'gif']) =>
    UploadSettingModel.findOneAndUpdate(
      { surface: 'PORTALS' },
      { $set: { image_compression_enabled: true, image_quality: 80, image_max_dimension: 320, allowed_image_formats: allowed } },
      { upsert: true }
    );
  const picture = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: { r: 30, g: 120, b: 200 } } });

  it('stores a picture over the size cap byte for byte, so its checksum is the stored file\'s, and answers with its size', async () => {
    await squeezing();
    const banner = await picture(800, 400).png().toBuffer();
    const res = await content(banner, 'banner.png', { folder: 'marketing/banners' }, viaMcp(operator('ai-1')));

    const kept = fs.readFileSync(onDisk(res.file_id));
    expect(kept.equals(banner)).toBe(true);
    expect(res).toMatchObject({ checksum_sha256: sha(banner), size_bytes: banner.length, width: 800, height: 400 });
    expect(sha(kept)).toBe(res.checksum_sha256);
    const { file } = await Query.uploadedFile({}, { id: res.id }, operator());
    expect(file).toMatchObject({ width: 800, height: 400 });
  });

  it('still turns a format the admin does not allow into JPEG, at full size', async () => {
    await squeezing(['jpg', 'jpeg', 'png']);
    const res = await content(await picture(800, 400).webp().toBuffer(), 'story.webp', { folder: 'marketing/stories' });

    expect(await sharp(fs.readFileSync(onDisk(res.file_id))).metadata()).toMatchObject({ format: 'jpeg', width: 800, height: 400 });
    expect(res).toMatchObject({ width: 800, height: 400 });
  });

  it('gives a file that is not a picture no size', async () => {
    await squeezing();
    const res = await content(distinct(PDF), 'brief.pdf');
    expect(res).toMatchObject({ mime_type: 'application/pdf', width: null, height: null });
  });
});

describe('duplicates', () => {
  it('returns the copy already kept, once, and notes it in the file’s history', async () => {
    const body = distinct(PDF);
    const first = await content(body, 'deck.pdf');
    const again = await content(body, 'deck-copy.pdf', {}, operator('op-2'));
    expect(again).toMatchObject({ id: first.id, public_url: first.public_url, duplicate: true });
    expect(await MediaFileModel.countDocuments()).toBe(1);
    const events = await MediaFileEventModel.find({ action: 'DUPLICATE' }).lean();
    expect(events).toEqual([expect.objectContaining({ actor_id: 'op-2', note: 'deck-copy.pdf' })]);
  });

  it('stores it again in another folder, when the first copy is gone from the disk, or when it was deleted', async () => {
    const body = distinct(PDF);
    const first = await content(body, 'deck.pdf', { folder: 'a' });
    expect((await content(body, 'deck.pdf', { folder: 'b' })).duplicate).toBe(false);
    fs.unlinkSync(onDisk(first.file_id));
    const second = await content(body, 'deck.pdf', { folder: 'a' });
    expect(second).toMatchObject({ duplicate: false });
    await MediaFileModel.updateMany({}, { $set: { status: 'DELETED' } });
    expect((await content(body, 'deck.pdf', { folder: 'a' })).duplicate).toBe(false);
  });

  it('never matches somebody else’s private file', async () => {
    const body = distinct(PDF);
    await content(body, 'mine.pdf', { visibility: 'PRIVATE' }, operator('op-1'));
    expect((await content(body, 'theirs.pdf', { visibility: 'PRIVATE' }, operator('op-2'))).duplicate).toBe(false);
    expect((await content(body, 'mine.pdf', { visibility: 'PRIVATE' }, operator('op-1'))).duplicate).toBe(true);
  });
});

describe('private files', () => {
  const privateFile = () => content(distinct(PDF), 'salary.pdf', { visibility: 'PRIVATE' });

  it('are kept out of the served directory, have no public link and are never scanned', async () => {
    const scan = jest.spyOn(mediaScanService, 'record');
    const res = await content(PNG, 'id-card.png', { visibility: 'PRIVATE' });
    expect(res).toMatchObject({ storage: 'VPS', visibility: 'PRIVATE', public_url: null, social_media_ready: false });
    expect(res.file_id).toMatch(/^vps-private:/);
    const name = res.file_id.replace('vps-private:', '');
    expect(fs.existsSync(path.join(privateDir, name))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, name))).toBe(false);
    expect(scan).not.toHaveBeenCalled();
    await expect(Mutation.rescanUploadedFile({}, { id: res.id }, operator())).rejects.toThrow('Private files are never sent');
  });

  it('cannot be opened without a signed link, with a forged one, with another file’s, or after it expires', async () => {
    const mine = await privateFile();
    const other = await privateFile();
    const name = mine.file_id.replace('vps-private:', '');
    const otherLink = new URL((await Query.uploadedFileAccessLink({}, { id: other.id }, operator())).url);
    const link = new URL((await Query.uploadedFileAccessLink({}, { id: mine.id }, operator())).url);

    for (const query of ['', '?token=forged.token', `?token=${otherLink.searchParams.get('token')}`, '?token=a&token=b']) {
      const res = await request(app).get(`/upload/private/${name}${query}`);
      expect({ query, status: res.status }).toEqual({ query, status: 404 });
      expect(res.headers['cache-control']).toContain('no-store');
    }
    const opened = await request(app).get(`${link.pathname}${link.search}`);
    expect(opened.status).toBe(200);
    expect(opened.headers['content-type']).toContain('application/pdf');
    expect(opened.headers['x-content-type-options']).toBe('nosniff');
    expect(opened.headers['content-disposition']).toBeUndefined();
    const saved = await request(app).get(`${link.pathname}${link.search}&download=1`);
    // content-disposition 2 (express 5.3) leaves a plain filename unquoted; 1.x quoted it. Both are RFC 6266.
    expect(saved.headers['content-disposition']).toMatch(/^attachment; filename="?salary\.pdf"?$/);

    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000);
    expect((await request(app).get(`${link.pathname}${link.search}`)).status).toBe(404);
  });

  it('answer 404 when the file itself is gone', async () => {
    const res = await privateFile();
    const link = new URL((await Query.uploadedFileAccessLink({}, { id: res.id }, operator())).url);
    fs.unlinkSync(path.join(privateDir, res.file_id.replace('vps-private:', '')));
    expect((await request(app).get(`${link.pathname}${link.search}`)).status).toBe(404);
  });

  it('hand links to the console’s readers only, never for a deleted file or somebody’s payment evidence', async () => {
    const res = await privateFile();
    expect(() => Query.uploadedFileAccessLink({}, { id: res.id }, makeContext({ id: 'm1', roles: ['USER'] }))).toThrow();
    const evidence = await content(distinct(PDF), 'proof.pdf', { folder: '/payment-evidence' });
    expect(evidence).toMatchObject({ visibility: 'PRIVATE', public_url: null });
    await expect(Query.uploadedFileAccessLink({}, { id: evidence.id }, operator())).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await Mutation.deleteUploadedFile({}, { id: res.id, reason: 'Sent by mistake' }, operator());
    expect(fs.existsSync(path.join(privateDir, res.file_id.replace('vps-private:', '')))).toBe(false);
    await expect(Query.uploadedFileAccessLink({}, { id: res.id }, operator())).rejects.toThrow('deleted');
  });

  it('gives a public file its permanent link', async () => {
    const res = await content(distinct(PDF), 'open.pdf');
    await expect(Query.uploadedFileAccessLink({}, { id: res.id }, operator())).resolves.toEqual({ url: res.public_url, expires_at: null });
  });
});

describe('ImageKit stays as it was', () => {
  const connect = () =>
    EnvEntryModel.create({
      category: 'IMAGEKIT',
      name: 'ImageKit',
      is_active: true,
      is_default: true,
      config: { private_key: 'pk', url_endpoint: 'https://ik.imagekit.io/acme' },
    });
  const answers = () =>
    imagekit.mockResolvedValue({ ok: true, json: async () => ({ url: 'https://ik.imagekit.io/acme/a.jpg', fileId: 'ik-1', name: 'a.jpg', thumbnailUrl: 'https://t' }) });
  const sentForm = (): FormData => imagekit.mock.calls[0][2].body as FormData;

  it('AUTO keeps a small file on ImageKit', async () => {
    await connect();
    answers();
    const res = await content(JPEG, 'a.jpg', { storage: 'AUTO' });
    expect(res).toMatchObject({ storage: 'IMAGEKIT', file_id: 'ik-1', public_url: 'https://ik.imagekit.io/acme/a.jpg', thumbnailUrl: 'https://t' });
    expect(sentForm().get('isPrivateFile')).toBeNull();
    expect(fs.readdirSync(publicDir).filter((name) => name.endsWith('-a.jpg'))).toEqual([]);
  });

  it('uploads a private one as an ImageKit private file', async () => {
    await connect();
    answers();
    const res = await content(JPEG, 'b.jpg', { storage: 'IMAGEKIT', visibility: 'PRIVATE' });
    expect(res).toMatchObject({ storage: 'IMAGEKIT', public_url: null });
    expect(sentForm().get('isPrivateFile')).toBe('true');
    const link = await Query.uploadedFileAccessLink({}, { id: res.id }, operator());
    expect(link.url).toMatch(/ik-t=\d+&ik-s=[\da-f]+$/);
  });
});

describe('imports', () => {
  const serves = (bytes: Buffer, contentType: string) =>
    download.mockImplementation(async (url: URL, opts: { destPath: string; capFor: (type: string) => Promise<number> }) => {
      await opts.capFor(contentType);
      fs.writeFileSync(opts.destPath, bytes);
      return { bytes: bytes.length, contentType, finalUrl: url };
    });

  it('imports an https file straight to the VPS', async () => {
    serves(JPEG, 'image/jpeg');
    const res = await Mutation.importUploadFromUrl(
      {},
      { url: 'https://files.example.com/generated/abc', file_name: 'art.jpg', storage: 'VPS', folder: 'ai' },
      viaMcp(operator())
    );
    expect(res).toMatchObject({ storage: 'VPS', mime_type: 'image/jpeg', url: res.public_url, fileId: res.file_id });
    expect(imagekit).not.toHaveBeenCalled();
    const { events } = await Query.uploadedFile({}, { id: res.id }, operator());
    expect(events[0].action).toBe('IMPORTED');
  });

  it('refuses a link whose content is not what it says', async () => {
    serves(Buffer.from('<html><body>Sign in</body></html>'), 'image/png');
    await expect(Mutation.importUploadFromUrl({}, { url: 'https://example.com/a.png', storage: 'VPS' }, operator())).rejects.toThrow('not accepted');
  });
});

describe('one-time upload links', () => {
  const linkFor = (args: Record<string, unknown>, ctx = operator()) => Mutation.createUploadLink({}, { storage: 'VPS', ...args }, ctx);
  const target = (link: { upload_url: string }) => {
    const url = new URL(link.upload_url);
    return `${url.pathname}${url.search}`;
  };

  it('take one multipart file and answer with the stored file, not the link', async () => {
    const body = distinct(PDF);
    const link = await linkFor({ file_name: 'flyer.pdf', folder: 'flyers', description: 'For print' });
    const res = await request(app).post(target(link)).attach('file', body, { filename: 'whatever.pdf' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ storage: 'VPS', file_name: 'flyer.pdf', description: 'For print', url: res.body.public_url });
    expect(res.body.public_url).toContain('/media/');
    expect(res.body.public_url).not.toContain('ticket');

    // The client that never saw the reply can still ask what became of it.
    const status = await Query.uploadSession({}, { upload_id: link.upload_id }, operator());
    expect(status).toMatchObject({ status: 'COMPLETED', error: null, file: { id: res.body.id, public_url: res.body.public_url } });
    await expect(Query.uploadSession({}, { upload_id: link.upload_id }, operator('somebody-else'))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('work once, and not after ten minutes', async () => {
    const used = await linkFor({});
    await request(app).post(target(used)).attach('file', distinct(PDF), 'a.pdf');
    expect((await request(app).post(target(used)).attach('file', distinct(PDF), 'a.pdf')).status).toBe(401);
    const late = await linkFor({});
    await UploadSessionModel.updateOne({ _id: late.upload_id }, { $set: { expires_at: new Date(Date.now() - 1000) } });
    expect((await request(app).post(target(late)).attach('file', distinct(PDF), 'a.pdf')).status).toBe(401);
    expect((await request(app).post('/upload?ticket=nope').attach('file', PDF, 'a.pdf')).status).toBe(401);
    expect((await request(app).post('/upload').attach('file', PDF, 'a.pdf')).status).toBe(401);
  });

  it('keep only a hash of the token', async () => {
    const link = await linkFor({});
    const token = new URL(link.upload_url).searchParams.get('ticket') ?? '';
    const stored = await UploadSessionModel.findById(link.upload_id).lean();
    expect(stored?.token_hash).toHaveLength(64);
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it('say why a file was refused, and remember it', async () => {
    const link = await linkFor({ file_name: 'a.jpg' });
    const res = await request(app).post(target(link)).attach('file', PDF, 'a.jpg');
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('the name ends in .jpg');
    await expect(Query.uploadSession({}, { upload_id: link.upload_id }, operator())).resolves.toMatchObject({ status: 'FAILED', error: res.body.message, file: null });
    const empty = await linkFor({});
    expect((await request(app).post(target(empty)).field('note', 'no file')).status).toBe(400);
    const broken = await linkFor({});
    expect((await request(app).post(target(broken)).set('Content-Type', 'application/json').send('{}')).status).toBe(400);
    diskWith(1);
    const full = await linkFor({});
    expect((await request(app).post(target(full)).attach('file', distinct(PDF), 'a.pdf')).status).toBe(507);
  });

  it('let anyone signed in have a plain one, and only operators pick the store or a private file', async () => {
    const member = makeContext({ id: 'm1', roles: ['USER'] });
    await expect(Mutation.createUploadLink({}, { folder: '/posts' }, member)).resolves.toMatchObject({ storage: 'AUTO', visibility: 'PUBLIC' });
    expect(() => Mutation.createUploadLink({}, { storage: 'VPS' }, member)).toThrow();
    expect(() => Mutation.createUploadLink({}, { visibility: 'PRIVATE' }, member)).toThrow();
  });

  it('stop at a number waiting per person', async () => {
    const expires_at = new Date(Date.now() + 60_000);
    await UploadSessionModel.insertMany(
      Array.from({ length: MAX_OPEN_SESSIONS }, () => ({ kind: 'LINK', user_id: 'op-1', folder: '/x', expires_at }))
    );
    await expect(linkFor({})).rejects.toMatchObject({ extensions: { code: 'RATE_LIMITED' } });
    await expect(linkFor({}, operator('op-2'))).resolves.toMatchObject({ storage: 'VPS' });
  });
});

describe('chunked uploads', () => {
  const start = (total_chunks: number, over: Record<string, unknown> = {}) =>
    Mutation.startChunkedUpload({}, { file_name: 'big.pdf', total_chunks, storage: 'VPS', ...over }, operator());
  const send = (upload_id: string, chunk_index: number, bytes: Buffer, ctx = operator()) =>
    Mutation.uploadFileChunk({}, { upload_id, chunk_index, chunk_base64: bytes.toString('base64') }, ctx);
  const partsOf = (id: string) => path.join(privateDir, '.parts', id);
  const split = (bytes: Buffer, size: number) => {
    const parts: Buffer[] = [];
    for (let at = 0; at < bytes.length; at += size) parts.push(bytes.subarray(at, at + size));
    return parts;
  };

  it('joins parts sent in any order, checks the checksum, and cleans up', async () => {
    const body = distinct(PDF);
    const parts = split(body, 20);
    const session = await start(parts.length, { checksum_sha256: sha(body) });
    const order = parts.map((_part, index) => index).reverse();
    for (const index of order) await send(session.upload_id, index, parts[index]);
    // A part sent twice replaces itself.
    const state = await send(session.upload_id, 0, parts[0]);
    expect(state).toMatchObject({ received_chunks: parts.length, missing_chunks: [], received_bytes: body.length });

    const stored = await Mutation.completeChunkedUpload({}, { upload_id: session.upload_id }, operator());
    expect(stored).toMatchObject({ storage: 'VPS', file_name: 'big.pdf', checksum_sha256: sha(body) });
    expect(fs.readFileSync(onDisk(stored.file_id))).toEqual(body);
    expect(fs.existsSync(partsOf(session.upload_id))).toBe(false);
    // Completing again answers with the same file.
    await expect(Mutation.completeChunkedUpload({}, { upload_id: session.upload_id }, operator())).resolves.toMatchObject({ id: stored.id });
    await expect(send(session.upload_id, 0, parts[0])).rejects.toThrow('completed');
  });

  it('says which parts are missing and stays open for them', async () => {
    const session = await start(3);
    await send(session.upload_id, 1, Buffer.from('b'));
    await expect(Mutation.completeChunkedUpload({}, { upload_id: session.upload_id }, operator())).rejects.toThrow('Parts still missing: 0, 2');
    await expect(Query.uploadSession({}, { upload_id: session.upload_id }, operator())).resolves.toMatchObject({ status: 'OPEN', missing_chunks: [0, 2] });
  });

  it('refuses parts that do not join into the file they were meant to, and cleans up', async () => {
    const session = await start(1, { checksum_sha256: 'a'.repeat(64) });
    await send(session.upload_id, 0, PDF);
    await expect(Mutation.completeChunkedUpload({}, { upload_id: session.upload_id }, operator())).rejects.toThrow('do not match the checksum');
    expect(fs.existsSync(partsOf(session.upload_id))).toBe(false);
    await expect(Query.uploadSession({}, { upload_id: session.upload_id }, operator())).resolves.toMatchObject({ status: 'FAILED' });
  });

  it('checks every argument', async () => {
    await expect(start(0)).rejects.toThrow('total_chunks:');
    await expect(start(4001)).rejects.toThrow('total_chunks:');
    await expect(start(1, { file_name: '   ' })).rejects.toThrow('file_name:');
    await expect(start(1, { checksum_sha256: 'xyz' })).rejects.toThrow('checksum_sha256:');
    const session = await start(2);
    await expect(send(session.upload_id, 2, PDF)).rejects.toThrow('chunk_index:');
    await expect(send(session.upload_id, -1, PDF)).rejects.toThrow('chunk_index:');
    await expect(Mutation.uploadFileChunk({}, { upload_id: session.upload_id, chunk_index: 0, chunk_base64: '***' }, operator())).rejects.toThrow('chunk_base64:');
    await UploadSessionModel.updateOne({ _id: session.upload_id }, { $set: { received_bytes: 300 * 1024 * 1024 } });
    await expect(send(session.upload_id, 0, PDF)).rejects.toThrow('larger than 300 MB');
    diskWith(1);
    const short = await start(1);
    await expect(send(short.upload_id, 0, PDF)).rejects.toMatchObject({ extensions: { code: 'STORAGE_FULL' } });
  });

  it('belongs to whoever started it', async () => {
    const session = await start(1);
    for (const attempt of [
      () => send(session.upload_id, 0, PDF, operator('intruder')),
      () => Mutation.completeChunkedUpload({}, { upload_id: session.upload_id }, operator('intruder')),
      () => Mutation.cancelChunkedUpload({}, { upload_id: session.upload_id }, operator('intruder')),
      () => Query.uploadSession({}, { upload_id: 'not-an-id' }, operator()),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
    const member = makeContext({ id: 'm1', roles: ['USER'] });
    expect(() => send(session.upload_id, 0, PDF, member)).toThrow();
    const link = await Mutation.createUploadLink({}, {}, operator());
    await expect(send(link.upload_id, 0, PDF)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('can be cancelled, which removes its parts', async () => {
    const session = await start(2);
    await send(session.upload_id, 0, PDF);
    expect(fs.existsSync(partsOf(session.upload_id))).toBe(true);
    await expect(Mutation.cancelChunkedUpload({}, { upload_id: session.upload_id }, operator())).resolves.toMatchObject({ status: 'CANCELLED' });
    expect(fs.existsSync(partsOf(session.upload_id))).toBe(false);
  });

  it('is swept with its parts once it expires, as are parts no session owns', async () => {
    const session = await start(2);
    await send(session.upload_id, 0, PDF);
    await UploadSessionModel.updateOne({ _id: session.upload_id }, { $set: { expires_at: new Date(Date.now() - 1000) } });
    await expect(send(session.upload_id, 1, PDF)).rejects.toThrow('expired');
    const orphan = partsOf('0123456789abcdef01234567');
    fs.mkdirSync(orphan, { recursive: true });
    const old = new Date(Date.now() - 6 * 60 * 60_000);
    fs.utimesSync(orphan, old, old);
    const fresh = partsOf('fedcba9876543210fedcba98');
    fs.mkdirSync(fresh, { recursive: true });

    expect(await sweepUploadSessions()).toBe(2);
    expect(fs.existsSync(partsOf(session.upload_id))).toBe(false);
    expect(fs.existsSync(orphan)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
    await expect(Query.uploadSession({}, { upload_id: session.upload_id }, operator())).resolves.toMatchObject({ status: 'FAILED' });
  });
});

describe('a VPS picture for Instagram', () => {
  it('is served as a JPEG at the address the publisher is given', async () => {
    const res = await content(PNG, 'post.png', { folder: 'social' });
    const url = new URL(jpegSourceUrl(res.public_url ?? ''));
    expect(url.pathname).toMatch(/^\/upload\/jpeg\/.+-post\.png$/);
    const jpeg = await request(app).get(url.pathname);
    expect(jpeg.status).toBe(200);
    expect(jpeg.headers['content-type']).toBe('image/jpeg');
    expect(await sharp(jpeg.body as Buffer).metadata()).toMatchObject({ format: 'jpeg', width: 48, height: 32 });
  });

  it('leaves a JPEG and a video where they are', async () => {
    const jpg = await content(JPEG, 'ready.jpg', { folder: 'social' });
    expect(jpegSourceUrl(jpg.public_url ?? '')).toBe(jpg.public_url);
    const mp4 = await content(distinct(MP4), 'reel.mp4', { folder: 'social' });
    expect(jpegSourceUrl(mp4.public_url ?? '')).toBe(mp4.public_url);
  });

  it('answers 404 for what is not a picture here, and for a broken one', async () => {
    fs.writeFileSync(path.join(publicDir, 'broken.png'), 'not a picture');
    for (const name of ['missing.png', 'clip.mp4', '..%2Fsecret.png', '.parts', 'broken.png']) {
      expect({ name, status: (await request(app).get(`/upload/jpeg/${name}`)).status }).toEqual({ name, status: 404 });
    }
  });
});

describe('a program sent through the browser’s own pass', () => {
  it('is refused', async () => {
    const { issueUploadTicket } = await import('@modules/platform/upload/uploadTicket');
    const ticket = issueUploadTicket('u1', '/production/uploads');
    const res = await request(app).post(`/upload?ticket=${ticket}&fileName=holiday.jpg`).attach('file', Buffer.from('\x7fELF....'), 'holiday.jpg');
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Programs and scripts cannot be uploaded.');
    expect(imagekit).not.toHaveBeenCalled();
  });
});
