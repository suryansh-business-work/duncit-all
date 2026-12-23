/**
 * Build retention against a real database and a real folder: old builds lose
 * their files but keep their rows, the newest builds and everything in flight
 * keep theirs, and only day-old top-level artifacts nobody names go as orphans.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mockStore = { dir: '' };
jest.mock('@modules/platform/upload/buildArtifactStore', () => ({
  artifactsRoot: () => mockStore.dir,
  deleteArtifact: jest.fn(async (name: string) => {
    await require('node:fs')
      .promises.unlink(require('node:path').join(mockStore.dir, name))
      .catch(() => undefined);
  }),
}));
jest.mock('@modules/platform/uploadedFile/uploadedFile.recorder', () => ({ recordDeletedFiles: jest.fn() }));

import { recordDeletedFiles } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { AppBuildModel } from '../../appBuild.model';
import { ORPHAN_MIN_AGE_MS, PRUNED_NOTE, pruneOldBuilds } from '../../appBuild.retention';

const recorded = recordDeletedFiles as jest.Mock;
const DAY_AGO = new Date(Date.now() - ORPHAN_MIN_AGE_MS - 60_000);

let seq = 0;
const file = (name: string, mtime?: Date) => {
  const target = path.join(mockStore.dir, name);
  fs.writeFileSync(target, 'x');
  if (mtime) fs.utimesSync(target, mtime, mtime);
  return name;
};
const exists = (name: string) => fs.existsSync(path.join(mockStore.dir, name));

const android = (status = 'SUCCESS', over: Record<string, unknown> = {}) => {
  seq += 1;
  const apk = file(`b${seq}.apk`);
  const aab = file(`b${seq}.aab`);
  return AppBuildModel.create({
    build_no: `DUN-BLD-${String(seq).padStart(6, '0')}`,
    platform: 'ANDROID',
    status,
    artifacts: [
      { kind: 'APK', name: apk, url: `https://x/${apk}`, file_id: apk },
      { kind: 'AAB', name: aab, url: `https://x/${aab}`, file_id: aab },
    ],
    artifact_url: `https://x/${apk}`,
    artifact_file_id: apk,
    ...over,
  });
};

beforeEach(() => {
  seq = 0;
  recorded.mockClear();
  mockStore.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-builds-'));
});

afterEach(() => {
  fs.rmSync(mockStore.dir, { recursive: true, force: true });
});

describe('pruneOldBuilds', () => {
  it('removes the files of old builds, keeps their rows with the reason, and leaves the newest and running builds alone', async () => {
    const oldest = await android();
    const failed = await android('FAILED');
    const kept = [await android(), await android()];
    const running = await android('RUNNING');

    await expect(pruneOldBuilds()).resolves.toEqual({ builds: 2, files: 4, orphans: 0 });

    const pruned = await AppBuildModel.findById(oldest.id).lean();
    expect(pruned).toMatchObject({ artifact_url: '', artifact_file_id: '', artifact_error: PRUNED_NOTE });
    expect(pruned?.artifacts.map((a) => [a.url, a.file_id, a.error])).toEqual([
      ['', '', PRUNED_NOTE],
      ['', '', PRUNED_NOTE],
    ]);
    expect(['b1.apk', 'b1.aab', 'b2.apk', 'b2.aab'].some(exists)).toBe(false);
    expect(['b3.apk', 'b3.aab', 'b4.apk', 'b4.aab', 'b5.apk', 'b5.aab'].every(exists)).toBe(true);
    expect(await AppBuildModel.countDocuments()).toBe(5);
    expect((await AppBuildModel.findById(failed.id).lean())?.artifact_error).toBe(PRUNED_NOTE);
    expect((await AppBuildModel.findById(kept[0].id).lean())?.artifact_file_id).toBe('b3.apk');
    expect((await AppBuildModel.findById(running.id).lean())?.artifact_file_id).toBe('b5.apk');
    expect(recorded).toHaveBeenCalledWith({
      store: 'VPS',
      fileIds: ['app-builds/b1.apk', 'app-builds/b1.aab', 'app-builds/b2.apk', 'app-builds/b2.aab'],
      reason: 'Build retention',
    });
  });

  it('keeps an artifact error it already had, and marks a build whose files were removed by hand', async () => {
    seq = 0;
    const handPruned = await AppBuildModel.create({
      build_no: 'DUN-BLD-000001',
      platform: 'IOS',
      status: 'SUCCESS',
      artifacts: [{ kind: 'IPA', name: 'gone.ipa', url: '', file_id: 'gone.ipa', error: 'Upload failed' }],
    });
    seq = 1;
    await android('SUCCESS', { platform: 'IOS' });
    await android('SUCCESS', { platform: 'IOS' });

    await expect(pruneOldBuilds()).resolves.toEqual({ builds: 1, files: 1, orphans: 0 });
    const row = await AppBuildModel.findById(handPruned.id).lean();
    expect(row?.artifacts[0]).toMatchObject({ file_id: '', error: 'Upload failed' });
    expect(row?.artifact_error).toBe(PRUNED_NOTE);
  });

  it('prunes a row stored before builds had several artifacts or store pushes', async () => {
    const legacy = file('legacy.apk');
    await AppBuildModel.collection.insertOne({ build_no: 'DUN-BLD-000001', platform: 'ANDROID', status: 'SUCCESS', artifact_file_id: legacy });
    seq = 1;
    await android();
    await android();

    await expect(pruneOldBuilds()).resolves.toEqual({ builds: 1, files: 1, orphans: 0 });
    expect(exists(legacy)).toBe(false);
    const row = await AppBuildModel.collection.findOne({ build_no: 'DUN-BLD-000001' });
    expect(row).toMatchObject({ artifacts: [], artifact_file_id: '', artifact_error: PRUNED_NOTE });
  });

  it('removes only day-old top-level artifact files that no row names, and is a no-op when run again', async () => {
    await android();
    const orphan = file('lost.ipa', DAY_AGO);
    const fresh = file('uploading.apk');
    const notes = file('readme.txt', DAY_AGO);
    fs.mkdirSync(path.join(mockStore.dir, 'reel-exports'));
    const reel = path.join('reel-exports', 'cut.apk');
    fs.writeFileSync(path.join(mockStore.dir, reel), 'x');

    await expect(pruneOldBuilds()).resolves.toEqual({ builds: 0, files: 0, orphans: 1 });
    expect(exists(orphan)).toBe(false);
    expect([fresh, notes, reel, 'b1.apk', 'b1.aab'].every(exists)).toBe(true);
    expect(recorded).toHaveBeenCalledWith(expect.objectContaining({ fileIds: ['app-builds/lost.ipa'] }));

    recorded.mockClear();
    await expect(pruneOldBuilds()).resolves.toEqual({ builds: 0, files: 0, orphans: 0 });
    expect(recorded).not.toHaveBeenCalled();
  });

  it('treats a missing store as empty, and fails loudly when the store path is not a folder', async () => {
    fs.rmSync(mockStore.dir, { recursive: true, force: true });
    await expect(pruneOldBuilds()).resolves.toEqual({ builds: 0, files: 0, orphans: 0 });

    fs.mkdirSync(path.dirname(mockStore.dir), { recursive: true });
    fs.writeFileSync(mockStore.dir, 'not a folder');
    await expect(pruneOldBuilds()).rejects.toMatchObject({ code: 'ENOTDIR' });
    fs.rmSync(mockStore.dir, { force: true });
    fs.mkdirSync(mockStore.dir);
  });
});
