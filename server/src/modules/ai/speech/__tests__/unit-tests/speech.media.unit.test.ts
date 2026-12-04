/** Getting a recording onto disk: only from where Duncit keeps it, never more than the limit, nothing left behind. */
jest.mock('@modules/platform/uploadedFile/uploadedFile.model', () => ({ MediaFileModel: { findOne: jest.fn() } }));
jest.mock('@modules/platform/upload/privateMedia', () => ({ signedPrivateUrl: jest.fn() }));
jest.mock('@modules/platform/upload/vpsMediaStore', () => ({
  vpsPathFromFileId: jest.fn(),
  vpsPathFromUrl: jest.fn(),
  vpsPrivateNameFromFileId: jest.fn(),
  vpsPrivatePath: jest.fn(),
}));

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { signedPrivateUrl } from '@modules/platform/upload/privateMedia';
import { vpsPathFromFileId, vpsPathFromUrl, vpsPrivateNameFromFileId, vpsPrivatePath } from '@modules/platform/upload/vpsMediaStore';
import { fetchLimited, newSpoolPath, registerMediaLoader, spoolMedia, sweepSpool } from '../../media/speech.media';
import { SpeechFailure } from '../../speech.types';

const MB = 1024 * 1024;
const TRUSTED = 'https://ik.imagekit.io/duncit/calls/hello%20there.mp3';
const ID = '0123456789abcdef01234567';
const fetchMock = jest.fn();
const findOne = MediaFileModel.findOne as jest.Mock;
const signed = signedPrivateUrl as jest.Mock;
const fromUrl = vpsPathFromUrl as jest.Mock;
const fromId = vpsPathFromFileId as jest.Mock;
const realFetch = globalThis.fetch;

let dir: string;
// The system's temp folder is shared with whatever else runs: these tests spool into one of their own.
let tmpdir: jest.SpyInstance;
const spooled = async () => (await fs.readdir(dir)).filter((name) => name.startsWith('duncit-speech-'));
const answer = (body: string | null, headers: Record<string, string> = {}, status = 200) => new Response(body, { status, headers });
const uploadIs = (doc: object | null) => findOne.mockReturnValue({ lean: async () => doc });
const doc = (over: object = {}) => ({ file_id: 'ik1', file_name: 'talk.m4a', mime_type: 'audio/mp4', url: TRUSTED, visibility: 'PUBLIC', ...over });

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'media-test-'));
  globalThis.fetch = fetchMock;
});
afterAll(async () => {
  globalThis.fetch = realFetch;
  tmpdir.mockRestore();
  await fs.rm(dir, { recursive: true, force: true });
});
beforeEach(() => {
  jest.resetAllMocks();
  tmpdir = jest.spyOn(os, 'tmpdir').mockReturnValue(dir);
  fromUrl.mockReturnValue(null);
  fromId.mockReturnValue(null);
});

