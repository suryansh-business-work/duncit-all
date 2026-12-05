import { logs } from '@observability/log';
import { driveAccountEmail } from '@modules/ai/reel/reel.drive';
import { reelMediaLinks } from '@modules/ai/reel/reel.media';
import { driveDelete, driveRequest } from '../../googleDrive.client';
import { googleDriveService as drive } from '../../googleDrive.service';

jest.mock('@modules/ai/reel/reel.drive', () => ({
  ...jest.requireActual('@modules/ai/reel/reel.drive'),
  driveAccountEmail: jest.fn(),
}));
jest.mock('@modules/ai/reel/reel.media', () => ({ reelMediaLinks: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn() } } }));
jest.mock('../../googleDrive.client', () => ({
  ...jest.requireActual('../../googleDrive.client'),
  driveRequest: jest.fn(),
  driveDelete: jest.fn(),
}));

const mockRequest = driveRequest as jest.Mock;
const mockDelete = driveDelete as jest.Mock;
const mockEmail = driveAccountEmail as jest.Mock;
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
  it('is connected with the address files are shared with', async () => {
    mockEmail.mockResolvedValue('duncit@x.iam.gserviceaccount.com');
    await expect(drive.status()).resolves.toEqual({
      configured: true,
      service_account_email: 'duncit@x.iam.gserviceaccount.com',
    });
  });

  it('is not connected while no key is stored', async () => {
    mockEmail.mockResolvedValue('');
    await expect(drive.status()).resolves.toEqual({ configured: false, service_account_email: '' });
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
