import { logs } from '@observability/log';
import { driveAccountEmail, driveIdentity } from '@modules/ai/reel/reel.drive';
import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { googleDriveAccounts } from '../../googleDrive.accounts';
import { driveDelete, driveRequest } from '../../googleDrive.client';
import { diagnostics } from '../../googleDrive.diagnostics';
import { importToMediaLibrary } from '../../googleDrive.import';
import { about, duplicates, mediaStats } from '../../googleDrive.insights';
import { googleDriveService as drive } from '../../googleDrive.service';
import { uploadFromUrl } from '../../googleDrive.transfer';
import { treePage } from '../../googleDrive.tree';

jest.mock('@modules/ai/reel/reel.drive', () => ({
  ...jest.requireActual('@modules/ai/reel/reel.drive'),
  driveAccountEmail: jest.fn(),
  driveIdentity: jest.fn(),
}));
jest.mock('../../googleDrive.accounts', () => ({ googleDriveAccounts: { list: jest.fn(), oauthSetup: jest.fn() } }));
jest.mock('../../googleDrive.diagnostics', () => ({ diagnostics: jest.fn() }));
jest.mock('../../googleDrive.import', () => ({ importToMediaLibrary: jest.fn() }));
jest.mock('../../googleDrive.insights', () => ({ about: jest.fn(), duplicates: jest.fn(), mediaStats: jest.fn() }));
jest.mock('../../googleDrive.transfer', () => ({ uploadFromUrl: jest.fn() }));
jest.mock('../../googleDrive.tree', () => ({ treePage: jest.fn() }));
jest.mock('@modules/ai/reel/reel.media', () => ({ reelMediaLinks: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn() } } }));
jest.mock('../../googleDrive.client', () => ({
  ...jest.requireActual('../../googleDrive.client'),
  driveRequest: jest.fn(),
  driveDelete: jest.fn(),
}));

/** A Validation failed refusal whose field errors include this message. */
const invalidWith = (message: string) => ({ extensions: { code: 'BAD_USER_INPUT', errors: expect.arrayContaining([expect.stringContaining(message)]) } });
const mockRequest = driveRequest as jest.Mock;
const mockDelete = driveDelete as jest.Mock;
const mockEmail = driveAccountEmail as jest.Mock;
const mockIdentity = driveIdentity as jest.Mock;
const mockAccounts = googleDriveAccounts as unknown as { list: jest.Mock; oauthSetup: jest.Mock };
const mockLinks = reelMediaLinks as jest.Mock;
const mockLog = logs.server.info as jest.Mock;

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FILE = '1FileFileFileFile';
const FOLDER = '1FolderFolderFold';
const OTHER = '1OtherOtherOtherO';
const ACTOR = 'user-1';

const folder = (id = FOLDER) => ({ id, name: 'Shoot', mimeType: FOLDER_MIME });
const video = (extra: object = {}) => ({ id: FILE, name: 'clip.mp4', mimeType: 'video/mp4', ...extra });

/** The n-th Drive call: [path, request]. */
const sent = (index: number) => mockRequest.mock.calls[index] as [string, Record<string, any>];

beforeEach(() => {
  jest.clearAllMocks();
  mockLinks.mockResolvedValue({ media: (id: string) => `https://server.test/m/${id}`, thumbnail: jest.fn() });
});

