/**
 * Every way a file reaches the Media Library, and where it is kept: a Drive
 * file link is downloaded and stored, an upload already in our store is read
 * where it is, a picture link keeps the original ImageKit path unless the VPS
 * was chosen, and a video or sound link goes through the managed import — with
 * the kind's family checked every time, and a wrong file never left behind.
 */
jest.mock('@modules/platform/upload/upload.service', () => ({ uploadCapBytes: jest.fn() }));
jest.mock('@modules/platform/upload/vpsMediaStore', () => ({ vpsPathFromUrl: jest.fn() }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.model', () => ({ MediaFileModel: { findOne: jest.fn() } }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.import', () => ({ importUploadFromUrl: jest.fn() }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.store', () => ({ storeManagedUpload: jest.fn() }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.service', () => ({ uploadedFileService: { remove: jest.fn() } }));
jest.mock('@modules/crm/marketing/podPromo/banner/banner.images', () => ({ fetchImage: jest.fn() }));
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.download', () => ({
  ...jest.requireActual('@modules/crm/marketing/mediaAsset/mediaAsset.download'),
  downloadPublicImage: jest.fn(),
}));
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.drive', () => ({
  ...jest.requireActual('@modules/crm/marketing/mediaAsset/mediaAsset.drive'),
  driveFileFor: jest.fn(),
  downloadDriveFile: jest.fn(),
}));
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.ingest', () => ({
  ...jest.requireActual('@modules/crm/marketing/mediaAsset/mediaAsset.ingest'),
  ingestImage: jest.fn(),
}));

import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { uploadCapBytes } from '@modules/platform/upload/upload.service';
import { vpsPathFromUrl } from '@modules/platform/upload/vpsMediaStore';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { importUploadFromUrl } from '@modules/platform/uploadedFile/uploadedFile.import';
import { storeManagedUpload, type StoredUpload } from '@modules/platform/uploadedFile/uploadedFile.store';
import { uploadedFileService } from '@modules/platform/uploadedFile/uploadedFile.service';
import { fetchImage } from '@modules/crm/marketing/podPromo/banner/banner.images';
import { downloadPublicImage } from '../../mediaAsset.download';
import { downloadDriveFile, driveFileFor } from '../../mediaAsset.drive';
import { ingestImage, libraryFolder } from '../../mediaAsset.ingest';
import { ingestMedia, storeOfUrl, type IngestRequest } from '../../mediaAsset.store';

const SERVER = 'https://server.media.test';
process.env.SERVER_URL = SERVER;
const DRIVE_ID = '1AbCdEfGhIjKlMnOp';

const cap = uploadCapBytes as jest.Mock;
const vpsPath = vpsPathFromUrl as jest.Mock;
const findOne = MediaFileModel.findOne as jest.Mock;
const importLink = importUploadFromUrl as jest.Mock;
const store = storeManagedUpload as jest.Mock;
const removeFile = uploadedFileService.remove as jest.Mock;
const cdnFetch = fetchImage as jest.Mock;
const download = downloadPublicImage as jest.Mock;
const driveFor = driveFileFor as jest.Mock;
const driveDownload = downloadDriveFile as jest.Mock;
const firstPath = ingestImage as jest.Mock;

const png = () => sharp({ create: { width: 40, height: 30, channels: 4, background: '#123456' } }).png().toBuffer();
const req = (kind: IngestRequest['kind'], storage: IngestRequest['storage'] = 'AUTO', meta: IngestRequest['meta'] = { source: 'IMPORT', surface: 'PORTALS', origin: 'marketing' }): IngestRequest => ({
  name: 'Diwali clip',
  kind,
  storage,
  userId: 'u1',
  meta,
});
const stored = (over: Partial<StoredUpload>): StoredUpload => ({
  id: 'rec1',
  file_id: 'vps:abc.mp4',
  public_url: `${SERVER}/media/abc.mp4`,
  storage: 'VPS',
  visibility: 'PUBLIC',
  file_name: 'abc.mp4',
  mime_type: 'video/mp4',
  size_bytes: 5000,
  folder: libraryFolder(),
  description: '',
  checksum_sha256: '',
  width: null,
  height: null,
  duplicate: false,
  social_media_ready: true,
  created_at: '2026-12-05T00:00:00.000Z',
  url: '',
  fileId: '',
  thumbnailUrl: null,
  ...over,
});
const record = (value: unknown) => findOne.mockReturnValueOnce({ lean: () => Promise.resolve(value) });

