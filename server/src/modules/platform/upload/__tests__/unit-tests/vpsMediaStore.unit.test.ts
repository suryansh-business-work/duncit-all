jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test/' }) }));
jest.mock('@observability/log', () => ({
  SERVER_ENV: 'production',
  logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } },
}));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { forgetOwnMediaOrigins, isTrustedMediaUrl } from '@utils/url';
import {
  VPS_FILE_ID_PREFIX,
  deleteVpsFile,
  saveToVps,
  vpsDiskUsage,
  vpsFilePath,
  vpsMediaRoot,
  vpsMediaUrl,
  vpsNameFromFileId,
  vpsPathFromUrl,
} from '../../vpsMediaStore';
import { chooseMediaStore, effectiveVisibility, mediaStoreOf } from '../../mediaStore';
import { IMAGEKIT_MAX_BYTES } from '../../uploadLimits';

const GB = 1024 * 1024 * 1024;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vps-media-'));
const previousDir = process.env.VPS_MEDIA_DIR;
const roomy = () => jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: (100 * GB) / 4096, blocks: (200 * GB) / 4096 } as fs.StatsFs);
const full = () => jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: GB / 4096, blocks: (200 * GB) / 4096 } as fs.StatsFs);

beforeAll(() => {
  process.env.VPS_MEDIA_DIR = root;
});
afterEach(() => {
  jest.restoreAllMocks();
  forgetOwnMediaOrigins();
});
afterAll(() => {
  if (previousDir === undefined) delete process.env.VPS_MEDIA_DIR;
  else process.env.VPS_MEDIA_DIR = previousDir;
  fs.rmSync(root, { recursive: true, force: true });
});

describe('where the VPS store lives', () => {
  it('reads VPS_MEDIA_DIR on every call, defaulting to <cwd>/vps-media', () => {
    expect(vpsMediaRoot()).toBe(path.resolve(root));
    delete process.env.VPS_MEDIA_DIR;
    expect(vpsMediaRoot()).toBe(path.join(process.cwd(), 'vps-media'));
    process.env.VPS_MEDIA_DIR = root;
  });

  it('links a stored name under /media/ on the configured server, encoded', async () => {
    await expect(vpsMediaUrl('a b.mp4')).resolves.toBe('https://api.test/media/a%20b.mp4');
  });
});

