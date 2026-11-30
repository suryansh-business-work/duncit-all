/**
 * The store router behind every server-side upload: up to ImageKit's 20 MiB
 * ceiling a file goes to ImageKit, past it to the VPS media store with the same
 * answer shape, a private file past it is refused, and a full disk refuses too.
 * Every upload that lands is recorded once, with the attribution it was given.
 */
jest.mock('@observability/log', () => ({
  SERVER_ENV: 'production',
  logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } },
}));
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test' }) }));
jest.mock('@modules/platform/envEntry/envEntry.model', () => ({
  ...jest.requireActual('@modules/platform/envEntry/envEntry.model'),
  EnvEntryModel: { find: jest.fn() },
}));
jest.mock('@modules/ai/aiMonitoring/aiMonitoring.service', () => ({ mediaScanService: { record: jest.fn() } }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.recorder', () => ({ recordUploadedFile: jest.fn() }));
jest.mock('../../mediaProcessing', () => ({
  ...jest.requireActual('../../mediaProcessing'),
  getUploadSettingsSafe: jest.fn(),
}));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { outboundFetch } from '@utils/outboundFetch';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { recordUploadedFile } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { getUploadSettingsSafe } from '../../mediaProcessing';
import {
  importRemoteMedia,
  uploadBase64Image,
  uploadCapBytes,
  uploadFileToImagekit,
  uploadSpooledFileToImagekit,
  uploadToImagekit,
} from '../../upload.service';
import { IMAGEKIT_MAX_BYTES, UPLOAD_MAX_BYTES } from '../../uploadLimits';

const fetchMock = outboundFetch as jest.Mock;
const record = recordUploadedFile as jest.Mock;
const settings = getUploadSettingsSafe as jest.Mock;
const MB = 1024 * 1024;
const GB = 1024 * MB;
const OVER = IMAGEKIT_MAX_BYTES + 1;
const PUBLIC = '/production/pods/p1/media';
const PRIVATE = '/production/payment_evidence/u1/evidence';

const vpsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vps-store-'));
const previousDir = process.env.VPS_MEDIA_DIR;
const statfs = (freeGb: number) =>
  jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: (freeGb * GB) / 4096, blocks: (200 * GB) / 4096 } as fs.StatsFs);
const imagekitAnswers = (body: Record<string, unknown>) => fetchMock.mockResolvedValue({ ok: true, json: async () => body });
const vpsFiles = () => fs.readdirSync(vpsDir);

beforeAll(() => {
  process.env.VPS_MEDIA_DIR = vpsDir;
});
beforeEach(() => {
  (EnvEntryModel.find as jest.Mock).mockReturnValue({
    lean: jest.fn().mockResolvedValue([{ name: 'ImageKit', config: { private_key: 'pk', url_endpoint: 'https://ik.test' } }]),
  });
  settings.mockResolvedValue(null);
  (mediaScanService.record as jest.Mock).mockResolvedValue(undefined);
  for (const name of vpsFiles()) fs.rmSync(path.join(vpsDir, name));
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  if (previousDir === undefined) delete process.env.VPS_MEDIA_DIR;
  else process.env.VPS_MEDIA_DIR = previousDir;
  fs.rmSync(vpsDir, { recursive: true, force: true });
});