let dir: string;
beforeEach(async () => {
  for (const fn of [cap, vpsPath, findOne, importLink, store, removeFile, cdnFetch, download, driveFor, driveDownload, firstPath]) fn.mockReset();
  dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'media-store-'));
});
afterEach(async () => {
  await fsp.rm(dir, { recursive: true, force: true });
});

describe('storeOfUrl', () => {
  it('reads our own /media/ addresses as the VPS and anything else as ImageKit', () => {
    expect(storeOfUrl(`${SERVER}/media/a.mp4`)).toBe('VPS');
    expect(storeOfUrl('https://ik.imagekit.io/d/a.png')).toBe('IMAGEKIT');
  });
});

describe('a Google Drive file link', () => {
  const link = ` https://drive.google.com/file/d/${DRIVE_ID}/view `;

  it('downloads a clip with the Drive account and keeps it where the person chose, then removes the temp file', async () => {
    driveFor.mockResolvedValueOnce({ id: DRIVE_ID, name: 'clip.mp4', mime_type: 'video/mp4', kind: 'VIDEO', size_bytes: 9 });
    cap.mockResolvedValueOnce(300 * 1024 * 1024);
    let tmp = '';
    driveDownload.mockImplementationOnce(async (_entry: unknown, dest: string) => {
      tmp = dest;
      await fsp.writeFile(dest, 'clip');
    });
    store.mockResolvedValueOnce(stored({ width: 1080, height: 1920 }));
    const result = await ingestMedia(link, req('VIDEO', 'VPS'));
    expect(driveFor).toHaveBeenCalledWith(DRIVE_ID, 'VIDEO');
    expect(cap).toHaveBeenCalledWith('clip.mp4', 'PORTALS');
    expect(driveDownload).toHaveBeenCalledWith(expect.objectContaining({ id: DRIVE_ID }), tmp, 300 * 1024 * 1024);
    expect(store).toHaveBeenCalledWith({
      filePath: tmp,
      fileName: 'clip.mp4',
      mimeType: 'video/mp4',
      folder: libraryFolder(),
      storage: 'VPS',
      surface: 'PORTALS',
      userId: 'u1',
      meta: { source: 'IMPORT', surface: 'PORTALS', origin: 'marketing', imported: true },
    });
    expect(result).toEqual({
      url: `${SERVER}/media/abc.mp4`,
      thumbnail_url: '',
      file_id: 'vps:abc.mp4',
      mime: 'video/mp4',
      width: 1080,
      height: 1920,
      size_bytes: 5000,
      source: 'DRIVE',
      source_url: link.trim(),
      storage: 'VPS',
    });
    await expect(fsp.stat(tmp)).rejects.toThrow();
  });

  it('holds a picture to the 10 MB banner cap and checks it before storing; an MCP import stays MCP', async () => {
    driveFor.mockResolvedValueOnce({ id: DRIVE_ID, name: 'logo.png', mime_type: 'image/png', kind: 'IMAGE', size_bytes: 9 });
    const bytes = await png();
    driveDownload.mockImplementationOnce((_entry: unknown, dest: string) => fsp.writeFile(dest, bytes));
    store.mockResolvedValueOnce(stored({ public_url: 'https://ik.imagekit.io/d/logo.png', storage: 'IMAGEKIT', mime_type: 'image/png', width: 40, height: 30 }));
    const result = await ingestMedia(link, req('LOGO', 'AUTO', { source: 'MCP', surface: 'MCP' }));
    expect(cap).not.toHaveBeenCalled();
    expect(driveDownload).toHaveBeenCalledWith(expect.anything(), expect.any(String), 10 * 1024 * 1024);
    expect(store).toHaveBeenCalledWith(expect.objectContaining({ storage: 'AUTO', meta: { source: 'MCP', surface: 'MCP', imported: true } }));
    expect(result).toMatchObject({ thumbnail_url: 'https://ik.imagekit.io/d/logo.png?tr=w-320', storage: 'IMAGEKIT', source: 'DRIVE' });
  });

  it('stores nothing, and leaves no temp file, when Drive refuses the download', async () => {
    driveFor.mockResolvedValueOnce({ id: DRIVE_ID, name: 'clip.mp4', mime_type: 'video/mp4', kind: 'VIDEO', size_bytes: 9 });
    cap.mockResolvedValueOnce(100);
    driveDownload.mockRejectedValueOnce(new Error('url: Google Drive would not hand over that file (HTTP 403).'));
    await expect(ingestMedia(link, req('VIDEO'))).rejects.toThrow('HTTP 403');
    expect(store).not.toHaveBeenCalled();
  });

  it('stores nothing when the Drive picture is not a readable image', async () => {
    driveFor.mockResolvedValueOnce({ id: DRIVE_ID, name: 'logo.png', mime_type: 'image/png', kind: 'IMAGE', size_bytes: 9 });
    driveDownload.mockImplementationOnce((_entry: unknown, dest: string) => fsp.writeFile(dest, 'not an image'));
    await expect(ingestMedia(link, req('PHOTO'))).rejects.toThrow('url: The file is not an image the server can read.');
    expect(store).not.toHaveBeenCalled();
  });
});