describe('saveToVps', () => {
  it('writes the file under a fresh name and answers like an ImageKit upload', async () => {
    roomy();
    const saved = await saveToVps({ fileName: 'big clip.mp4', size: 3, write: (dest) => fs.promises.writeFile(dest, 'abc') });
    expect(saved.name).toMatch(/^[\da-f-]{36}-big_clip\.mp4$/);
    expect(saved.fileId).toBe(`${VPS_FILE_ID_PREFIX}${saved.name}`);
    expect(saved.url).toBe(`https://api.test/media/${saved.name}`);
    expect(fs.readFileSync(path.join(root, saved.name), 'utf8')).toBe('abc');
  });

  it('refuses with STORAGE_FULL before writing when the volume would be left short', async () => {
    full();
    const write = jest.fn();
    await expect(saveToVps({ fileName: 'x.mp4', size: 10, write })).rejects.toMatchObject({
      extensions: { code: 'STORAGE_FULL' },
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('removes a half-written file and passes the failure on', async () => {
    roomy();
    let target = '';
    const write = async (dest: string) => {
      target = dest;
      await fs.promises.writeFile(dest, 'partial');
      throw new Error('disk went away');
    };
    await expect(saveToVps({ fileName: 'x.mp4', size: 10, write })).rejects.toThrow('disk went away');
    expect(fs.existsSync(target)).toBe(false);
  });
});

describe('names, ids and links', () => {
  it('reads the stored name back out of a vps: file id, and nothing else', () => {
    expect(vpsNameFromFileId('vps:abc.mp4')).toBe('abc.mp4');
    expect(vpsNameFromFileId('vps:../escape')).toBeNull();
    expect(vpsNameFromFileId('vps:')).toBeNull();
    expect(vpsNameFromFileId('imagekit-file-id')).toBeNull();
    expect(vpsNameFromFileId(null)).toBeNull();
  });

  it('maps one of our own /media/ links to its file on disk, once the origin is known', async () => {
    expect(vpsPathFromUrl('https://api.test/media/a.mp4')).toBeNull();
    await vpsMediaUrl('a.mp4');
    expect(vpsPathFromUrl('https://api.test/media/a%20b.mp4')).toBe(vpsFilePath('a b.mp4'));
    expect(vpsPathFromUrl('https://api.test/graphql')).toBeNull();
    expect(vpsPathFromUrl('https://evil.test/media/a.mp4')).toBeNull();
    expect(vpsPathFromUrl('https://api.test/media/%E0%A4%A')).toBeNull();
    expect(vpsPathFromUrl('not a url')).toBeNull();
  });

  it('lets the media store’s own links through the trusted-media check', async () => {
    await vpsMediaUrl('a.mp4');
    expect(isTrustedMediaUrl('https://api.test/media/a.mp4')).toBe(true);
    expect(isTrustedMediaUrl('https://api.test/app-builds/a.apk')).toBe(false);
  });

  it('deletes a stored file by name; missing is fine', async () => {
    fs.writeFileSync(path.join(root, 'gone.mp4'), 'x');
    await deleteVpsFile('gone.mp4');
    expect(fs.existsSync(path.join(root, 'gone.mp4'))).toBe(false);
    await expect(deleteVpsFile('gone.mp4')).resolves.toBeUndefined();
  });

  it('measures the volume the store lives on', async () => {
    roomy();
    await expect(vpsDiskUsage()).resolves.toMatchObject({ total_bytes: 200 * GB, free_bytes: 100 * GB, reserve_bytes: 20 * GB });
  });
});

describe('chooseMediaStore', () => {
  const resolvedPublic = '/production/pods/p1/media';
  const resolvedPrivate = '/production/payment_evidence/u1/evidence';

  it('keeps everything up to ImageKit’s 20 MiB ceiling on ImageKit', () => {
    expect(chooseMediaStore(IMAGEKIT_MAX_BYTES, resolvedPublic)).toBe('IMAGEKIT');
    expect(chooseMediaStore(IMAGEKIT_MAX_BYTES, resolvedPrivate)).toBe('IMAGEKIT');
  });

  it('sends a larger public file to the VPS', () => {
    expect(chooseMediaStore(IMAGEKIT_MAX_BYTES + 1, resolvedPublic)).toBe('VPS');
    expect(chooseMediaStore(IMAGEKIT_MAX_BYTES + 1, undefined)).toBe('VPS');
  });

  it('refuses a larger private file rather than make it a public link', () => {
    expect(() => chooseMediaStore(IMAGEKIT_MAX_BYTES + 1, resolvedPrivate)).toThrow(
      expect.objectContaining({
        message: 'File is too large for private storage (max 20 MB)',
        extensions: { code: 'BAD_USER_INPUT' },
      })
    );
  });

  it('keeps an explicit choice: VPS at any size, ImageKit only up to its ceiling', () => {
    expect(chooseMediaStore(1, resolvedPublic, 'VPS')).toBe('VPS');
    expect(chooseMediaStore(IMAGEKIT_MAX_BYTES + 1, resolvedPrivate, 'VPS')).toBe('VPS');
    expect(chooseMediaStore(IMAGEKIT_MAX_BYTES, resolvedPublic, 'IMAGEKIT')).toBe('IMAGEKIT');
    expect(() => chooseMediaStore(IMAGEKIT_MAX_BYTES + 1, resolvedPublic, 'IMAGEKIT')).toThrow(
      expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT', field: 'storage' } })
    );
  });

  it('makes a private folder private whatever was asked for', () => {
    expect(effectiveVisibility(resolvedPrivate, 'PUBLIC')).toBe('PRIVATE');
    expect(effectiveVisibility(resolvedPublic, 'PRIVATE')).toBe('PRIVATE');
    expect(effectiveVisibility(resolvedPublic)).toBe('PUBLIC');
  });

  it('names the store a file id belongs to', () => {
    expect(mediaStoreOf('vps:abc.mp4')).toBe('VPS');
    expect(mediaStoreOf('vps-private:abc.pdf')).toBe('VPS');
    expect(mediaStoreOf('65aa0f')).toBe('IMAGEKIT');
    expect(mediaStoreOf(undefined)).toBe('IMAGEKIT');
  });
});
