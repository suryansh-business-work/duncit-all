/**
 * Uploading into Drive: the file behind a public link is downloaded with the
 * SSRF-safe downloader under the Upload Settings cap, then sent to a resumable
 * session in 8 MiB chunks read from disk; a chunk Google kept only part of is
 * sent again from where Google says it stopped, and the temp file is removed
 * whatever happens.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { driveToken } from '@modules/ai/reel/reel.drive';
import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { downloadToFile } from '@modules/platform/upload/safeDownload';
import { uploadCapBytes } from '@modules/platform/upload/upload.service';
import { CHUNK_BYTES, confirmedThrough, sendChunks, uploadFromUrl } from '../../googleDrive.transfer';

jest.mock('@modules/ai/reel/reel.drive', () => ({ ...jest.requireActual('@modules/ai/reel/reel.drive'), driveToken: jest.fn(), driveIdentity: jest.fn(), driveAccessAdvice: jest.fn() }));
jest.mock('@modules/ai/reel/reel.media', () => ({ reelMediaLinks: jest.fn() }));
jest.mock('@modules/platform/upload/safeDownload', () => ({ ...jest.requireActual('@modules/platform/upload/safeDownload'), downloadToFile: jest.fn() }));
jest.mock('@modules/platform/upload/upload.service', () => ({ uploadCapBytes: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

const download = downloadToFile as jest.Mock;
const SESSION = 'https://www.googleapis.com/upload/drive/v3/files?upload_id=abc';
const FOLDER = '1FolderFolderFold';

let fetchMock: jest.SpyInstance;
let dir: string;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const resume = (through: number | null) => new Response(null, { status: 308, headers: through === null ? {} : { range: `bytes=0-${through}` } });

beforeEach(async () => {
  jest.clearAllMocks();
  (driveToken as jest.Mock).mockResolvedValue('drive-token');
  (reelMediaLinks as jest.Mock).mockResolvedValue({ media: (id: string) => `m/${id}`, thumbnail: (id: string) => `t/${id}` });
  (uploadCapBytes as jest.Mock).mockResolvedValue(50 * 1024 * 1024);
  fetchMock = jest.spyOn(globalThis, 'fetch');
  dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'drive-upload-test-'));
});

afterEach(async () => {
  jest.restoreAllMocks();
  await fsp.rm(dir, { recursive: true, force: true });
});

async function fileOf(bytes: number): Promise<string> {
  const file = path.join(dir, 'f.bin');
  await fsp.writeFile(file, Buffer.alloc(bytes, 7));
  return file;
}

describe('confirmedThrough', () => {
  it.each([
    ['bytes=0-8388607', 8388607],
    [null, -1],
    ['', -1],
    ['nonsense', -1],
  ])('reads %s as %i', (range, through) => {
    expect(confirmedThrough(range)).toBe(through);
  });
});

describe('sendChunks', () => {
  it('sends a small file in one chunk and answers with the new file', async () => {
    const file = await fileOf(1000);
    fetchMock.mockResolvedValueOnce(json({ id: 'new1' }, 200));
    await expect(sendChunks(SESSION, file, 1000)).resolves.toEqual({ id: 'new1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(SESSION);
    expect(init).toMatchObject({ method: 'PUT', headers: { Authorization: 'Bearer drive-token', 'Content-Range': 'bytes 0-999/1000' } });
    expect((init.body as Buffer).length).toBe(1000);
  });

  it('sends a large file in 8 MiB chunks, each from where the last one ended', async () => {
    const size = CHUNK_BYTES + 100;
    const file = await fileOf(size);
    fetchMock.mockResolvedValueOnce(resume(CHUNK_BYTES - 1)).mockResolvedValueOnce(json({ id: 'big' }, 201));
    await expect(sendChunks(SESSION, file, size)).resolves.toEqual({ id: 'big' });
    expect(fetchMock.mock.calls.map(([, init]) => init.headers['Content-Range'])).toEqual([`bytes 0-${CHUNK_BYTES - 1}/${size}`, `bytes ${CHUNK_BYTES}-${size - 1}/${size}`]);
  });

  it('sends again from where Google says it stopped when it kept only part of a chunk', async () => {
    const size = 1000;
    const file = await fileOf(size);
    fetchMock.mockResolvedValueOnce(resume(399)).mockResolvedValueOnce(json({ id: 'ok' }));
    await sendChunks(SESSION, file, size);
    expect(fetchMock.mock.calls[1][1].headers['Content-Range']).toBe('bytes 400-999/1000');
  });

  it('starts again from the first byte when Google kept nothing', async () => {
    const file = await fileOf(100);
    fetchMock.mockResolvedValueOnce(resume(null)).mockResolvedValueOnce(json({ id: 'ok' }));
    await sendChunks(SESSION, file, 100);
    expect(fetchMock.mock.calls[1][1].headers['Content-Range']).toBe('bytes 0-99/100');
  });

  it('gives up when Google keeps dropping the same chunk', async () => {
    const file = await fileOf(100);
    fetchMock.mockImplementation(async () => resume(null));
    await expect(sendChunks(SESSION, file, 100)).rejects.toThrow('Google Drive kept dropping part of the upload.');
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('reports a refusal in Google’s words', async () => {
    const file = await fileOf(100);
    fetchMock.mockResolvedValueOnce(json({ error: { message: 'Backend error' } }, 500));
    await expect(sendChunks(SESSION, file, 100)).rejects.toThrow('Google Drive refused the request (HTTP 500): Backend error');
  });

  it('says so when Google never confirms the last chunk', async () => {
    const file = await fileOf(100);
    fetchMock.mockResolvedValueOnce(resume(99));
    await expect(sendChunks(SESSION, file, 100)).rejects.toThrow('Google Drive did not confirm the upload.');
  });
});

describe('uploadFromUrl', () => {
  const sessionStarted = () => new Response(null, { status: 200, headers: { location: SESSION } });

  beforeEach(() => {
    download.mockImplementation(async (_url: URL, opts: { destPath: string; capFor: (type: string) => Promise<number> }) => {
      await opts.capFor('video/mp4');
      fs.writeFileSync(opts.destPath, Buffer.alloc(500, 1));
      return { bytes: 500, contentType: 'video/mp4', finalUrl: new URL('https://cdn.test/clip.mp4') };
    });
  });

  it('downloads under the cap for its kind, opens a session in the folder and uploads, then removes the temp file', async () => {
    fetchMock.mockResolvedValueOnce(sessionStarted()).mockResolvedValueOnce(json({ id: 'up1', name: 'clip.mp4', mimeType: 'video/mp4' }));
    const file = await uploadFromUrl({ url: 'https://cdn.test/media/clip', folderId: FOLDER, description: 'Take 1' }, 'user-1');
    expect(file).toMatchObject({ id: 'up1', kind: 'VIDEO', download_url: 'm/up1', thumbnail_url: 't/up1' });
    expect(uploadCapBytes).toHaveBeenCalledWith('clip.mp4', 'PORTALS');
    const [startUrl, start] = fetchMock.mock.calls[0];
    expect(new URL(startUrl).searchParams.get('uploadType')).toBe('resumable');
    expect(start.headers).toMatchObject({ 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': '500' });
    expect(JSON.parse(start.body)).toEqual({ name: 'clip.mp4', parents: [FOLDER], description: 'Take 1' });
    const temp = download.mock.calls[0][1].destPath;
    expect(fs.existsSync(temp)).toBe(false);
  });

  it('uses the name it was given', async () => {
    fetchMock.mockResolvedValueOnce(sessionStarted()).mockResolvedValueOnce(json({ id: 'up2' }));
    await uploadFromUrl({ url: 'https://cdn.test/x.mp4', folderId: FOLDER, name: 'Launch film.mp4' }, 'user-1');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).name).toBe('Launch film.mp4');
  });

  it('names a file from a bare link by the time, and sends a file of no stated type as bytes', async () => {
    download.mockImplementation(async (_url: URL, opts: { destPath: string }) => {
      fs.writeFileSync(opts.destPath, Buffer.alloc(10, 1));
      return { bytes: 10, contentType: '', finalUrl: new URL('https://cdn.test/') };
    });
    fetchMock.mockResolvedValueOnce(sessionStarted()).mockResolvedValueOnce(json({ id: 'up3' }));
    await uploadFromUrl({ url: 'https://cdn.test/', folderId: FOLDER }, 'user-1');
    const start = fetchMock.mock.calls[0][1];
    expect(JSON.parse(start.body).name).toMatch(/^upload-\d+$/);
    expect(start.headers['X-Upload-Content-Type']).toBe('application/octet-stream');
  });

  it('refuses an empty file without opening a session', async () => {
    download.mockResolvedValue({ bytes: 0, contentType: '', finalUrl: new URL('https://cdn.test/e') });
    await expect(uploadFromUrl({ url: 'https://cdn.test/e', folderId: FOLDER }, 'user-1')).rejects.toThrow('url: the link returned an empty file.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a link that is not public https before downloading anything', async () => {
    await expect(uploadFromUrl({ url: 'http://127.0.0.1/secret', folderId: FOLDER }, 'user-1')).rejects.toThrow();
    expect(download).not.toHaveBeenCalled();
  });

  it('reports a folder Drive will not take the file into, and removes the temp file', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { message: 'Bad Request' } }, 400));
    await expect(uploadFromUrl({ url: 'https://cdn.test/clip.mp4', folderId: FOLDER }, 'user-1')).rejects.toThrow('(HTTP 400): Bad Request');
    expect(fs.existsSync(download.mock.calls[0][1].destPath)).toBe(false);
  });

  it('says so when Google opens no session', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(uploadFromUrl({ url: 'https://cdn.test/clip.mp4', folderId: FOLDER }, 'user-1')).rejects.toThrow('Google Drive did not open an upload session.');
  });
});
