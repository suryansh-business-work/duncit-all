jest.mock('@utils/open-graph', () => ({ isFetchable: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isFetchable } from '@utils/open-graph';
import { logs } from '@observability/log';
import { downloadToFile, publicHttpsUrl } from '../../safeDownload';

const fetchable = isFetchable as jest.Mock;
const fetchMock = jest.fn();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-download-'));
let dest = '';
let n = 0;

const ok = (body: string, headers: Record<string, string> = { 'content-type': 'video/mp4' }) => new Response(body, { status: 200, headers });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
const cap = (bytes: number) => () => bytes;

beforeEach(() => {
  global.fetch = fetchMock as never;
  fetchMock.mockReset();
  fetchable.mockReset().mockResolvedValue(true);
  n += 1;
  dest = path.join(dir, `file-${n}`);
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('publicHttpsUrl', () => {
  it('accepts a trimmed https link', () => {
    expect(publicHttpsUrl(' https://cdn.example.com/a.mp4 ').href).toBe('https://cdn.example.com/a.mp4');
  });

  it.each(['http://cdn.example.com/a.mp4', 'https://user:pw@cdn.example.com/a.mp4', 'ftp://x/y', 'not a url'])('refuses %s', (raw) => {
    expect(() => publicHttpsUrl(raw)).toThrow(
      expect.objectContaining({ message: 'Give an https link to a file.', extensions: { code: 'BAD_USER_INPUT', field: 'url' } })
    );
  });
});

describe('downloadToFile', () => {
  it('streams a public file to disk and says what it was', async () => {
    fetchMock.mockResolvedValueOnce(ok('video-bytes', { 'content-type': 'video/mp4; codecs=avc1' }));
    const got = await downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) });
    expect(got.bytes).toBe(11);
    expect(got.contentType).toBe('video/mp4');
    expect(got.finalUrl.href).toBe('https://cdn.example.com/a.mp4');
    expect(fs.readFileSync(dest, 'utf8')).toBe('video-bytes');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });

  it('refuses a private address before requesting it', async () => {
    fetchable.mockResolvedValueOnce(false);
    await expect(downloadToFile(new URL('https://intranet.example/a.mp4'), { destPath: dest, capFor: cap(100) })).rejects.toThrow(
      'That link points somewhere the server may not download from.'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('re-checks every redirect hop and refuses one that leads somewhere private', async () => {
    fetchable.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    fetchMock.mockResolvedValueOnce(redirect('https://169.254.169.254/latest/meta-data'));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) })).rejects.toThrow(
      'may not download from'
    );
    expect(fetchable).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a redirect from https down to http', async () => {
    fetchMock.mockResolvedValueOnce(redirect('http://cdn.example.com/a.mp4'));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) })).rejects.toThrow(
      'may not download from'
    );
  });

  it('follows a public redirect and reports where the bytes came from', async () => {
    fetchMock.mockResolvedValueOnce(redirect('/files/b.mp4')).mockResolvedValueOnce(ok('b'));
    const got = await downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) });
    expect(got.finalUrl.href).toBe('https://cdn.example.com/files/b.mp4');
  });

  it('gives up after three redirects', async () => {
    fetchMock.mockImplementation(async () => redirect('https://cdn.example.com/again'));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) })).rejects.toThrow(
      'The link redirects too many times.'
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('refuses an answer that is not a file', async () => {
    fetchMock.mockResolvedValueOnce(new Response('nope', { status: 404 }));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) })).rejects.toThrow(
      'The link answered 404, not a file.'
    );
  });

  it('refuses a success with no body', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(100) })).rejects.toThrow(
      'The link answered 200, not a file.'
    );
  });

  it('asks for the cap with no type when the site sends none', async () => {
    const capFor = jest.fn(() => 100);
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const got = await downloadToFile(new URL('https://cdn.example.com/blob'), { destPath: dest, capFor });
    expect(capFor).toHaveBeenCalledWith('');
    expect(got).toMatchObject({ bytes: 3, contentType: '' });
  });

  it('asks for the cap by the type the site sent, and stops at a declared length over it', async () => {
    const capFor = jest.fn(() => Promise.resolve(4 * 1024 * 1024));
    fetchMock.mockResolvedValueOnce(ok('x', { 'content-type': 'image/png', 'content-length': String(5 * 1024 * 1024) }));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.png'), { destPath: dest, capFor })).rejects.toThrow(
      'The file is larger than 4 MB, the most this upload may take.'
    );
    expect(capFor).toHaveBeenCalledWith('image/png');
  });

  it('counts the body as it arrives, so a lying length cannot run past the cap', async () => {
    fetchMock.mockResolvedValueOnce(ok('0123456789', { 'content-type': 'video/mp4', 'content-length': '2' }));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(5) })).rejects.toThrow(
      'the most this upload may take'
    );
  });

  it('names a site that never answered, and logs it', async () => {
    const timeout = Object.assign(new Error('aborted'), { name: 'AbortError' });
    fetchMock.mockRejectedValueOnce(timeout);
    await expect(downloadToFile(new URL('https://slow.example.com/a.mp4'), { destPath: dest, capFor: cap(5) })).rejects.toThrow(
      'The file could not be downloaded: the site did not answer in time.'
    );
    expect(logs.server.warn).toHaveBeenCalledWith('uploads', 'download', expect.objectContaining({ host: 'slow.example.com' }));
  });

  it('falls back to a plain reason for a failure it cannot name', async () => {
    fetchMock.mockRejectedValueOnce(new Error('boom'));
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(5) })).rejects.toThrow(
      'The file could not be downloaded: the site could not be reached.'
    );
    fetchMock.mockRejectedValueOnce('socket closed');
    await expect(downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(5) })).rejects.toThrow(
      'The file could not be downloaded: the site could not be reached.'
    );
  });

  it('aborts a download that runs past its time limit', async () => {
    fetchMock.mockImplementationOnce(
      (_url: URL, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        })
    );
    await expect(
      downloadToFile(new URL('https://cdn.example.com/a.mp4'), { destPath: dest, capFor: cap(5), timeoutMs: 10 })
    ).rejects.toThrow('did not answer in time');
  });
});