describe('fetchLimited', () => {
  const dest = () => path.join(dir, 'out');

  it('writes what came, with its type in plain form, and passes the credentials on', async () => {
    fetchMock.mockResolvedValue(answer('sound', { 'content-type': 'Audio/MPEG; charset=x' }));
    expect(await fetchLimited('https://store/x', dest(), MB, { Authorization: 'Basic a' })).toEqual({ bytes: 5, contentType: 'audio/mpeg' });
    expect(await fs.readFile(dest(), 'utf8')).toBe('sound');
    expect(fetchMock).toHaveBeenCalledWith('https://store/x', expect.objectContaining({ redirect: 'error', headers: { Authorization: 'Basic a' } }));
  });

  it('has no type to give when the store sent none', async () => {
    fetchMock.mockResolvedValue({ ok: true, body: answer('x').body, headers: new Headers() });
    expect(await fetchLimited('https://store/x', dest(), MB)).toEqual({ bytes: 1, contentType: '' });
  });

  it.each([
    ['the store cannot be reached', () => fetchMock.mockRejectedValue(new Error('ECONNREFUSED')), 'could not be fetched from where it is stored'],
    ['the store refuses', () => fetchMock.mockResolvedValue(answer('no', {}, 403)), 'HTTP 403'],
    ['the store sends nothing', () => fetchMock.mockResolvedValue(answer(null)), 'HTTP 200'],
  ])('is unavailable when %s', async (_case, arrange, message) => {
    arrange();
    await expect(fetchLimited('https://store/x', dest(), MB)).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE', message: expect.stringContaining(message) });
  });

  it('is refused by the size announced, before a byte is written', async () => {
    fetchMock.mockResolvedValue(answer('x', { 'content-length': String(3 * MB) }));
    await expect(fetchLimited('https://store/x', path.join(dir, 'never'), 2 * MB)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', message: 'The recording is larger than 2 MB.' });
    await expect(fs.access(path.join(dir, 'never'))).rejects.toThrow();
  });

  it('is stopped part-way when more comes than was announced', async () => {
    fetchMock.mockResolvedValue(answer('x'.repeat(50)));
    await expect(fetchLimited('https://store/x', dest(), 10)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });
});

describe('a recording by its address', () => {
  const spool = (value: string, max = MB) => spoolMedia({ kind: 'MEDIA_URL', value }, max);

  it('is fetched from the media store, named after the file and fingerprinted', async () => {
    fetchMock.mockResolvedValue(answer('sound', { 'content-type': 'audio/mpeg' }));
    const media = await spool(TRUSTED);
    expect(media).toMatchObject({ fileName: 'hello there.mp3', mimeType: 'audio/mpeg', sizeBytes: 5 });
    expect(media.checksum).toMatch(/^[0-9a-f]{64}$/);
    expect(await fs.readFile(media.path, 'utf8')).toBe('sound');
    await fs.rm(media.path);
  });

  it.each([
    ['ends in a slash', 'https://ik.imagekit.io/duncit/'],
    ['is badly encoded', 'https://ik.imagekit.io/duncit/%E0%A4%A.mp3'],
  ])('has a plain name when the address %s', async (_case, url) => {
    fetchMock.mockResolvedValue(answer('sound'));
    const media = await spool(url);
    expect(media.fileName).toBe('recording');
    await fs.rm(media.path);
  });

  it('is never fetched from anywhere else, so nothing inside the network can be reached', async () => {
    await expect(spool('http://127.0.0.1:27017/')).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE', message: expect.stringContaining('Duncit media store') });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await spooled()).toEqual([]);
  });

  it('is copied, not fetched, when it is on this server', async () => {
    const kept = path.join(dir, 'kept.mp3');
    await fs.writeFile(kept, 'local sound');
    fromUrl.mockReturnValue(kept);
    const media = await spool(TRUSTED);
    expect(media).toMatchObject({ sizeBytes: 11, mimeType: 'audio/mpeg' });
    expect(fetchMock).not.toHaveBeenCalled();
    await fs.rm(media.path);
  });

  it('is refused when its file is gone, is a folder, is too large or is empty, and leaves nothing behind', async () => {
    fromUrl.mockReturnValue(path.join(dir, 'nowhere.mp3'));
    await expect(spool(TRUSTED)).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE', message: 'The recording is no longer stored.' });
    fromUrl.mockReturnValue(dir);
    await expect(spool(TRUSTED)).rejects.toMatchObject({ message: 'The recording is no longer stored.' });
    const kept = path.join(dir, 'big.mp3');
    await fs.writeFile(kept, 'x'.repeat(20));
    fromUrl.mockReturnValue(kept);
    await expect(spool(TRUSTED, 10)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
    await fs.writeFile(kept, '');
    await expect(spool(TRUSTED)).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA', message: 'The recording is empty.' });
    expect(await spooled()).toEqual([]);
  });
});

describe('an upload', () => {
  const spool = (value = ID) => spoolMedia({ kind: 'UPLOAD', value }, MB);

  it('keeps the name and type it was uploaded with, not the store’s', async () => {
    uploadIs(doc());
    fetchMock.mockResolvedValue(answer('sound', { 'content-type': 'application/octet-stream' }));
    expect(await spool()).toMatchObject({ fileName: 'talk.m4a', mimeType: 'audio/mp4', sizeBytes: 5 });
    expect(findOne).toHaveBeenCalledWith({ _id: ID, status: 'ACTIVE' });
    expect(signed).not.toHaveBeenCalled();
  });

  it('that is private is read through a short-lived link', async () => {
    uploadIs(doc({ visibility: 'PRIVATE' }));
    signed.mockResolvedValue({ url: `${TRUSTED}?ik-s=1` });
    fetchMock.mockResolvedValue(answer('sound'));
    await spool();
    expect(signed).toHaveBeenCalledWith(TRUSTED, 600);
    expect(fetchMock).toHaveBeenCalledWith(`${TRUSTED}?ik-s=1`, expect.anything());
  });

  it('on this server is copied', async () => {
    const kept = path.join(dir, 'up.m4a');
    await fs.writeFile(kept, 'abc');
    fromId.mockReturnValue(kept);
    uploadIs(doc());
    expect(await spool()).toMatchObject({ sizeBytes: 3, fileName: 'talk.m4a' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('that does not exist, or was never an id, is unavailable', async () => {
    uploadIs(null);
    await expect(spool()).rejects.toMatchObject({ message: 'That upload does not exist any more.' });
    findOne.mockClear();
    await expect(spool('../etc')).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE' });
    expect(findOne).not.toHaveBeenCalled();
  });

  it('kept on a host recordings are not read from is refused', async () => {
    uploadIs(doc({ url: 'https://example.com/a.mp3' }));
    await expect(spool()).rejects.toMatchObject({ message: expect.stringContaining('not read from') });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('a recording in the private store', () => {
  const spool = (value: string) => spoolMedia({ kind: 'PRIVATE_FILE', value }, MB);

  it('is copied straight off disk by its private id, named and typed from its file', async () => {
    const kept = path.join(dir, 'crm-call-1.mp3');
    await fs.writeFile(kept, 'audio');
    (vpsPrivateNameFromFileId as jest.Mock).mockReturnValue('crm-call-1.mp3');
    (vpsPrivatePath as jest.Mock).mockReturnValue(kept);
    expect(await spool('vps-private:crm-call-1.mp3')).toMatchObject({ fileName: 'crm-call-1.mp3', mimeType: 'audio/mpeg', sizeBytes: 5 });
    expect(vpsPrivateNameFromFileId).toHaveBeenCalledWith('vps-private:crm-call-1.mp3');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an id that is not in the private store', async () => {
    (vpsPrivateNameFromFileId as jest.Mock).mockReturnValue(null);
    await expect(spool('vps:public.mp3')).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE', message: 'That recording is not in the private store.' });
  });
});

describe('a module’s own recordings', () => {
  it('are read by the loader it registered', async () => {
    registerMediaLoader('TWILIO', async (_value, dest) => {
      await fs.writeFile(dest, 'ring');
      return { fileName: 'call.mp3', mimeType: 'audio/mpeg', sizeBytes: 4 };
    });
    expect(await spoolMedia({ kind: 'TWILIO', value: 'x' }, MB)).toMatchObject({ fileName: 'call.mp3', sizeBytes: 4 });
  });

  it('that nobody registered, and a loader that breaks, are unavailable with the reason', async () => {
    await expect(spoolMedia({ kind: 'NOTHING' as 'UPLOAD', value: 'x' }, MB)).rejects.toMatchObject({ message: 'Recordings of that kind cannot be read here.' });
    registerMediaLoader('TWILIO', async () => {
      throw new Error('disk is full');
    });
    await expect(spoolMedia({ kind: 'TWILIO', value: 'x' }, MB)).rejects.toMatchObject({ code: 'MEDIA_UNAVAILABLE', message: 'disk is full' });
    registerMediaLoader('TWILIO', () => Promise.reject('odd'));
    const failure = await spoolMedia({ kind: 'TWILIO', value: 'x' }, MB).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(SpeechFailure);
    expect(failure).toMatchObject({ message: 'The recording could not be read.' });
  });
});

describe('sweepSpool', () => {
  it('deletes only what is past the retention period, and only its own files', async () => {
    const old = newSpoolPath();
    const fresh = newSpoolPath();
    const other = path.join(dir, 'other');
    await Promise.all([old, fresh, other].map((file) => fs.writeFile(file, 'x')));
    const past = new Date(Date.now() - 2 * 60 * 60_000);
    await Promise.all([old, other].map((file) => fs.utimes(file, past, past)));
    expect(await sweepSpool(60 * 60_000)).toBe(1);
    await expect(fs.access(old)).rejects.toThrow();
    await Promise.all([fresh, other].map((file) => fs.access(file)));
  });

  it('leaves alone a file that went away while it looked', async () => {
    jest.spyOn(fs, 'readdir').mockResolvedValueOnce(['duncit-speech-gone'] as never);
    expect(await sweepSpool(0)).toBe(0);
  });
});