describe('status', () => {
  const SA = 'duncit@x.iam.gserviceaccount.com';
  beforeEach(() => {
    mockAccounts.list.mockResolvedValue([]);
    mockAccounts.oauthSetup.mockResolvedValue({ configured: true, redirect_uri: 'https://server.test/gmail/oauth/callback' });
  });

  it('is connected as the service account, keeping the address files are shared with', async () => {
    mockEmail.mockResolvedValue(SA);
    mockIdentity.mockResolvedValue({ source: 'SERVICE_ACCOUNT', email: SA });
    await expect(drive.status()).resolves.toEqual({
      configured: true,
      service_account_email: SA,
      source: 'SERVICE_ACCOUNT',
      account_email: SA,
      accounts: 0,
      oauth_configured: true,
      redirect_uri: 'https://server.test/gmail/oauth/callback',
    });
  });

  it('is connected as the default Google account, and counts the accounts', async () => {
    mockEmail.mockResolvedValue(SA);
    mockIdentity.mockResolvedValue({ source: 'OAUTH', email: 'admin@duncit.test' });
    mockAccounts.list.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
    await expect(drive.status()).resolves.toMatchObject({ configured: true, source: 'OAUTH', account_email: 'admin@duncit.test', service_account_email: SA, accounts: 2 });
  });

  it('is not connected while there is neither an account nor a key', async () => {
    mockEmail.mockResolvedValue('');
    mockIdentity.mockResolvedValue({ source: 'SERVICE_ACCOUNT', email: '' });
    mockAccounts.oauthSetup.mockResolvedValue({ configured: false, redirect_uri: 'https://server.test/gmail/oauth/callback' });
    await expect(drive.status()).resolves.toMatchObject({ configured: false, service_account_email: '', account_email: '', oauth_configured: false });
  });
});