describe('up to the ImageKit ceiling', () => {
  it('goes to ImageKit and is recorded with what ImageKit says about it', async () => {
    imagekitAnswers({ url: 'https://ik.test/a.jpg', fileId: 'ik-1', thumbnailUrl: 'https://ik.test/t.jpg', name: 'a_x1.jpg', width: 640, height: 480 });
    const res = await uploadToImagekit({ fileBytes: Buffer.alloc(IMAGEKIT_MAX_BYTES), fileName: 'a.jpg', folder: PUBLIC });

    expect(res).toEqual({ url: 'https://ik.test/a.jpg', fileId: 'ik-1', thumbnailUrl: 'https://ik.test/t.jpg' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vpsFiles()).toEqual([]);
    expect(record).toHaveBeenCalledWith({
      store: 'IMAGEKIT',
      url: 'https://ik.test/a.jpg',
      fileId: 'ik-1',
      fileName: 'a_x1.jpg',
      folder: PUBLIC,
      sizeBytes: IMAGEKIT_MAX_BYTES,
      width: 640,
      height: 480,
      // Nobody's request: the server's own upload.
      meta: { surface: 'SYSTEM', source: 'UPLOAD' },
    });
  });

  it('records the name it was sent when ImageKit answers without one', async () => {
    imagekitAnswers({ url: 'https://ik.test/b.png', fileId: 'ik-2' });
    await uploadToImagekit({ fileBytes: Buffer.from('png'), fileName: 'b.png', folder: PUBLIC, meta: { userId: 'u1', surface: 'MOBILE' } });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'b.png', meta: { userId: 'u1', surface: 'MOBILE' } }));
  });

  it('does not record the Tech portal’s credential test, which names its own key', async () => {
    imagekitAnswers({ url: 'https://ik.test/t.jpg', fileId: 'ik-t' });
    await uploadToImagekit({ fileBytes: Buffer.alloc(OVER), fileName: 't.jpg', privateKey: 'explicit' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(record).not.toHaveBeenCalled();
  });
});

describe('past the ImageKit ceiling', () => {
  it('keeps a buffer on the VPS store, with the ImageKit answer shape and no ImageKit call', async () => {
    statfs(100);
    const res = await uploadToImagekit({ fileBytes: Buffer.alloc(OVER, 1), fileName: 'clip.mp4', folder: PUBLIC });

    expect(res.fileId).toMatch(/^vps:[\da-f-]{36}-clip\.mp4$/);
    expect(res.url).toBe(`https://api.test/media/${res.fileId.slice(4)}`);
    expect(res.thumbnailUrl).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fs.statSync(path.join(vpsDir, res.fileId.slice(4))).size).toBe(OVER);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ store: 'VPS', fileId: res.fileId, sizeBytes: OVER, folder: PUBLIC }));
  });

  it('copies a file on disk to the VPS store, leaving the spool where it was', async () => {
    statfs(100);
    const spool = path.join(os.tmpdir(), `duncit-store-test-${process.pid}.mp4`);
    fs.writeFileSync(spool, Buffer.alloc(OVER));
    try {
      const res = await uploadFileToImagekit({ filePath: spool, fileName: 'long.mp4', folder: PUBLIC, meta: { source: 'UPLOAD', surface: 'PORTALS' } });
      expect(res.fileId.startsWith('vps:')).toBe(true);
      expect(fs.existsSync(spool)).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(spool, { force: true });
    }
  });

  it('refuses a private file rather than make it a public link', async () => {
    await expect(uploadToImagekit({ fileBytes: Buffer.alloc(OVER), fileName: 'proof.jpg', folder: PRIVATE })).rejects.toMatchObject({
      message: 'File is too large for private storage (max 20 MB)',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vpsFiles()).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });

  it('refuses when the disk would be left short, before writing anything', async () => {
    statfs(5);
    await expect(uploadToImagekit({ fileBytes: Buffer.alloc(OVER), fileName: 'clip.mp4', folder: PUBLIC })).rejects.toMatchObject({
      extensions: { code: 'STORAGE_FULL' },
    });
    expect(vpsFiles()).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });
});