describe('a picture link', () => {
  it('keeps the original ImageKit path for an upload on ImageKit and for a public link to AUTO or IMAGEKIT', async () => {
    firstPath.mockResolvedValue({ url: 'https://ik.imagekit.io/d/a.png', source: 'UPLOAD' });
    expect(await ingestMedia('https://ik.imagekit.io/d/a b.png', req('LOGO', 'VPS'))).toEqual({ url: 'https://ik.imagekit.io/d/a.png', source: 'UPLOAD', storage: 'IMAGEKIT' });
    await ingestMedia('https://cdn.example.com/a.png', req('PHOTO', 'AUTO'));
    await ingestMedia('https://cdn.example.com/a.png', req('PHOTO', 'IMAGEKIT'));
    expect(firstPath.mock.calls.map(([raw]) => raw)).toEqual(['https://ik.imagekit.io/d/a b.png', 'https://cdn.example.com/a.png', 'https://cdn.example.com/a.png']);
    expect(store).not.toHaveBeenCalled();
  });

  it('downloads a public picture for the VPS, checks it, and keeps it there', async () => {
    download.mockResolvedValueOnce({ bytes: await png(), content_type: 'image/png' });
    store.mockResolvedValueOnce(stored({ public_url: `${SERVER}/media/pic.png`, mime_type: 'image/png', width: 40, height: 30 }));
    const result = await ingestMedia('https://cdn.example.com/pic.png', req('BACKGROUND', 'VPS'));
    expect(download).toHaveBeenCalledWith(new URL('https://cdn.example.com/pic.png'));
    expect(store).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'Diwali_clip.png', mimeType: 'image/png', storage: 'VPS' }));
    expect(result).toMatchObject({ url: `${SERVER}/media/pic.png`, thumbnail_url: `${SERVER}/media/pic.png`, source: 'LINK', source_url: 'https://cdn.example.com/pic.png', storage: 'VPS', width: 40 });
  });

  it('refuses a stored copy that came back private', async () => {
    download.mockResolvedValueOnce({ bytes: await png(), content_type: 'image/png' });
    store.mockResolvedValueOnce(stored({ public_url: null }));
    await expect(ingestMedia('https://cdn.example.com/pic.png', req('PHOTO', 'VPS'))).rejects.toThrow('url: The file was kept privately, so it cannot be used in the library.');
  });

  it('refuses a link that is not https', async () => {
    await expect(ingestMedia('http://cdn.example.com/pic.png', req('PHOTO', 'VPS'))).rejects.toThrow('url: Give an https link to an image.');
  });
});

