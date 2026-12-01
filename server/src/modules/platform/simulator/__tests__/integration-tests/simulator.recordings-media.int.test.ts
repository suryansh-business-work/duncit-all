import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { signedLink } from '@utils/signed-link';
import { collectFromWorker, internalMediaUrl, keepBytes, mediaPath, mediaUrl, openMedia, removeMedia, storeTogether } from '../../recordings/simulatorMedia';
import { workerFetch } from '../../worker/simulatorWorker.client';
import { fileResponse, refusal, sha256, useMediaDirs } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerFetch: jest.fn(),
}));
jest.mock('@modules/platform/upload/diskStore', () => ({ ...jest.requireActual('@modules/platform/upload/diskStore'), hasRoomIn: jest.fn(async () => true) }));

const fetchFile = workerFetch as jest.Mock;
const dirs = useMediaDirs();
const HOUR = 3_600_000;
const tokenOf = (url: string): string => url.slice(url.lastIndexOf('/') + 1);
const spooled = (): string[] => fs.readdirSync(os.tmpdir()).filter((name) => /^simulator-[0-9a-f]{8}-/.test(name));

beforeEach(() => fetchFile.mockReset());

describe('links', () => {
  it('play one private file, and are the same all hour', async () => {
    const { file_id, path: file } = await keepBytes(Buffer.from('sound'), 'a.wav');
    const hour = Math.floor(Date.now() / HOUR) * HOUR;
    const url = await mediaUrl(file_id, hour + 5);
    expect(url).toMatch(/^https?:\/\/.+[^/]\/simulator\/media\/[^/]+$/);
    expect(await mediaUrl(file_id, hour + HOUR - 1)).toBe(url);
    expect(await mediaUrl(file_id, hour + HOUR)).not.toBe(url);
    expect(openMedia(tokenOf(url))).toBe(file);
    expect(await mediaUrl('')).toBe('');
  });

  it('do not open when forged, over, signed for something else, or when the file is gone', async () => {
    const { file_id } = await keepBytes(Buffer.from('sound'), 'a.wav');
    const good = tokenOf(await mediaUrl(file_id));
    expect(openMedia(`${good}x`)).toBeNull();
    expect(openMedia('')).toBeNull();
    expect(openMedia(tokenOf(await mediaUrl(file_id, Date.now() - 6 * HOUR)))).toBeNull();
    expect(openMedia(signedLink('database-backup', HOUR).sign(file_id))).toBeNull();
    expect(openMedia(tokenOf(await mediaUrl('vps-private:../../etc/passwd')))).toBeNull();
    await removeMedia(file_id);
    expect(openMedia(good)).toBeNull();
    expect(mediaPath(file_id)).toBeNull();
    expect(mediaPath('')).toBeNull();
  });

  it('go to the render worker over the private network', () => {
    const before = process.env.SIMULATOR_SERVER_URL;
    delete process.env.SIMULATOR_SERVER_URL;
    expect(internalMediaUrl('vps-private:a.mp4')).toMatch(/^http:\/\/server:2001\/simulator\/media\//);
    process.env.SIMULATOR_SERVER_URL = 'http://staging-server:2001';
    expect(internalMediaUrl('vps-private:a.mp4', 0)).toMatch(/^http:\/\/staging-server:2001\/simulator\/media\//);
    if (before === undefined) delete process.env.SIMULATOR_SERVER_URL;
    else process.env.SIMULATOR_SERVER_URL = before;
  });
});

describe('files', () => {
  it('keeps bytes privately, with their size and checksum', async () => {
    const kept = await keepBytes(Buffer.from('1\n00:00'), 'video.srt');
    expect(kept).toMatchObject({ size_bytes: 7, checksum: sha256('1\n00:00'), file_id: expect.stringMatching(/^vps-private:.+video\.srt$/) });
    expect(path.dirname(kept.path)).toBe(path.resolve(dirs.privateDir));
    expect(fs.readFileSync(kept.path, 'utf8')).toBe('1\n00:00');
  });

  it('collects a file the worker made, checked against what it said, and leaves no spool', async () => {
    fetchFile.mockImplementation(async () => fileResponse('video'));
    const before = spooled();
    const checked = await collectFromWorker('render', '/renders/x/file', 'x.mp4', sha256('video'));
    expect(checked).toMatchObject({ size_bytes: 5, checksum: sha256('video') });
    expect(await collectFromWorker('browser', '/recordings/x/poster', 'x.jpg')).toMatchObject({ size_bytes: 5 });
    expect(fetchFile.mock.calls[0]).toEqual(['render', '/renders/x/file', { timeoutMs: 600_000 }]);
    expect(spooled()).toEqual(before);
  });

  it('removes a copy that is not what the worker made', async () => {
    fetchFile.mockImplementation(async () => fileResponse('vid'));
    const kept = fs.readdirSync(dirs.privateDir);
    const before = spooled();
    expect(await refusal(collectFromWorker('render', '/renders/x/file', 'x.mp4', sha256('video')))).toMatchObject({ code: 'CHECKSUM_MISMATCH' });
    expect(fs.readdirSync(dirs.privateDir)).toEqual(kept);
    expect(spooled()).toEqual(before);
  });

  it('stores several files, or none of them', async () => {
    const before = fs.readdirSync(dirs.privateDir);
    const broken = storeTogether(async (keep) => {
      await keep(keepBytes(Buffer.from('1'), 'one.txt'));
      await keep(keepBytes(Buffer.from('2'), 'two.txt'));
      throw new Error('the third broke');
    });
    await expect(broken).rejects.toThrow('the third broke');
    expect(fs.readdirSync(dirs.privateDir)).toEqual(before);
    const kept = await storeTogether((keep) => keep(keepBytes(Buffer.from('1'), 'one.txt')));
    expect(mediaPath(kept.file_id)).not.toBeNull();
  });

  it('leaves files that are not the simulator’s own alone', async () => {
    fs.writeFileSync(path.join(dirs.publicDir, 'public.mp4'), 'x');
    await removeMedia('vps:public.mp4');
    await removeMedia('');
    expect(fs.existsSync(path.join(dirs.publicDir, 'public.mp4'))).toBe(true);
  });
});
