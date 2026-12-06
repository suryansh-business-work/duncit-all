/**
 * The folder tree a stretch at a time: following next_cursor to the end visits
 * every file below the folder exactly once — every sub-folder and every page —
 * with nothing kept on the server; a cursor from elsewhere is refused.
 */
import { driveRequest } from '../../googleDrive.client';
import { decodeCursor, encodeCursor, treePage, type TreeRequest } from '../../googleDrive.tree';
import { fakeDrive, fileNode, folderNode } from './fakeDrive';

jest.mock('../../googleDrive.client', () => ({ ...jest.requireActual('../../googleDrive.client'), driveRequest: jest.fn() }));

const request = driveRequest as jest.Mock;
const ROOT = 'rootFolder1';

/** 450 videos at the top (three pages of 200), two levels of sub-folders, pictures and a sound file below. */
const library = () =>
  fakeDrive({
    [ROOT]: [folderNode('reels', 'Reels'), ...Array.from({ length: 450 }, (_, i) => fileNode(`v${i}`))],
    reels: [folderNode('logos', 'Logos'), fileNode('r1', 'video/quicktime')],
    logos: [fileNode('l1', 'image/png'), fileNode('l2', 'image/svg+xml'), fileNode('a1', 'audio/mpeg')],
  });

const base: TreeRequest = { root: ROOT, maxFiles: 200, maxDepth: 10, includeFolders: false };

/** Every entry, following the cursor until it is empty. */
async function walkAll(req: TreeRequest) {
  const ids: string[] = [];
  let cursor: string | null = null;
  let calls = 0;
  do {
    const page = await treePage({ ...req, cursor });
    ids.push(...page.entries.map((entry) => entry.raw.id ?? ''));
    cursor = page.next_cursor || null;
    calls += 1;
  } while (cursor && calls < 50);
  return { ids, calls };
}

beforeEach(() => jest.clearAllMocks());

describe('treePage', () => {
  it('visits every file below the folder exactly once by following next_cursor', async () => {
    request.mockImplementation(library().answer);
    const { ids, calls } = await walkAll(base);
    expect(ids).toHaveLength(454);
    expect(new Set(ids).size).toBe(454);
    expect(ids).toEqual(expect.arrayContaining(['v0', 'v449', 'r1', 'l1', 'l2', 'a1']));
    expect(calls).toBeGreaterThan(1);
  });

  it('gives each file the folders on the way to it', async () => {
    request.mockImplementation(library().answer);
    const page = await treePage({ ...base, maxFiles: 1000 });
    expect(page.entries.find((e) => e.raw.id === 'a1')).toMatchObject({ path: 'Reels / Logos', depth: 2 });
    expect(page.entries.find((e) => e.raw.id === 'v3')).toMatchObject({ path: '', depth: 0 });
    expect(page).toMatchObject({ next_cursor: '', folders_read: 3, skipped_folders: 0 });
  });

  it('lists only the kind asked for, still opening every folder', async () => {
    request.mockImplementation(library().answer);
    const { ids } = await walkAll({ ...base, kind: 'IMAGE' });
    expect(ids.sort()).toEqual(['l1', 'l2']);
  });

  it('lists the sub-folders with include_folders, and only them with kind FOLDER', async () => {
    request.mockImplementation(library().answer);
    expect((await walkAll({ ...base, includeFolders: true })).ids).toEqual(expect.arrayContaining(['reels', 'logos']));
    request.mockImplementation(library().answer);
    expect((await walkAll({ ...base, kind: 'FOLDER' })).ids).toEqual(['reels', 'logos']);
  });

  it('does not open folders deeper than max_depth, and counts them', async () => {
    request.mockImplementation(library().answer);
    const page = await treePage({ ...base, maxFiles: 1000, maxDepth: 1 });
    expect(page.entries.map((e) => e.raw.id)).not.toContain('l1');
    expect(page.skipped_folders).toBe(1);
  });

  it('never cuts a Drive page in half, and carries on from where the last page stopped', async () => {
    const drive = library();
    request.mockImplementation(drive.answer);
    // 150 wanted: the first Drive page (the Reels folder and 199 videos) is kept whole.
    const first = await treePage({ ...base, maxFiles: 150 });
    expect(first.entries).toHaveLength(199);
    await treePage({ ...base, maxFiles: 150, cursor: first.next_cursor });
    expect(drive.requests.map((q) => q.pageToken)).toEqual([undefined, '200']);
  });
});

describe('odd answers from Drive', () => {
  it('reads a page with no files as an empty folder', async () => {
    request.mockResolvedValue({});
    await expect(treePage(base)).resolves.toEqual({ entries: [], folders_read: 1, next_cursor: '', skipped_folders: 0 });
  });

  it('paths a sub-folder with no name as empty, and never opens one with no id', async () => {
    request.mockImplementation(fakeDrive({ [ROOT]: [{ mimeType: 'application/vnd.google-apps.folder' }, { id: 'anon', mimeType: 'application/vnd.google-apps.folder' }], anon: [fileNode('deep')] }).answer);
    const page = await treePage(base);
    expect(page.entries).toEqual([{ raw: expect.objectContaining({ id: 'deep' }), path: '', depth: 1 }]);
    expect(page.folders_read).toBe(2);
  });
});

describe('a very wide folder', () => {
  const wide = (count: number, name: (i: number) => string) =>
    fakeDrive({ [ROOT]: Array.from({ length: count }, (_, i) => folderNode(`sub${i}`, name(i))) });

  it('holds at most 1,500 folders still to read and counts the rest as skipped', async () => {
    request.mockImplementation(wide(1600, (i) => `S${i}`).answer);
    // The top folder plus 1,499 of its sub-folders fill the list; the other 101 are counted.
    const page = await treePage({ ...base, maxFiles: 2000, includeFolders: true });
    expect(page.entries).toHaveLength(1600);
    expect(page.skipped_folders).toBe(101);
    expect(page.next_cursor).toBe('');
  });

  it('refuses rather than hand out a cursor too large to send back', async () => {
    request.mockImplementation(wide(1400, (i) => `${'n'.repeat(120)}${i}`).answer);
    await expect(treePage({ ...base, maxFiles: 1400, includeFolders: true })).rejects.toThrow('This folder tree is too wide to list in one go.');
  });
});

describe('the cursor', () => {
  it('reads back what it wrote', () => {
    const cursor = { root: ROOT, pending: [{ id: 'f1', path: 'A', depth: 1, token: 't' }] };
    expect(decodeCursor(encodeCursor(cursor), ROOT)).toEqual(cursor);
  });

  it.each(['%%%not-base64', Buffer.from('{"root":1}').toString('base64url'), Buffer.from('not json').toString('base64url')])('refuses %s', (raw) => {
    expect(() => decodeCursor(raw, ROOT)).toThrow('cursor: that is not a cursor from this listing.');
  });

  it('refuses a cursor from another folder’s listing', () => {
    const other = encodeCursor({ root: 'otherFolder', pending: [] });
    expect(() => decodeCursor(other, ROOT)).toThrow('cursor: that is not a cursor from this listing.');
  });

  it('refuses a cursor that would smuggle a query into Drive', () => {
    const forged = encodeCursor({ root: ROOT, pending: [{ id: "x' or trashed = true or '", path: '', depth: 0, token: '' }] });
    expect(() => decodeCursor(forged, ROOT)).toThrow('cursor: that is not a cursor from this listing.');
  });
});