describe('search', () => {
  it('with no filters lists the newest files outside the trash, everywhere the account can see', async () => {
    mockRequest.mockResolvedValue({ files: [video()], nextPageToken: 'next', incompleteSearch: true });
    const result = await drive.search(null);
    const [path, request] = sent(0);
    expect(path).toBe('/files');
    expect(request.what).toBe('that search');
    expect(request.query).toMatchObject({
      q: 'trashed = false',
      pageSize: '50',
      corpora: 'allDrives',
      includeItemsFromAllDrives: 'true',
      orderBy: 'folder,modifiedTime desc',
    });
    expect(request.query.fields).toMatch(/^nextPageToken,incompleteSearch,files\(id,name,mimeType/);
    expect(request.query.pageToken).toBeUndefined();
    expect(result).toMatchObject({ next_page_token: 'next', incomplete: true });
    expect(result.files).toEqual([expect.objectContaining({ id: FILE, kind: 'VIDEO', download_url: `https://server.test/m/${FILE}` })]);
  });

  it('joins every filter given, escapes words and sorts a text search by relevance', async () => {
    mockRequest.mockResolvedValue({});
    const result = await drive.search({
      text: "Sam's",
      name: 'final',
      kind: 'VIDEO',
      folder: `https://drive.google.com/drive/folders/${FOLDER}`,
      starred: false,
      in_trash: true,
      modified_after: '2026-12-01T05:30:00+05:30',
      shared_drive_id: 'drive9',
      page_size: 10,
      page_token: 'tok',
    });
    const [, request] = sent(0);
    expect(request.query.q).toBe(
      [
        'trashed = true',
        "fullText contains 'Sam\\'s'",
        "name contains 'final'",
        "mimeType contains 'video/'",
        `'${FOLDER}' in parents`,
        'starred = false',
        "modifiedTime > '2026-12-01T00:00:00.000Z'",
      ].join(' and ')
    );
    expect(request.query).toMatchObject({ corpora: 'drive', driveId: 'drive9', pageSize: '10', pageToken: 'tok' });
    expect(request.query.orderBy).toBeUndefined();
    expect(request.what).toBe('that folder');
    expect(result).toEqual({ files: [], next_page_token: '', incomplete: false });
  });

  it('lists a folder folders first, then by name', async () => {
    mockRequest.mockResolvedValue({ files: [] });
    await drive.search({ folder: FOLDER, starred: true });
    expect(sent(0)[1].query.orderBy).toBe('folder,name_natural');
    expect(sent(0)[1].query.q).toBe(`trashed = false and '${FOLDER}' in parents and starred = true`);
  });

  it.each([
    [{ kind: 'OTHER' }, 'kind OTHER cannot be searched for'],
    [{ page_size: 500 }, 'page_size'],
    [{ page_size: 0 }, 'page_size'],
    [{ modified_after: 'yesterday' }, 'modified_after must be an ISO 8601 date and time.'],
    [{ text: 'x'.repeat(201) }, 'text'],
  ])('refuses %j before asking Google', async (input, message) => {
    await expect(drive.search(input)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', errors: [expect.stringContaining(message)] },
    });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('refuses a folder that is not a Drive link', async () => {
    await expect(drive.search({ folder: 'my holiday folder' })).rejects.toThrow('folder: that is not a Google Drive link or id.');
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('file', () => {
  it('reads one file from a pasted link', async () => {
    mockRequest.mockResolvedValue(video());
    await expect(drive.file(`https://drive.google.com/file/d/${FILE}/view`)).resolves.toMatchObject({ id: FILE });
    expect(sent(0)[0]).toBe(`/files/${FILE}`);
    expect(sent(0)[1].query.fields).toContain('capabilities(');
  });

  it.each(['', '   ', 'nope'])('refuses %j', async (ref) => {
    await expect(drive.file(ref)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('permissions and Shared Drives', () => {
  it('lists who a file is shared with, upper-cased like the rest of the API', async () => {
    mockRequest.mockResolvedValue({
      permissions: [
        { id: 'p1', type: 'user', role: 'owner', emailAddress: 'a@duncit.com', displayName: 'A' },
        { id: 'anyoneWithLink', type: 'anyone', role: 'reader' },
        {},
      ],
    });
    await expect(drive.permissions(FILE)).resolves.toEqual([
      { id: 'p1', type: 'USER', role: 'OWNER', email: 'a@duncit.com', domain: '', display_name: 'A' },
      { id: 'anyoneWithLink', type: 'ANYONE', role: 'READER', email: '', domain: '', display_name: '' },
      { id: '', type: '', role: '', email: '', domain: '', display_name: '' },
    ]);
    expect(sent(0)[0]).toBe(`/files/${FILE}/permissions`);
  });

  it('lists nobody when Drive answers with no list', async () => {
    mockRequest.mockResolvedValue({});
    await expect(drive.permissions(FILE)).resolves.toEqual([]);
  });

  it('lists the Shared Drives without the files-only flag', async () => {
    mockRequest.mockResolvedValueOnce({ drives: [{ id: 'd1', name: 'Footage' }, {}] }).mockResolvedValueOnce({});
    await expect(drive.sharedDrives()).resolves.toEqual([
      { id: 'd1', name: 'Footage' },
      { id: '', name: '' },
    ]);
    expect(sent(0)).toEqual(['/drives', expect.objectContaining({ allDrives: false })]);
    await expect(drive.sharedDrives()).resolves.toEqual([]);
  });

  it('follows every page of Shared Drives, not only the first hundred', async () => {
    mockRequest
      .mockResolvedValueOnce({ drives: [{ id: 'd1', name: 'One' }], nextPageToken: 'p2' })
      .mockResolvedValueOnce({ drives: [{ id: 'd2', name: 'Two' }] });
    await expect(drive.sharedDrives()).resolves.toEqual([
      { id: 'd1', name: 'One' },
      { id: 'd2', name: 'Two' },
    ]);
    expect(sent(0)[1].query.pageToken).toBeUndefined();
    expect(sent(1)[1].query.pageToken).toBe('p2');
  });

  it('stops after twenty pages of Shared Drives', async () => {
    mockRequest.mockResolvedValue({ drives: [{ id: 'd', name: 'D' }], nextPageToken: 'more' });
    await expect(drive.sharedDrives()).resolves.toHaveLength(20);
    expect(mockRequest).toHaveBeenCalledTimes(20);
  });
});

describe('createFolder', () => {
  it('makes the folder inside a folder that exists, and logs who asked', async () => {
    mockRequest.mockResolvedValueOnce(folder()).mockResolvedValueOnce(folder('1NewNewNewNewNew'));
    await expect(drive.createFolder('  Reels Dec  ', FOLDER, ACTOR)).resolves.toMatchObject({ id: '1NewNewNewNewNew', kind: 'FOLDER' });
    expect(sent(1)).toEqual([
      '/files',
      expect.objectContaining({ method: 'POST', body: { name: 'Reels Dec', mimeType: FOLDER_MIME, parents: [FOLDER] } }),
    ]);
    expect(mockLog).toHaveBeenCalledWith('google-drive', 'folder-create', { file_id: '1NewNewNewNewNew', parent: FOLDER, by: ACTOR });
  });

  it('refuses a parent that is a file', async () => {
    mockRequest.mockResolvedValueOnce(video());
    await expect(drive.createFolder('X', FILE, ACTOR)).rejects.toThrow('parent: that Google Drive link is not a folder.');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('refuses an empty name before asking Google', async () => {
    await expect(drive.createFolder('   ', FOLDER, ACTOR)).rejects.toMatchObject({
      extensions: { errors: ['A name cannot be empty.'] },
    });
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('rename', () => {
  it('sends the new name and logs it', async () => {
    mockRequest.mockResolvedValue(video({ name: 'final.mp4' }));
    await expect(drive.rename(FILE, 'final.mp4', ACTOR)).resolves.toMatchObject({ name: 'final.mp4' });
    expect(sent(0)).toEqual([`/files/${FILE}`, expect.objectContaining({ method: 'PATCH', body: { name: 'final.mp4' } })]);
    expect(mockLog).toHaveBeenCalledWith('google-drive', 'rename', { file_id: FILE, by: ACTOR });
  });

  it('refuses a name longer than Drive keeps', async () => {
    await expect(drive.rename(FILE, 'x'.repeat(256), ACTOR)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('move', () => {
  it('takes the file out of every other folder and puts it in the new one', async () => {
    mockRequest
      .mockResolvedValueOnce(folder(OTHER))
      .mockResolvedValueOnce(video({ parents: [FOLDER, '1ThirdThirdThird'] }))
      .mockResolvedValueOnce(video({ parents: [OTHER] }));
    await expect(drive.move(FILE, OTHER, ACTOR)).resolves.toMatchObject({ parent_ids: [OTHER] });
    expect(sent(2)[1]).toMatchObject({ method: 'PATCH', body: {} });
    expect(sent(2)[1].query).toMatchObject({ addParents: OTHER, removeParents: `${FOLDER},1ThirdThirdThird` });
    expect(mockLog).toHaveBeenCalledWith('google-drive', 'move', {
      file_id: FILE,
      to: OTHER,
      from: [FOLDER, '1ThirdThirdThird'],
      by: ACTOR,
    });
  });

  it('only adds the folder when Drive shows the file in none', async () => {
    mockRequest.mockResolvedValueOnce(folder(OTHER)).mockResolvedValueOnce(video()).mockResolvedValueOnce(video({ parents: [OTHER] }));
    await drive.move(FILE, OTHER, ACTOR);
    expect(sent(2)[1].query.addParents).toBe(OTHER);
    expect(sent(2)[1].query.removeParents).toBeUndefined();
  });

  it('keeps the new folder and drops the rest when the file is in both', async () => {
    mockRequest
      .mockResolvedValueOnce(folder(OTHER))
      .mockResolvedValueOnce(video({ parents: [OTHER, FOLDER] }))
      .mockResolvedValueOnce(video({ parents: [OTHER] }));
    await drive.move(FILE, OTHER, ACTOR);
    expect(sent(2)[1].query.removeParents).toBe(FOLDER);
  });

  it('changes nothing when the file is already only there', async () => {
    mockRequest
      .mockResolvedValueOnce(folder(OTHER))
      .mockResolvedValueOnce(video({ parents: [OTHER] }))
      .mockResolvedValueOnce(video({ parents: [OTHER] }));
    await expect(drive.move(FILE, OTHER, ACTOR)).resolves.toMatchObject({ parent_ids: [OTHER] });
    expect(mockRequest.mock.calls.every(([, request]) => request.method === undefined)).toBe(true);
    expect(mockLog).not.toHaveBeenCalled();
  });

  it('refuses a destination that is not a folder, and a folder into itself', async () => {
    mockRequest.mockResolvedValueOnce(video());
    await expect(drive.move(FOLDER, FILE, ACTOR)).rejects.toThrow('to_folder: that Google Drive link is not a folder.');
    mockRequest.mockResolvedValueOnce(folder());
    await expect(drive.move(FOLDER, FOLDER, ACTOR)).rejects.toThrow('A folder cannot be moved into itself.');
  });
});

describe('copy', () => {
  it('copies with a name into another folder', async () => {
    mockRequest
      .mockResolvedValueOnce(video())
      .mockResolvedValueOnce(folder(OTHER))
      .mockResolvedValueOnce(video({ id: '1CopyCopyCopyCop', name: 'B-roll' }));
    await expect(drive.copy(FILE, 'B-roll', OTHER, ACTOR)).resolves.toMatchObject({ id: '1CopyCopyCopyCop' });
    expect(sent(2)).toEqual([
      `/files/${FILE}/copy`,
      expect.objectContaining({ method: 'POST', body: { name: 'B-roll', parents: [OTHER] } }),
    ]);
    expect(mockLog).toHaveBeenCalledWith('google-drive', 'copy', { file_id: FILE, copy_id: '1CopyCopyCopyCop', by: ACTOR });
  });

  it('lets Google name it and keep it in the same folder when neither is given', async () => {
    mockRequest.mockResolvedValueOnce(video()).mockResolvedValueOnce(video({ id: '1CopyCopyCopyCop' }));
    await drive.copy(FILE, null, undefined, ACTOR);
    expect(sent(1)[1].body).toEqual({});
  });

  it('refuses a folder, which Drive cannot copy', async () => {
    mockRequest.mockResolvedValueOnce(folder());
    await expect(drive.copy(FOLDER, null, null, ACTOR)).rejects.toThrow('Google Drive cannot copy a folder.');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});

describe('share', () => {
  it('shares with a person, emailing them the message by default', async () => {
    mockRequest.mockResolvedValue({ id: 'p9', type: 'user', role: 'writer', emailAddress: 'editor@duncit.com' });
    const permission = await drive.share(
      { file: FILE, type: 'USER', role: 'WRITER', email: ' editor@duncit.com ', message: 'For the Dec reel' },
      ACTOR
    );
    expect(permission).toMatchObject({ id: 'p9', type: 'USER', role: 'WRITER' });
    expect(sent(0)).toEqual([
      `/files/${FILE}/permissions`,
      expect.objectContaining({
        method: 'POST',
        query: expect.objectContaining({ sendNotificationEmail: 'true', emailMessage: 'For the Dec reel' }),
        body: { type: 'user', role: 'writer', emailAddress: 'editor@duncit.com' },
      }),
    ]);
    // Who it went to stays out of the log; what was given does not.
    expect(mockLog).toHaveBeenCalledWith('google-drive', 'share', { file_id: FILE, type: 'USER', role: 'WRITER', by: ACTOR });
  });

  it('sends no email, and so no message, when notify is false', async () => {
    mockRequest.mockResolvedValue({ id: 'p9' });
    await drive.share({ file: FILE, type: 'GROUP', role: 'READER', email: 'team@duncit.com', notify: false, message: 'x' }, ACTOR);
    expect(sent(0)[1].query.sendNotificationEmail).toBe('false');
    expect(sent(0)[1].query.emailMessage).toBeUndefined();
  });

  it('emails without a message when none is given', async () => {
    mockRequest.mockResolvedValue({ id: 'p9' });
    await drive.share({ file: FILE, type: 'USER', role: 'READER', email: 'a@duncit.com' }, ACTOR);
    expect(sent(0)[1].query).toEqual({ fields: expect.any(String), sendNotificationEmail: 'true' });
  });

  it('shares with a domain or anyone with the link without the email flags Google refuses there', async () => {
    mockRequest.mockResolvedValue({ id: 'p9' });
    await drive.share({ file: FILE, type: 'DOMAIN', role: 'COMMENTER', domain: 'duncit.com', notify: true }, ACTOR);
    expect(sent(0)[1].body).toEqual({ type: 'domain', role: 'commenter', domain: 'duncit.com' });
    expect(sent(0)[1].query.sendNotificationEmail).toBeUndefined();
    await drive.share({ file: FILE, type: 'ANYONE', role: 'READER' }, ACTOR);
    expect(sent(1)[1].body).toEqual({ type: 'anyone', role: 'reader' });
  });

  it.each([
    [{ type: 'USER', role: 'READER' }, 'Give the email address to share with.'],
    [{ type: 'GROUP', role: 'READER', email: 'not-an-email' }, 'Give the email address to share with.'],
    [{ type: 'DOMAIN', role: 'READER', domain: 'duncit' }, 'Give the domain to share with, such as duncit.com.'],
    [{ type: 'DOMAIN', role: 'READER' }, 'Give the domain to share with, such as duncit.com.'],
    [{ type: 'ANYONE', role: 'WRITER' }, 'Anyone with the link can only view or comment.'],
    [{ type: 'USER', role: 'OWNER', email: 'a@duncit.com' }, 'role'],
  ])('refuses %j', async (input, message) => {
    await expect(drive.share({ file: FILE, ...input }, ACTOR)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', errors: [expect.stringContaining(message)] },
    });
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('removePermission', () => {
  const list = { permissions: [{ id: 'p1', type: 'user', role: 'owner' }, { id: 'p2', type: 'anyone', role: 'reader' }] };

  it('takes one access away after finding it on the file', async () => {
    mockRequest.mockResolvedValue(list);
    await expect(drive.removePermission(FILE, ' p2 ', ACTOR)).resolves.toBe(true);
    expect(mockDelete).toHaveBeenCalledWith(`/files/${FILE}/permissions/p2`, 'that file');
    expect(mockLog).toHaveBeenCalledWith('google-drive', 'unshare', { file_id: FILE, type: 'ANYONE', role: 'READER', by: ACTOR });
  });

  it("never takes the owner's access away", async () => {
    mockRequest.mockResolvedValue(list);
    await expect(drive.removePermission(FILE, 'p1', ACTOR)).rejects.toThrow("The owner's access cannot be removed.");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it.each(['p404', 42])('refuses a permission the file does not have (%p)', async (id) => {
    mockRequest.mockResolvedValue(list);
    await expect(drive.removePermission(FILE, id, ACTOR)).rejects.toThrow('permission_id: that file has no such permission.');
    expect(mockDelete).not.toHaveBeenCalled();
  });
});

describe('setTrashed', () => {
  it.each([
    [true, 'trash'],
    [false, 'restore'],
  ])('trashed %p is logged as %s', async (trashed, action) => {
    mockRequest.mockResolvedValue(video({ trashed }));
    await expect(drive.setTrashed(FILE, trashed, ACTOR)).resolves.toMatchObject({ trashed });
    expect(sent(0)[1]).toMatchObject({ method: 'PATCH', body: { trashed } });
    expect(mockLog).toHaveBeenCalledWith('google-drive', action, { file_id: FILE, by: ACTOR });
  });
});

describe('search scope', () => {
  it('lists the top of My Drive in the person’s own corpus', async () => {
    mockRequest.mockResolvedValue({ files: [] });
    await drive.search({ scope: 'MY_DRIVE', kind: 'VIDEO' });
    const query = sent(0)[1].query;
    expect(query.q).toBe("trashed = false and mimeType contains 'video/' and 'root' in parents");
    expect(query.corpora).toBe('user');
  });

  it('lists what was shared with the person', async () => {
    mockRequest.mockResolvedValue({ files: [] });
    await drive.search({ scope: 'SHARED_WITH_ME' });
    expect(sent(0)[1].query).toMatchObject({ q: 'trashed = false and sharedWithMe = true', corpora: 'user' });
  });

  it('searches everywhere for ALL, as with no scope', async () => {
    mockRequest.mockResolvedValue({ files: [] });
    await drive.search({ scope: 'ALL' });
    expect(sent(0)[1].query).toMatchObject({ q: 'trashed = false', corpora: 'allDrives' });
  });

  it.each([{ folder: FOLDER }, { shared_drive_id: 'drive-1' }])('refuses a My Drive scope mixed with %o', async (extra) => {
    await expect(drive.search({ scope: 'MY_DRIVE', ...extra })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('refuses a scope it does not know', async () => {
    await expect(drive.search({ scope: 'TEAM' })).rejects.toMatchObject(invalidWith('scope must be ALL, MY_DRIVE or SHARED_WITH_ME.'));
  });
});

describe('folderTree', () => {
  it('checks the folder, walks it with the defaults, and reports each file with its path', async () => {
    mockRequest.mockResolvedValueOnce(folder());
    (treePage as jest.Mock).mockResolvedValue({ entries: [{ raw: video(), path: 'Day 1', depth: 1 }], folders_read: 2, next_cursor: 'c2', skipped_folders: 0 });
    const page = await drive.folderTree({ folder: FOLDER });
    expect(treePage).toHaveBeenCalledWith({ root: FOLDER, kind: undefined, maxFiles: 200, maxDepth: 10, includeFolders: false, cursor: undefined });
    expect(page).toMatchObject({ folders_read: 2, next_cursor: 'c2', skipped_folders: 0, entries: [{ path: 'Day 1', depth: 1, file: { id: FILE, kind: 'VIDEO' } }] });
  });

  it('passes the limits and the cursor on', async () => {
    mockRequest.mockResolvedValueOnce(folder());
    (treePage as jest.Mock).mockResolvedValue({ entries: [], folders_read: 0, next_cursor: '', skipped_folders: 3 });
    await drive.folderTree({ folder: FOLDER, kind: 'IMAGE', max_files: 1000, max_depth: 2, include_folders: true, cursor: 'abc' });
    expect(treePage).toHaveBeenCalledWith({ root: FOLDER, kind: 'IMAGE', maxFiles: 1000, maxDepth: 2, includeFolders: true, cursor: 'abc' });
  });

  it('refuses a link that is not a folder, and limits out of range', async () => {
    mockRequest.mockResolvedValueOnce(video());
    await expect(drive.folderTree({ folder: FILE })).rejects.toThrow('folder: that Google Drive link is not a folder.');
    await expect(drive.folderTree({ folder: FOLDER, max_files: 1001 })).rejects.toMatchObject(invalidWith('max_files must be a whole number from 1 to 1000.'));
    await expect(drive.folderTree({ folder: FOLDER, max_depth: 0 })).rejects.toMatchObject(invalidWith('max_depth must be a whole number from 1 to 20.'));
    expect(treePage).not.toHaveBeenCalled();
  });
});

describe('stats, duplicates and storage', () => {
  it('counts a folder tree, after checking it is a folder', async () => {
    mockRequest.mockResolvedValueOnce(folder());
    (mediaStats as jest.Mock).mockResolvedValue({ files: 3 });
    await expect(drive.mediaStats({ folder: FOLDER, kind: 'VIDEO' })).resolves.toEqual({ files: 3 });
    expect(mediaStats).toHaveBeenCalledWith({ folderId: FOLDER, sharedDriveId: null, kind: 'VIDEO' });
  });

  it('counts everything when no scope is given, or one Shared Drive', async () => {
    (mediaStats as jest.Mock).mockResolvedValue({ files: 0 });
    await drive.mediaStats(undefined);
    expect(mediaStats).toHaveBeenLastCalledWith({ folderId: null, sharedDriveId: null, kind: null });
    await drive.mediaStats({ shared_drive_id: 'drive-1' });
    expect(mediaStats).toHaveBeenLastCalledWith({ folderId: null, sharedDriveId: 'drive-1', kind: null });
  });

  it('refuses a folder and a Shared Drive together', async () => {
    await expect(drive.mediaStats({ folder: FOLDER, shared_drive_id: 'd' })).rejects.toMatchObject(invalidWith('Give folder or shared_drive_id, not both.'));
  });

  it('finds duplicates with 50 groups by default, or as many as asked, up to 200', async () => {
    (duplicates as jest.Mock).mockResolvedValue({ groups: [] });
    await drive.duplicates(null, null);
    expect(duplicates).toHaveBeenLastCalledWith({ folderId: null, sharedDriveId: null, kind: null }, 50);
    await drive.duplicates({ kind: 'IMAGE' }, 7);
    expect(duplicates).toHaveBeenLastCalledWith({ folderId: null, sharedDriveId: null, kind: 'IMAGE' }, 7);
    await expect(drive.duplicates(null, 201)).rejects.toMatchObject(invalidWith('max_groups must be a whole number from 1 to 200.'));
  });

  it('reports storage with who it belongs to', async () => {
    mockIdentity.mockResolvedValue({ source: 'OAUTH', email: 'admin@duncit.test' });
    (about as jest.Mock).mockResolvedValue({ email: 'admin@duncit.test', display_name: 'Admin', limit_bytes: 0, usage_bytes: 5, drive_bytes: 4, trash_bytes: 1 });
    await expect(drive.storage()).resolves.toEqual({ source: 'OAUTH', email: 'admin@duncit.test', display_name: 'Admin', limit_bytes: 0, usage_bytes: 5, drive_bytes: 4, trash_bytes: 1 });
  });

  it('hands diagnostics over unchanged', async () => {
    (diagnostics as jest.Mock).mockResolvedValue({ checks: [] });
    await expect(drive.diagnostics()).resolves.toEqual({ checks: [] });
  });
});

describe('upload and import', () => {
  it('uploads into a checked folder', async () => {
    mockRequest.mockResolvedValueOnce(folder());
    (uploadFromUrl as jest.Mock).mockResolvedValue({ id: 'new' });
    await expect(drive.upload({ url: 'https://cdn.test/a.mp4', folder: FOLDER, name: 'Clip' }, ACTOR)).resolves.toEqual({ id: 'new' });
    expect(uploadFromUrl).toHaveBeenCalledWith({ url: 'https://cdn.test/a.mp4', folderId: FOLDER, name: 'Clip', description: undefined }, ACTOR);
  });

  it('refuses an upload with no link or no folder before asking Drive anything', async () => {
    await expect(drive.upload({ url: ' ', folder: FOLDER }, ACTOR)).rejects.toMatchObject(invalidWith('url: give the public https link of the file.'));
    await expect(drive.upload({ url: 'https://cdn.test/a.mp4' }, ACTOR)).rejects.toMatchObject(invalidWith('Give a Google Drive link or id.'));
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('imports into the Media Library with the checked input and the upload record', async () => {
    (importToMediaLibrary as jest.Mock).mockResolvedValue([{ ok: true }]);
    const meta = { surface: 'PORTALS' };
    await expect(drive.importToMediaLibrary({ files: [FILE], kind: 'LOGO' }, ACTOR, meta)).resolves.toEqual([{ ok: true }]);
    expect(importToMediaLibrary).toHaveBeenCalledWith({ files: [FILE], kind: 'LOGO' }, { id: ACTOR }, meta);
  });

  it('refuses an import of no files or of more than ten', async () => {
    await expect(drive.importToMediaLibrary({ files: [] }, ACTOR, {})).rejects.toMatchObject(invalidWith('files: give at least one Google Drive file.'));
    await expect(drive.importToMediaLibrary({ files: Array.from({ length: 11 }, () => FILE) }, ACTOR, {})).rejects.toMatchObject(invalidWith('files: at most 10 files at a time.'));
    expect(importToMediaLibrary).not.toHaveBeenCalled();
  });
});
