/**
 * Walking Drive for stats and duplicates: every page of every nested folder is
 * read, folders never count as files, the kind filter keeps folders so the
 * walk can go deeper, and the limits stop the walk with truncated set rather
 * than silently.
 */
import { driveRequest } from '../../googleDrive.client';
import { childrenPage, listEverything, walkFolder } from '../../googleDrive.scan';
import { fakeDrive, fileNode, folderNode } from './fakeDrive';

jest.mock('../../googleDrive.client', () => ({ ...jest.requireActual('../../googleDrive.client'), driveRequest: jest.fn() }));

const request = driveRequest as jest.Mock;
const ROOT = 'rootFolder1';
const BIG = { maxFiles: 100_000, maxFolders: 10_000 };

/** ROOT holds 2,500 videos (three Drive pages) and a sub-folder whose own sub-folder holds pictures and a sound file. */
const library = () =>
  fakeDrive({
    [ROOT]: [folderNode('events', 'Events Video'), ...Array.from({ length: 2500 }, (_, i) => fileNode(`v${i}`))],
    events: [folderNode('cake', 'Cake Canvas'), fileNode('e1', 'image/png'), fileNode('e2', 'video/mp4')],
    cake: [fileNode('c1', 'image/jpeg'), fileNode('c2', 'audio/mpeg')],
  });

beforeEach(() => jest.clearAllMocks());

describe('childrenPage', () => {
  it('asks for one folder’s children outside the trash, folders first, across Shared Drives', async () => {
    request.mockResolvedValue({ files: [] });
    await childrenPage('f1', 'id,name', null, '');
    expect(request).toHaveBeenCalledWith('/files', {
      query: { q: "'f1' in parents and trashed = false", fields: 'nextPageToken,files(id,name)', pageSize: '1000', orderBy: 'folder,name_natural', includeItemsFromAllDrives: 'true' },
      what: 'that folder',
    });
  });

  it('keeps folders in a kind search, and passes the page token on', async () => {
    request.mockResolvedValue({ files: [] });
    await childrenPage('f1', 'id', 'VIDEO', 'tok', 50);
    expect(request.mock.calls[0][1].query).toMatchObject({
      q: "'f1' in parents and trashed = false and (mimeType = 'application/vnd.google-apps.folder' or mimeType contains 'video/')",
      pageToken: 'tok',
      pageSize: '50',
    });
  });

  it('asks for folders only with kind FOLDER as it is', async () => {
    request.mockResolvedValue({ files: [] });
    await childrenPage('f1', 'id', 'FOLDER', '');
    expect(request.mock.calls[0][1].query.q).toBe("'f1' in parents and trashed = false");
  });
});