describe('an upload already in our VPS store', () => {
  it('reads a picture off the disk and keeps it where it is', async () => {
    const file = path.join(dir, 'pic.png');
    await fsp.writeFile(file, await png());
    vpsPath.mockReturnValueOnce(file);
    expect(await ingestMedia(`${SERVER}/media/pic.png`, req('STICKER'))).toEqual({
      url: `${SERVER}/media/pic.png`,
      thumbnail_url: `${SERVER}/media/pic.png`,
      file_id: '',
      mime: 'image/png',
      width: 40,
      height: 30,
      size_bytes: expect.any(Number),
      source: 'UPLOAD',
      source_url: '',
      storage: 'VPS',
    });
  });

  it('refuses a picture that is gone from the disk, or that the server cannot fetch', async () => {
    vpsPath.mockReturnValueOnce(path.join(dir, 'missing.png'));
    await expect(ingestMedia(`${SERVER}/media/missing.png`, req('PHOTO'))).rejects.toThrow('url: That image could not be read from the Duncit media store.');
    vpsPath.mockReturnValueOnce(null);
    cdnFetch.mockResolvedValueOnce(null);
    await expect(ingestMedia(`${SERVER}/media/odd.png`, req('PHOTO'))).rejects.toThrow('url: That image could not be read from the Duncit media store.');
    expect(cdnFetch).toHaveBeenCalledWith(`${SERVER}/media/odd.png`);
  });
});

describe('a video or sound file already in our store', () => {
  it('takes what the Uploads record knows, with ImageKit’s frame as a video preview', async () => {
    record({ mime_type: 'video/mp4', file_id: 'ik1', width: 1080, height: 1920, size_bytes: 777 });
    expect(await ingestMedia('https://ik.imagekit.io/d/clip.mp4?tr=orig-true', req('VIDEO'))).toEqual({
      url: 'https://ik.imagekit.io/d/clip.mp4?tr=orig-true',
      thumbnail_url: 'https://ik.imagekit.io/d/clip.mp4/ik-thumbnail.jpg',
      file_id: 'ik1',
      mime: 'video/mp4',
      width: 1080,
      height: 1920,
      size_bytes: 777,
      source: 'UPLOAD',
      source_url: '',
      storage: 'IMAGEKIT',
    });
    expect(findOne).toHaveBeenCalledWith({ url: 'https://ik.imagekit.io/d/clip.mp4?tr=orig-true', status: 'ACTIVE' });
  });

  it('reads the type off the name when there is no record, and has no preview on the VPS or for sound', async () => {
    record(null);
    expect(await ingestMedia(`${SERVER}/media/song.mp3`, req('AUDIO'))).toMatchObject({ mime: 'audio/mpeg', thumbnail_url: '', width: 0, height: 0, size_bytes: 0, file_id: '', storage: 'VPS' });
    record({ mime_type: '', file_id: 'vps:c.mp4', width: null, height: null, size_bytes: 10 });
    expect(await ingestMedia(`${SERVER}/media/c.mp4`, req('VIDEO'))).toMatchObject({ mime: 'video/mp4', thumbnail_url: '', width: 0, height: 0 });
  });

  it('refuses a file of another family, and one of no known type', async () => {
    record(null);
    await expect(ingestMedia(`${SERVER}/media/song.mp3`, req('VIDEO'))).rejects.toThrow('url: That file is audio/mpeg; the kind VIDEO needs a video.');
    record(null);
    await expect(ingestMedia(`${SERVER}/media/noext`, req('AUDIO'))).rejects.toThrow('the kind AUDIO needs a sound file.');
  });
});

describe('a public video or sound link', () => {
  it('imports it into the chosen store through the managed path', async () => {
    importLink.mockResolvedValueOnce(stored({}));
    const result = await ingestMedia('https://cdn.example.com/clip.mp4', req('VIDEO', 'IMAGEKIT'));
    expect(importLink).toHaveBeenCalledWith({
      url: 'https://cdn.example.com/clip.mp4',
      folder: libraryFolder(),
      fileName: 'Diwali_clip',
      storage: 'IMAGEKIT',
      userId: 'u1',
      meta: { source: 'IMPORT', surface: 'PORTALS', origin: 'marketing' },
    });
    expect(result).toMatchObject({ url: `${SERVER}/media/abc.mp4`, source: 'LINK', source_url: 'https://cdn.example.com/clip.mp4', storage: 'VPS' });
  });

  it('removes what it imported when the file is the wrong family, and says why', async () => {
    importLink.mockResolvedValueOnce(stored({ mime_type: 'image/png' }));
    removeFile.mockResolvedValueOnce({});
    await expect(ingestMedia('https://cdn.example.com/x', req('AUDIO'))).rejects.toThrow('url: That file is image/png; the kind AUDIO needs a sound file.');
    expect(removeFile).toHaveBeenCalledWith('rec1', 'Not a sound file for the Media Library.', { actorId: 'u1', origin: 'marketing', surface: 'PORTALS' });
  });
});
