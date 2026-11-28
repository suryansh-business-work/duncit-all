import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  REEL_EXPORTS_FOLDER,
  deleteExportFile,
  ensureExportsDir,
  exportFilePath,
  exportFileSize,
  exportFileUrl,
  hasRoomFor,
  newExportName,
} from '../../reel.export.store';

const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-store-'));

jest.mock('@modules/platform/upload/buildArtifactStore', () => ({
  artifactsRoot: () => mockRoot,
  servedFileUrl: async (folder: string, name: string) => `https://api.test/app-builds/${folder}/${encodeURIComponent(name)}`,
}));

const GB = 1024 * 1024 * 1024;
const folder = path.join(mockRoot, REEL_EXPORTS_FOLDER);
const statfs = (freeGb: number, totalGb: number) =>
  jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 4096, bavail: (freeGb * GB) / 4096, blocks: (totalGb * GB) / 4096 } as fs.StatsFs);

afterEach(() => jest.restoreAllMocks());
afterAll(() => fs.rmSync(mockRoot, { recursive: true, force: true }));

describe('newExportName', () => {
  it('keeps a readable, safe part of the name behind a random UUID', () => {
    expect(newExportName('../../etc/Jam night (final).mp4', 'mp4')).toMatch(/^[\da-f-]{36}-Jam_night__final_\.mp4$/);
  });

  it('never names two files the same', () => {
    expect(newExportName('reel.mp4', 'mp4')).not.toBe(newExportName('reel.mp4', 'mp4'));
  });

  it('falls back to reel for an empty name and bin for a strange file type', () => {
    expect(newExportName('', '../mp4')).toMatch(/^[\da-f-]{36}-reel\.bin$/);
  });
});

describe('exportFilePath', () => {
  it('resolves a stored name inside the folder', () => {
    expect(exportFilePath('abc.mp4')).toBe(path.join(folder, 'abc.mp4'));
  });

  it('refuses an empty name and one that would escape the folder', () => {
    expect(exportFilePath('')).toBeNull();
    expect(exportFilePath('../outside.mp4')).toBeNull();
    expect(exportFilePath('..')).toBeNull();
  });
});

describe('files on disk', () => {
  it('measures a stored file, and nothing for a missing one, a folder or a bad name', async () => {
    await ensureExportsDir();
    fs.writeFileSync(path.join(folder, 'one.mp4'), '12345');
    fs.mkdirSync(path.join(folder, 'dir.mp4'), { recursive: true });
    await expect(exportFileSize('one.mp4')).resolves.toBe(5);
    await expect(exportFileSize('missing.mp4')).resolves.toBeNull();
    await expect(exportFileSize('dir.mp4')).resolves.toBeNull();
    await expect(exportFileSize('../x')).resolves.toBeNull();
  });

  it('deletes a stored file; a missing one or a bad name is not an error', async () => {
    await ensureExportsDir();
    fs.writeFileSync(path.join(folder, 'two.mp4'), 'x');
    await deleteExportFile('two.mp4');
    expect(fs.existsSync(path.join(folder, 'two.mp4'))).toBe(false);
    await expect(deleteExportFile('two.mp4')).resolves.toBeUndefined();
    await expect(deleteExportFile('../../etc/passwd')).resolves.toBeUndefined();
  });

  it('links a stored file under the served folder', async () => {
    await expect(exportFileUrl('a b.mp4')).resolves.toBe('https://api.test/app-builds/reel-exports/a%20b.mp4');
  });
});

describe('hasRoomFor', () => {
  it('keeps at least 5 GB free on a small disk', async () => {
    statfs(8, 20);
    await expect(hasRoomFor(2 * GB)).resolves.toBe(true);
    await expect(hasRoomFor(4 * GB)).resolves.toBe(false);
  });

  it('keeps at least a tenth free on a large disk', async () => {
    statfs(30, 200);
    await expect(hasRoomFor(9 * GB)).resolves.toBe(true);
    await expect(hasRoomFor(11 * GB)).resolves.toBe(false);
  });

  it('lets the upload through when the disk cannot be measured', async () => {
    jest.spyOn(fs.promises, 'statfs').mockRejectedValue(new Error('ENOSYS'));
    await expect(hasRoomFor(GB)).resolves.toBe(true);
  });
});
