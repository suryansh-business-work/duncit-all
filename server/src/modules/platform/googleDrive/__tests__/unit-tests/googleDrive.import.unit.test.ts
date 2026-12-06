/**
 * Drive files into the Media Library: each goes through the library's own add
 * with its Drive link, the right kind and the asked folder and store; one file
 * failing never stops the others, and each answer says what happened.
 */
import { driveFile } from '@modules/ai/reel/reel.drive';
import { mediaAssetService } from '@modules/crm/marketing/mediaAsset/mediaAsset.service';
import { logs } from '@observability/log';
import { importToMediaLibrary, libraryKindOf } from '../../googleDrive.import';

jest.mock('@modules/ai/reel/reel.drive', () => ({ ...jest.requireActual('@modules/ai/reel/reel.drive'), driveFile: jest.fn() }));
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.service', () => ({ mediaAssetService: { add: jest.fn() } }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

const ID = '1AbcDefGhiJklMnoP';
const ID2 = '1ZyxWvuTsrQpoNmL';
const actor = { id: 'user-1' };
const meta = { surface: 'PORTALS', origin: 'IMPORT' } as never;
const entry = (kind: string, name = 'clip.mp4') => ({ id: ID, name, kind }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  (mediaAssetService.add as jest.Mock).mockResolvedValue({ id: 'asset-1' });
});

describe('libraryKindOf', () => {
  it.each([
    ['VIDEO', null, 'VIDEO'],
    ['AUDIO', 'PHOTO', 'AUDIO'],
    ['IMAGE', null, 'PHOTO'],
    ['IMAGE', 'LOGO', 'LOGO'],
    ['IMAGE', 'VIDEO', 'PHOTO'],
    ['DOCUMENT', null, null],
    ['FOLDER', 'PHOTO', null],
  ])('a %s file asked as %s goes in as %s', (kind, wanted, expected) => {
    expect(libraryKindOf(entry(kind), wanted as never)).toBe(expected);
  });
});

describe('importToMediaLibrary', () => {
  it('adds each file through the library with its Drive link, kind, folder and store', async () => {
    (driveFile as jest.Mock).mockResolvedValue(entry('IMAGE', 'Duncit logo.png'));
    const outcomes = await importToMediaLibrary({ files: [`https://drive.google.com/file/d/${ID}/view`], kind: 'LOGO', folder_id: 'folder-9', storage: 'VPS' } as never, actor, meta);
    expect(outcomes).toEqual([{ file_id: ID, name: 'Duncit logo.png', ok: true, asset_id: 'asset-1', error: '' }]);
    expect(mediaAssetService.add).toHaveBeenCalledWith({ url: `https://drive.google.com/file/d/${ID}/view`, name: 'Duncit logo.png', kind: 'LOGO', folder_id: 'folder-9', storage: 'VPS' }, actor, meta);
    expect(logs.server.info).toHaveBeenCalledWith('google-drive', 'import-media-library', { files: 1, imported: 1, by: 'user-1' });
  });

  it('puts a file with no folder or store at the top, in the default store, and names a nameless file by its id', async () => {
    (driveFile as jest.Mock).mockResolvedValue(entry('VIDEO', '   '));
    await importToMediaLibrary({ files: [ID] } as never, actor, meta);
    expect((mediaAssetService.add as jest.Mock).mock.calls[0][0]).toMatchObject({ name: ID, folder_id: null, storage: undefined });
  });

  it('cuts a long name to the library limit', async () => {
    (driveFile as jest.Mock).mockResolvedValue(entry('VIDEO', 'x'.repeat(500)));
    await importToMediaLibrary({ files: [ID] } as never, actor, meta);
    expect(((mediaAssetService.add as jest.Mock).mock.calls[0][0].name as string).length).toBeLessThan(500);
  });

  it('goes on after a file fails, saying why for each', async () => {
    (driveFile as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(entry('DOCUMENT', 'notes.pdf'))
      .mockRejectedValueOnce(new Error('Share it with sa@x (Viewer).'))
      .mockResolvedValueOnce(entry('AUDIO', 'song.mp3'));
    (mediaAssetService.add as jest.Mock).mockRejectedValueOnce('too big').mockResolvedValueOnce({ id: 'asset-2' });
    const outcomes = await importToMediaLibrary({ files: ['not a link!', ID, ID2, ID, ID2] } as never, actor, meta);
    expect(outcomes.map((o) => [o.ok, o.error])).toEqual([
      [false, 'That is not a Google Drive link or id.'],
      [false, 'That Google Drive file was not found.'],
      [false, 'Only pictures, videos and sound files can go in the Media Library.'],
      [false, 'Share it with sa@x (Viewer).'],
      [false, 'too big'],
    ]);
    expect(outcomes[2].name).toBe('notes.pdf');
    expect(logs.server.info).toHaveBeenCalledWith('google-drive', 'import-media-library', { files: 5, imported: 0, by: 'user-1' });
  });

  it('imports one after another, never two at once', async () => {
    let running = 0;
    let most = 0;
    (driveFile as jest.Mock).mockResolvedValue(entry('VIDEO'));
    (mediaAssetService.add as jest.Mock).mockImplementation(async () => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return { id: 'a' };
    });
    await importToMediaLibrary({ files: [ID, ID2, ID] } as never, actor, meta);
    expect(most).toBe(1);
  });
});
