/**
 * Where uploads_download_file keeps a file: the VPS private store, under the
 * downloads mark, with a safe extension, opened only by the signed link it hands
 * back, and swept once that link has died. Real files in a temporary directory.
 */
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test/' }) }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startClusterJob, type ClusterJob } from '@utils/clusterJob';
import { openPrivateFile } from '@modules/platform/upload/vpsMediaStore';
import {
  DOWNLOAD_KEEP_MS,
  DOWNLOAD_MARK,
  downloadName,
  startMcpDownloadSweeper,
  storeDownload,
  sweepDownloads,
} from '../../tools/uploads/download-file.store';

const GB = 1024 * 1024 * 1024;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vps-private-'));
const previousDir = process.env.VPS_PRIVATE_DIR;

beforeAll(() => {
  process.env.VPS_PRIVATE_DIR = root;
});
beforeEach(() => {
  jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: (100 * GB) / 4096, blocks: (200 * GB) / 4096 } as fs.StatsFs);
  for (const name of fs.readdirSync(root)) fs.rmSync(path.join(root, name));
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => {
  if (previousDir === undefined) delete process.env.VPS_PRIVATE_DIR;
  else process.env.VPS_PRIVATE_DIR = previousDir;
  fs.rmSync(root, { recursive: true, force: true });
});

const storedName = (url: string) => decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
const tokenOf = (url: string) => new URL(url).searchParams.get('token') ?? '';

describe('downloadName', () => {
  it('keeps a safe extension of its own, takes one from the type when it has none, and is marked as a download', () => {
    expect(downloadName('invoice-p1.pdf', 'application/pdf')).toBe(`${DOWNLOAD_MARK}invoice-p1.pdf`);
    expect(downloadName('whatsapp-media-m1', 'image/jpeg')).toBe(`${DOWNLOAD_MARK}whatsapp-media-m1.jpg`);
    expect(downloadName('statement.CSV', 'text/csv')).toBe(`${DOWNLOAD_MARK}statement.csv`);
  });

  it('keeps anything that could render on Duncit’s own site as .bin', () => {
    expect(downloadName('whatsapp-media-m2', 'text/html')).toBe(`${DOWNLOAD_MARK}whatsapp-media-m2.bin`);
    expect(downloadName('whatsapp-media-m3', 'image/svg+xml')).toBe(`${DOWNLOAD_MARK}whatsapp-media-m3.bin`);
    expect(downloadName('page.html', 'text/html')).toBe(`${DOWNLOAD_MARK}page.bin`);
    expect(downloadName('mystery', '')).toBe(`${DOWNLOAD_MARK}mystery.bin`);
  });
});

describe('storeDownload', () => {
  it('writes the decoded bytes privately and hands back a link that saves exactly that file for ten minutes', async () => {
    const before = Date.now();
    const stored = await storeDownload({ fileName: 'invoice-p1.pdf', mime: 'application/pdf', base64: Buffer.from('%PDF-1.7 invoice').toString('base64') });
    expect(stored).toMatchObject({ file_name: 'invoice-p1.pdf', mime: 'application/pdf', bytes: 16 });
    expect(stored.url.startsWith('https://api.test/upload/private/')).toBe(true);
    expect(new URL(stored.url).searchParams.get('download')).toBe('1');
    const expires = new Date(stored.expires_at).getTime() - before;
    expect(expires).toBeGreaterThanOrEqual(10 * 60_000);
    expect(expires).toBeLessThan(10 * 60_000 + 5_000);
    const name = storedName(stored.url);
    expect(name.slice(37)).toBe(`${DOWNLOAD_MARK}invoice-p1.pdf`);
    // The route opens the file only with this token, and only this file.
    const file = openPrivateFile(name, tokenOf(stored.url));
    expect(file && fs.readFileSync(file, 'utf8')).toBe('%PDF-1.7 invoice');
    expect(openPrivateFile(name, 'forged.token')).toBeNull();
  });

  it('keeps a CSV that came as text', async () => {
    const stored = await storeDownload({ fileName: 'simulator-logs.csv', mime: 'text/csv', text: 'at,event\n1,open\n' });
    expect(stored).toMatchObject({ file_name: 'simulator-logs.csv', bytes: 16 });
    expect(fs.readFileSync(path.join(root, storedName(stored.url)), 'utf8')).toBe('at,event\n1,open\n');
  });

  it('keeps an empty file when an operation answered nothing in it', async () => {
    expect(await storeDownload({ fileName: 'empty.csv', mime: 'text/csv' })).toMatchObject({ bytes: 0 });
  });
});

describe('sweepDownloads', () => {
  const put = (name: string, ageMs: number) => {
    const file = path.join(root, name);
    fs.writeFileSync(file, 'x');
    const at = new Date(Date.now() - ageMs);
    fs.utimesSync(file, at, at);
  };
  const uuid = '123e4567-e89b-12d3-a456-426614174000';

  it('removes only downloads older than their link plus five minutes, never another feature’s files', async () => {
    put(`${uuid}-${DOWNLOAD_MARK}old.pdf`, DOWNLOAD_KEEP_MS + 60_000);
    put(`${uuid}-${DOWNLOAD_MARK}new.pdf`, 60_000);
    put(`${uuid}-clickstream-old.bin`, DOWNLOAD_KEEP_MS + 60_000);
    fs.mkdirSync(path.join(root, `${uuid}-${DOWNLOAD_MARK}folder`));
    expect(await sweepDownloads()).toBe(1);
    expect(fs.readdirSync(root).sort()).toEqual([`${uuid}-${DOWNLOAD_MARK}folder`, `${uuid}-${DOWNLOAD_MARK}new.pdf`, `${uuid}-clickstream-old.bin`].sort());
    fs.rmdirSync(path.join(root, `${uuid}-${DOWNLOAD_MARK}folder`));
  });

  it('skips a download that is gone by the time it is looked at', async () => {
    put(`${uuid}-${DOWNLOAD_MARK}racing.pdf`, DOWNLOAD_KEEP_MS + 60_000);
    jest.spyOn(fs.promises, 'stat').mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'ENOENT' }));
    expect(await sweepDownloads()).toBe(0);
  });

  it('answers 0 when the private store does not exist yet', async () => {
    process.env.VPS_PRIVATE_DIR = path.join(root, 'missing');
    try {
      expect(await sweepDownloads()).toBe(0);
    } finally {
      process.env.VPS_PRIVATE_DIR = root;
    }
  });

  it('is a scheduled job that sweeps every five minutes', async () => {
    put(`${uuid}-${DOWNLOAD_MARK}stale.pdf`, DOWNLOAD_KEEP_MS + 60_000);
    startMcpDownloadSweeper();
    const job = jest.mocked(startClusterJob).mock.calls[0][0] as ClusterJob;
    expect(job).toMatchObject({ component: 'mcp-downloads', operation: 'sweep', intervalMs: 5 * 60_000 });
    await expect(job.run()).resolves.toBe(1);
    expect(fs.readdirSync(root)).toEqual([]);
  });
});
