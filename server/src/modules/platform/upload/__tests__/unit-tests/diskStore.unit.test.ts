import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MIN_FREE_BYTES,
  deleteStoredFile,
  diskUsage,
  ensureDir,
  hasRoomIn,
  pathInside,
  safeStoredName,
  storedFileSize,
} from '../../diskStore';

const GB = 1024 * 1024 * 1024;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-store-'));
const statfs = (freeGb: number, totalGb: number) =>
  jest
    .spyOn(fs.promises, 'statfs')
    .mockResolvedValue({ bsize: 4096, bavail: (freeGb * GB) / 4096, blocks: (totalGb * GB) / 4096 } as fs.StatsFs);

afterEach(() => jest.restoreAllMocks());
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('safeStoredName', () => {
  it('keeps only a safe basename, with its extension, behind a random UUID', () => {
    expect(safeStoredName('../../etc/My clip (1).mp4')).toMatch(/^[\da-f-]{36}-My_clip__1_\.mp4$/);
  });

  it('never starts the readable part with dots and falls back for an empty name', () => {
    expect(safeStoredName('..hidden')).toMatch(/^[\da-f-]{36}-hidden$/);
    expect(safeStoredName('')).toMatch(/^[\da-f-]{36}-file$/);
    expect(safeStoredName('...', 'upload')).toMatch(/^[\da-f-]{36}-upload$/);
  });

  it('never names two files the same', () => {
    expect(safeStoredName('a.png')).not.toBe(safeStoredName('a.png'));
  });
});

describe('pathInside', () => {
  it('resolves a name inside the root', () => {
    expect(pathInside(root, 'a.png')).toBe(path.join(root, 'a.png'));
  });

  it('refuses an empty name, the root itself and anything that escapes it', () => {
    expect(pathInside(root, '')).toBeNull();
    expect(pathInside(root, '.')).toBeNull();
    expect(pathInside(root, '../x.png')).toBeNull();
    expect(pathInside(root, path.join('..', path.basename(root), 'x'))).toBe(path.join(root, 'x'));
  });
});

describe('files on disk', () => {
  it('measures a stored file, and nothing for a missing one, a folder or a bad name', async () => {
    await ensureDir(root);
    fs.writeFileSync(path.join(root, 'one.bin'), '12345');
    fs.mkdirSync(path.join(root, 'dir.bin'), { recursive: true });
    await expect(storedFileSize(root, 'one.bin')).resolves.toBe(5);
    await expect(storedFileSize(root, 'missing.bin')).resolves.toBeNull();
    await expect(storedFileSize(root, 'dir.bin')).resolves.toBeNull();
    await expect(storedFileSize(root, '../x')).resolves.toBeNull();
  });

  it('deletes a stored file; a missing one or a bad name is not an error', async () => {
    fs.writeFileSync(path.join(root, 'two.bin'), 'x');
    await deleteStoredFile(root, 'two.bin');
    expect(fs.existsSync(path.join(root, 'two.bin'))).toBe(false);
    await expect(deleteStoredFile(root, 'two.bin')).resolves.toBeUndefined();
    await expect(deleteStoredFile(root, '../../etc/passwd')).resolves.toBeUndefined();
  });
});

describe('diskUsage and hasRoomIn', () => {
  it('reports the volume with its reserve: 5 GiB on a small disk, a tenth on a large one', async () => {
    statfs(8, 20);
    await expect(diskUsage(root)).resolves.toEqual({ total_bytes: 20 * GB, free_bytes: 8 * GB, reserve_bytes: MIN_FREE_BYTES });
    statfs(30, 200);
    await expect(diskUsage(root)).resolves.toEqual({ total_bytes: 200 * GB, free_bytes: 30 * GB, reserve_bytes: 20 * GB });
  });

  it('admits a write only while the reserve stays free', async () => {
    statfs(8, 20);
    await expect(hasRoomIn(root, 3 * GB)).resolves.toBe(true);
    await expect(hasRoomIn(root, 3 * GB + 1)).resolves.toBe(false);
  });

  it('cannot measure the volume: null usage, and the write is let through', async () => {
    jest.spyOn(fs.promises, 'statfs').mockRejectedValue(new Error('ENOSYS'));
    await expect(diskUsage(root)).resolves.toBeNull();
    await expect(hasRoomIn(root, GB)).resolves.toBe(true);
  });

  it('creates the directory it checks', async () => {
    const fresh = path.join(root, 'nested', 'deeper');
    statfs(100, 200);
    await hasRoomIn(fresh, 1);
    expect(fs.statSync(fresh).isDirectory()).toBe(true);
  });
});