describe('walkFolder', () => {
  it('finds every file in every nested folder and on every page, with its path', async () => {
    const drive = library();
    request.mockImplementation(drive.answer);
    const result = await walkFolder(ROOT, 'id,size', null, BIG);
    expect(result.files).toHaveLength(2504);
    expect(result.folders_scanned).toBe(3);
    expect(result.truncated).toBe(false);
    expect(result.files.find((f) => f.raw.id === 'c2')).toMatchObject({ path: 'Events Video / Cake Canvas', depth: 2 });
    expect(result.files.find((f) => f.raw.id === 'v2499')).toMatchObject({ path: '', depth: 0 });
    // Three pages of ROOT, one each for the sub-folders; name and mimeType added so folders are recognised.
    expect(drive.requests.filter((q) => q.q.startsWith(`'${ROOT}'`)).map((q) => q.pageToken)).toEqual([undefined, '1000', '2000']);
    expect(drive.requests[0].fields).toBe('nextPageToken,files(id,size,mimeType,name)');
  });

  it('counts only the kind asked for, still going through the folders', async () => {
    const drive = library();
    request.mockImplementation(drive.answer);
    const result = await walkFolder(ROOT, 'id,name,mimeType', 'IMAGE', BIG);
    expect(result.files.map((f) => f.raw.id).sort()).toEqual(['c1', 'e1']);
  });

  it('lists the folders themselves with kind FOLDER', async () => {
    const drive = library();
    request.mockImplementation(drive.answer);
    const result = await walkFolder(ROOT, 'id,name,mimeType', 'FOLDER', BIG);
    expect(result.files.map((f) => f.raw.id)).toEqual(['events', 'cake']);
  });

  it('stops at the file limit and says so', async () => {
    const drive = library();
    request.mockImplementation(drive.answer);
    const result = await walkFolder(ROOT, 'id', null, { maxFiles: 1200, maxFolders: 100 });
    expect(result.files).toHaveLength(1200);
    expect(result.truncated).toBe(true);
  });

  it('stops at the folder limit and says so', async () => {
    const drive = library();
    request.mockImplementation(drive.answer);
    const result = await walkFolder(ROOT, 'id', null, { maxFiles: 100_000, maxFolders: 1 });
    expect(result.folders_scanned).toBe(1);
    expect(result.truncated).toBe(true);
  });

  it('skips a folder Drive gave no id, and paths a nameless one as empty', async () => {
    request.mockImplementation(fakeDrive({ [ROOT]: [{ mimeType: 'application/vnd.google-apps.folder' }, { id: 'anon', mimeType: 'application/vnd.google-apps.folder' }], anon: [fileNode('deep')] }).answer);
    const result = await walkFolder(ROOT, 'id', null, BIG);
    expect(result.folders_scanned).toBe(2);
    expect(result.files).toEqual([{ raw: expect.objectContaining({ id: 'deep' }), path: '', depth: 1 }]);
  });

  it('reads a folder page with no files as an empty folder', async () => {
    request.mockResolvedValue({});
    await expect(walkFolder(ROOT, 'id', null, BIG)).resolves.toEqual({ files: [], folders_scanned: 1, truncated: false, incomplete: false });
  });

  it('reads an empty folder as nothing', async () => {
    request.mockImplementation(fakeDrive({}).answer);
    await expect(walkFolder('empty', 'id', null, BIG)).resolves.toEqual({ files: [], folders_scanned: 1, truncated: false, incomplete: false });
  });
});

describe('listEverything', () => {
  it('searches every corpus for files (no folders), following every page', async () => {
    request
      .mockResolvedValueOnce({ files: [fileNode('a'), fileNode('b')], nextPageToken: 'p2' })
      .mockResolvedValueOnce({ files: [fileNode('c')], incompleteSearch: true });
    const result = await listEverything('id', null, null, 100);
    expect(result.files.map((f) => f.raw.id)).toEqual(['a', 'b', 'c']);
    expect(result).toMatchObject({ truncated: false, incomplete: true, folders_scanned: 0 });
    expect(request.mock.calls[0][1].query).toMatchObject({ q: "trashed = false and mimeType != 'application/vnd.google-apps.folder'", corpora: 'allDrives', pageSize: '1000' });
    expect(request.mock.calls[1][1].query.pageToken).toBe('p2');
  });

  it('searches one Shared Drive for one kind', async () => {
    request.mockResolvedValue({ files: [] });
    await listEverything('id', 'AUDIO', 'drive-1', 100);
    expect(request.mock.calls[0][1].query).toMatchObject({ q: "trashed = false and mimeType contains 'audio/'", corpora: 'drive', driveId: 'drive-1' });
  });

  it('reads a page with no files as an empty page', async () => {
    request.mockResolvedValue({});
    await expect(listEverything('id', null, null, 100)).resolves.toMatchObject({ files: [], truncated: false, incomplete: false });
  });

  it('stops at the limit and says so', async () => {
    request.mockResolvedValue({ files: [fileNode('a'), fileNode('b'), fileNode('c')], nextPageToken: 'more' });
    const result = await listEverything('id', null, null, 2);
    expect(result.files).toHaveLength(2);
    expect(result.truncated).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
