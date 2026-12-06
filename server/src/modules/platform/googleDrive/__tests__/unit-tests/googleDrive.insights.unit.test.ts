/**
 * What is in the Drive: counts and bytes per kind (folders are not files),
 * byte-identical files grouped by MD5 and size with the biggest waste first,
 * and the identity's storage as Google reports it.
 */
import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { driveRequest } from '../../googleDrive.client';
import type { DriveFile } from '../../googleDrive.files';
import { about, duplicates, groupDuplicates, mediaStats, tally } from '../../googleDrive.insights';
import { listEverything, walkFolder } from '../../googleDrive.scan';
import { fileNode } from './fakeDrive';

jest.mock('@modules/ai/reel/reel.media', () => ({ reelMediaLinks: jest.fn() }));
jest.mock('../../googleDrive.client', () => ({ ...jest.requireActual('../../googleDrive.client'), driveRequest: jest.fn() }));
jest.mock('../../googleDrive.scan', () => ({ walkFolder: jest.fn(), listEverything: jest.fn() }));

const scanned = (...raws: ReturnType<typeof fileNode>[]) => ({ files: raws.map((raw) => ({ raw, path: '', depth: 0 })), folders_scanned: 4, truncated: false, incomplete: false });
const file = (id: string, md5: string, size: number) => ({ id, md5_checksum: md5, size_bytes: size }) as DriveFile;

beforeEach(() => {
  jest.clearAllMocks();
  (reelMediaLinks as jest.Mock).mockResolvedValue({ media: (id: string) => `m/${id}`, thumbnail: (id: string) => `t/${id}` });
});

describe('tally', () => {
  it('counts files and bytes per kind in Drive’s kind order, leaving empty kinds out', () => {
    const stats = tally(scanned(fileNode('a', 'video/mp4', 100), fileNode('b', 'video/quicktime', 50), fileNode('c', 'image/png', 5), fileNode('d', 'application/zip', 1)));
    expect(stats).toMatchObject({
      files: 4,
      total_bytes: 156,
      folders_scanned: 4,
      truncated: false,
      incomplete: false,
      by_kind: [
        { kind: 'VIDEO', count: 2, bytes: 150 },
        { kind: 'IMAGE', count: 1, bytes: 5 },
        { kind: 'OTHER', count: 1, bytes: 1 },
      ],
    });
    expect(Number.isNaN(Date.parse(stats.scanned_at))).toBe(false);
  });

  it('reads a file with no size as 0 bytes, and nothing as nothing', () => {
    expect(tally(scanned({ id: 'x', mimeType: 'audio/mpeg' })).by_kind).toEqual([{ kind: 'AUDIO', count: 1, bytes: 0 }]);
    expect(tally(scanned({ id: 'y' })).by_kind).toEqual([{ kind: 'OTHER', count: 1, bytes: 0 }]);
    expect(tally(scanned())).toMatchObject({ files: 0, total_bytes: 0, by_kind: [] });
  });
});

describe('mediaStats', () => {
  it('walks a folder tree when a folder is given', async () => {
    (walkFolder as jest.Mock).mockResolvedValue(scanned(fileNode('a')));
    await expect(mediaStats({ folderId: 'f1', kind: 'VIDEO' })).resolves.toMatchObject({ files: 1 });
    expect(walkFolder).toHaveBeenCalledWith('f1', 'id,mimeType,size', 'VIDEO', { maxFiles: 25_000, maxFolders: 2_000 });
  });

  it('searches everything, or one Shared Drive, otherwise', async () => {
    (listEverything as jest.Mock).mockResolvedValue({ ...scanned(), truncated: true, incomplete: true });
    await expect(mediaStats({ sharedDriveId: 'd1' })).resolves.toMatchObject({ truncated: true, incomplete: true });
    expect(listEverything).toHaveBeenCalledWith('id,mimeType,size', undefined, 'd1', 25_000);
  });
});

describe('groupDuplicates', () => {
  it('groups files with the same MD5 and size, biggest waste first, and adds up the waste', () => {
    const result = groupDuplicates([file('a', 'm1', 10), file('b', 'm1', 10), file('c', 'm1', 10), file('d', 'm2', 100), file('e', 'm2', 100), file('f', 'm3', 5)], 50);
    expect(result.groups.map((g) => [g.md5_checksum, g.count, g.wasted_bytes])).toEqual([
      ['m2', 2, 100],
      ['m1', 3, 20],
    ]);
    expect(result).toMatchObject({ total_groups: 2, wasted_bytes: 120 });
  });

  it('never groups files without an MD5 (folders, Google Docs), or the same MD5 with a different size', () => {
    expect(groupDuplicates([file('a', '', 1), file('b', '', 1), file('c', 'm', 1), file('d', 'm', 2)], 50).groups).toEqual([]);
  });

  it('puts the larger group first when the waste is equal', () => {
    const result = groupDuplicates([file('a', 'x', 10), file('b', 'x', 10), file('c', 'y', 5), file('d', 'y', 5), file('e', 'y', 5)], 50);
    // x: 2 × 10 wastes 10; y: 3 × 5 wastes 10 too, in more copies.
    expect(result.groups.map((g) => g.md5_checksum)).toEqual(['y', 'x']);
    expect(groupDuplicates([file('a', 'p', 4), file('b', 'p', 4), file('c', 'q', 2), file('d', 'q', 2), file('e', 'q', 2)], 50).groups.map((g) => g.md5_checksum)).toEqual(['q', 'p']);
  });

  it('cuts the list at max_groups but counts every group and all the waste', () => {
    const result = groupDuplicates([file('a', 'x', 10), file('b', 'x', 10), file('c', 'y', 5), file('d', 'y', 5)], 1);
    expect(result.groups).toHaveLength(1);
    expect(result).toMatchObject({ total_groups: 2, wasted_bytes: 15 });
  });
});

describe('duplicates', () => {
  it('reads the files with their full facts and reports the scan', async () => {
    (walkFolder as jest.Mock).mockResolvedValue({ ...scanned(fileNode('a', 'video/mp4', 9, 'same'), fileNode('b', 'video/mp4', 9, 'same')), truncated: true });
    const result = await duplicates({ folderId: 'f1' }, 10);
    expect(result).toMatchObject({ files_scanned: 2, truncated: true, incomplete: false, total_groups: 1, wasted_bytes: 9 });
    expect(result.groups[0].files.map((f) => f.download_url)).toEqual(['m/a', 'm/b']);
    expect((walkFolder as jest.Mock).mock.calls[0][1]).toContain('md5Checksum');
  });
});

describe('about', () => {
  it('reads who the identity is and its storage, as numbers', async () => {
    (driveRequest as jest.Mock).mockResolvedValue({ user: { emailAddress: 'admin@duncit.test', displayName: 'Admin' }, storageQuota: { limit: '1000', usage: '600', usageInDrive: '500', usageInDriveTrash: '100' } });
    await expect(about()).resolves.toEqual({ email: 'admin@duncit.test', display_name: 'Admin', limit_bytes: 1000, usage_bytes: 600, drive_bytes: 500, trash_bytes: 100 });
    expect((driveRequest as jest.Mock).mock.calls[0]).toEqual(['/about', expect.objectContaining({ allDrives: false })]);
  });

  it('reads a storage with no limit, or an empty answer, as zeros', async () => {
    (driveRequest as jest.Mock).mockResolvedValue({});
    await expect(about()).resolves.toEqual({ email: '', display_name: '', limit_bytes: 0, usage_bytes: 0, drive_bytes: 0, trash_bytes: 0 });
  });
});