describe('attribution on the upload paths', () => {
  it('a base64 upload with no request behind it is the server’s, with the type it was sent as', async () => {
    imagekitAnswers({ url: 'https://ik.test/s.png', fileId: 'ik-s' });
    await uploadBase64Image({ fileBase64: Buffer.from('png').toString('base64'), fileName: 's.png', mimeType: 'image/png', userId: 'u9' });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { userId: 'u9', surface: 'SYSTEM', source: 'UPLOAD', mimeType: 'image/png' } })
    );
  });

  it('a base64 upload keeps the attribution its resolver gave it', async () => {
    imagekitAnswers({ url: 'https://ik.test/m.png', fileId: 'ik-m' });
    await uploadBase64Image({
      fileBase64: Buffer.from('png').toString('base64'),
      fileName: 'm.png',
      mimeType: 'image/png',
      surface: 'MOBILE',
      meta: { userId: 'u1', surface: 'MOBILE', origin: 'MOBILE app', source: 'UPLOAD' },
    });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { userId: 'u1', surface: 'MOBILE', origin: 'MOBILE app', source: 'UPLOAD', mimeType: 'image/png' } })
    );
  });

  it('a spooled upload takes the ticket’s surface unless the attribution names its own', async () => {
    imagekitAnswers({ url: 'https://ik.test/d.pdf', fileId: 'ik-d' });
    const spool = path.join(os.tmpdir(), `duncit-store-spool-${process.pid}.pdf`);
    fs.writeFileSync(spool, 'pdf');
    try {
      await uploadSpooledFileToImagekit({ filePath: spool, fileName: 'd.pdf', bytes: 3, surface: 'MWEB', meta: { userId: 'u2', source: 'UPLOAD' } });
      expect(record).toHaveBeenLastCalledWith(expect.objectContaining({ meta: { userId: 'u2', source: 'UPLOAD', surface: 'MWEB' } }));
      await uploadSpooledFileToImagekit({ filePath: spool, fileName: 'd.pdf', bytes: 3, surface: 'PORTALS', meta: { surface: 'MCP', source: 'MCP' } });
      expect(record).toHaveBeenLastCalledWith(expect.objectContaining({ meta: { surface: 'MCP', source: 'MCP' } }));
    } finally {
      fs.rmSync(spool, { force: true });
    }
  });

  it('an import is IMPORT with an IMPORTED event, unless it came through MCP', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'audio/mpeg' }), arrayBuffer: async () => new ArrayBuffer(4) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ url: 'https://ik.test/song.mp3', fileId: 'ik-a' }) });
    await importRemoteMedia({ remoteUrl: 'https://prod-1.storage.jamendo.com/x', surface: 'PORTALS' });
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ meta: { source: 'IMPORT', surface: 'PORTALS', imported: true, mimeType: 'audio/mpeg' } })
    );

    fetchMock
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'audio/mpeg' }), arrayBuffer: async () => new ArrayBuffer(4) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ url: 'https://ik.test/song2.mp3', fileId: 'ik-b' }) });
    await importRemoteMedia({
      remoteUrl: 'https://prod-1.storage.jamendo.com/y',
      meta: { userId: 'u3', surface: 'MCP', origin: 'mcp', source: 'MCP' },
    });
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ meta: { source: 'MCP', surface: 'MCP', userId: 'u3', origin: 'mcp', imported: true, mimeType: 'audio/mpeg' } })
    );
  });
});

describe('uploadCapBytes', () => {
  it('is the Upload Settings cap for the file’s kind, never above the route ceiling', async () => {
    settings.mockResolvedValue({ max_image_mb: 15, max_video_mb: 500 });
    await expect(uploadCapBytes('a.jpg', 'PORTALS')).resolves.toBe(15 * MB);
    await expect(uploadCapBytes('a.mp4', 'PORTALS')).resolves.toBe(UPLOAD_MAX_BYTES);
    await expect(uploadCapBytes('a.pdf', 'PORTALS')).resolves.toBe(100 * MB);
    expect(settings).toHaveBeenCalledWith('PORTALS');
  });

  it('falls back to the fixed caps when the settings cannot be read', async () => {
    await expect(uploadCapBytes('a.png')).resolves.toBe(100 * MB);
    await expect(uploadCapBytes('a.mov')).resolves.toBe(50 * MB);
  });
});
