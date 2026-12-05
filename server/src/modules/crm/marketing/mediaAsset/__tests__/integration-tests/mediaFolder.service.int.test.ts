/**
 * Media Library folders in the database: a tree of library folders and
 * linked Drive folders, names unique beside each other (without case), a
 * depth and a size limit, counts of what each holds, only empty folders
 * removed (archived, not erased), and a Drive folder listed only through its
 * link.
 */
jest.mock('@modules/crm/marketing/mediaAsset/mediaFolder.drive', () => ({ assertDriveFolder: jest.fn(), driveListing: jest.fn() }));
jest.mock('@modules/ai/reel/reel.service', () => ({ reelService: { driveStatus: jest.fn() } }));

import { Types } from 'mongoose';
import { reelService } from '@modules/ai/reel/reel.service';
import { assertDriveFolder, driveListing } from '../../mediaFolder.drive';
import { MediaFolderModel } from '../../mediaFolder.model';
import { MediaAssetModel } from '../../mediaAsset.model';
import { libraryFolderFor, mediaFolderService } from '../../mediaFolder.service';
import { badField } from '../../mediaAsset.errors';

const assertDrive = assertDriveFolder as jest.Mock;
const listing = driveListing as jest.Mock;
const status = reelService.driveStatus as jest.Mock;
const actor = { id: new Types.ObjectId().toHexString() };
const DRIVE_ID = '1AbCdEfGhIjKlMnOp';
const LINK = `https://drive.google.com/drive/folders/${DRIVE_ID}`;

const library = (name: string, parent_id?: string | null, storage?: string) => mediaFolderService.create({ name, source: 'LIBRARY', parent_id, storage }, actor);
const drive = (name: string, parent_id?: string | null) => mediaFolderService.create({ name, source: 'DRIVE', parent_id, drive_url: LINK }, actor);

async function file(folderId: string | null, archived = false) {
  await MediaAssetModel.create({ name: 'f', kind: 'PHOTO', url: 'https://ik.imagekit.io/d/f.png', mime: 'image/png', size_bytes: 1, source: 'UPLOAD', folder_id: folderId, archived_at: archived ? new Date() : null });
}

beforeEach(async () => {
  assertDrive.mockReset().mockResolvedValue(undefined);
  listing.mockReset().mockResolvedValue({ id: DRIVE_ID, name: 'Shoot', entries: [], truncated: false });
  status.mockReset().mockResolvedValue({ configured: true, service_account_email: 'drive@duncit.test' });
  await Promise.all([MediaFolderModel.deleteMany({}), MediaAssetModel.deleteMany({})]);
});

describe('create', () => {
  it('makes a library folder with its store and who made it', async () => {
    const made = await library(' Logos ', null, 'VPS');
    expect(made).toMatchObject({ name: 'Logos', parent_id: null, source: 'LIBRARY', storage: 'VPS', drive_folder_id: '', drive_url: '', file_count: 0, folder_count: 0 });
    expect(made.created_at).toEqual(expect.any(String));
    const stored = await MediaFolderModel.findById(made.id).lean();
    expect(String(stored?.created_by)).toBe(actor.id);
  });

  it('links a Drive folder once Drive says it is a folder, and saves nothing when it is not', async () => {
    expect(await drive('Shoot')).toMatchObject({ source: 'DRIVE', drive_folder_id: DRIVE_ID, drive_url: LINK, storage: 'AUTO' });
    expect(assertDrive).toHaveBeenCalledWith(DRIVE_ID);
    assertDrive.mockRejectedValueOnce(badField('drive_url', 'That Google Drive link is not a folder.'));
    await expect(drive('Other')).rejects.toThrow('drive_url: That Google Drive link is not a folder.');
    expect(await MediaFolderModel.countDocuments()).toBe(1);
  });

  it('nests inside a library folder, never inside a Drive folder or a missing one', async () => {
    const top = await library('Brand');
    expect((await library('Diwali', top.id)).parent_id).toBe(top.id);
    const shoot = await drive('Shoot');
    await expect(library('Inside', shoot.id)).rejects.toThrow('parent_id: A Google Drive folder only shows what is in Drive; pick a library folder.');
    await expect(library('Lost', new Types.ObjectId().toHexString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('refuses a name a folder beside it already has, whatever its case, but not one elsewhere', async () => {
    const top = await library('Logos');
    await expect(library('LOGOS')).rejects.toThrow('name: A folder with that name is already there.');
    await expect(library('Logos', top.id)).resolves.toMatchObject({ name: 'Logos' });
  });

  it('takes a removed folder’s name again', async () => {
    const gone = await library('Old');
    await mediaFolderService.remove(gone.id, actor);
    await expect(library('Old')).resolves.toMatchObject({ name: 'Old' });
  });

  it('goes six folders deep and no deeper', async () => {
    let parent: string | null = null;
    for (let depth = 1; depth <= 6; depth += 1) parent = (await library(`L${depth}`, parent)).id;
    await expect(library('L7', parent)).rejects.toThrow('parent_id: Folders go at most 6 deep.');
  });

  it('holds at most 200 folders in one place', async () => {
    await MediaFolderModel.insertMany(Array.from({ length: 200 }, (_, i) => ({ name: `F${i}`, source: 'LIBRARY' })));
    await expect(library('One more')).rejects.toThrow('parent_id: A folder holds at most 200 folders.');
  });

  it('refuses an invalid folder before asking Drive', async () => {
    await expect(mediaFolderService.create({ name: '', source: 'DRIVE', drive_url: LINK }, actor)).rejects.toThrow('name: Give the folder a name.');
    expect(assertDrive).not.toHaveBeenCalled();
  });
});

describe('browse and get', () => {
  it('lists the top level by name, with what each holds', async () => {
    const brand = await library('brand');
    await library('Archive');
    await library('Sub', brand.id);
    await file(brand.id);
    await file(brand.id);
    await file(brand.id, true);
    const view = await mediaFolderService.browse();
    expect(view.folder).toBeNull();
    expect(view.path).toEqual([]);
    expect(view.folders.map((f) => [f.name, f.file_count, f.folder_count])).toEqual([
      ['Archive', 0, 0],
      ['brand', 2, 1],
    ]);
  });

  it('shows a folder with its path from the top and the folders in it', async () => {
    const a = await library('A');
    const b = await library('B', a.id);
    await library('C', b.id);
    const view = await mediaFolderService.browse(b.id);
    expect(view.folder).toMatchObject({ id: b.id, folder_count: 1 });
    expect(view.path.map((f) => f.name)).toEqual(['A', 'B']);
    expect(view.path[0]).toMatchObject({ folder_count: 1 });
    expect(view.folders.map((f) => f.name)).toEqual(['C']);
    expect(await mediaFolderService.get(a.id)).toMatchObject({ name: 'A', folder_count: 1 });
  });

  it('stops the path where an ancestor no longer exists', async () => {
    const a = await library('A');
    const b = await library('B', a.id);
    await MediaFolderModel.deleteOne({ _id: a.id });
    expect((await mediaFolderService.browse(b.id)).path.map((f) => f.name)).toEqual(['B']);
  });

  it('answers NOT_FOUND for a removed, unknown or malformed folder', async () => {
    const gone = await library('Gone');
    await mediaFolderService.remove(gone.id, actor);
    for (const id of [gone.id, new Types.ObjectId().toHexString(), 'nope']) {
      await expect(mediaFolderService.get(id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
      await expect(mediaFolderService.browse(id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
  });
});

describe('update', () => {
  it('renames a library folder and changes its store, keeping it when none is sent', async () => {
    const made = await library('Logos', null, 'IMAGEKIT');
    await file(made.id);
    expect(await mediaFolderService.update(made.id, { name: 'Brand', storage: 'VPS' }, actor)).toMatchObject({ name: 'Brand', storage: 'VPS', file_count: 1 });
    expect(await mediaFolderService.update(made.id, { name: 'Brand 2' }, actor)).toMatchObject({ storage: 'VPS' });
  });

  it('re-links a Drive folder after Drive confirms it, ignores a store, and keeps the link when none is sent', async () => {
    const shoot = await drive('Shoot');
    const next = 'https://drive.google.com/drive/folders/1ZyXwVuTsRqPoNmLk';
    expect(await mediaFolderService.update(shoot.id, { name: 'Shoot', storage: 'VPS', drive_url: next }, actor)).toMatchObject({ drive_folder_id: '1ZyXwVuTsRqPoNmLk', drive_url: next, storage: 'AUTO' });
    expect(assertDrive).toHaveBeenLastCalledWith('1ZyXwVuTsRqPoNmLk');
    expect(await mediaFolderService.update(shoot.id, { name: 'Shoot day' }, actor)).toMatchObject({ name: 'Shoot day', drive_url: next });
  });

  it('refuses a link that is not a Drive folder link', async () => {
    const shoot = await drive('Shoot');
    await expect(mediaFolderService.update(shoot.id, { name: 'Shoot', drive_url: 'https://example.com/x' }, actor)).rejects.toThrow('drive_url: Give a Google Drive folder link (or its id).');
  });

  it('refuses a name a sibling has, but keeps its own', async () => {
    await library('Taken');
    const mine = await library('Mine');
    await expect(mediaFolderService.update(mine.id, { name: 'taken' }, actor)).rejects.toThrow('name: A folder with that name is already there.');
    await expect(mediaFolderService.update(mine.id, { name: 'MINE' }, actor)).resolves.toMatchObject({ name: 'MINE' });
  });

  it('answers NOT_FOUND when the folder goes while it is being changed', async () => {
    const made = await library('Racing');
    const spy = jest.spyOn(MediaFolderModel, 'findOneAndUpdate').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    await expect(mediaFolderService.update(made.id, { name: 'x' }, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    spy.mockRestore();
  });
});

describe('remove', () => {
  it('archives an empty folder, recording who removed it', async () => {
    const made = await library('Empty');
    await file(made.id, true);
    expect(await mediaFolderService.remove(made.id, actor)).toBe(true);
    const stored = await MediaFolderModel.findById(made.id).lean();
    expect(stored?.archived_at).toBeInstanceOf(Date);
    expect(String(stored?.archived_by)).toBe(actor.id);
  });

  it('refuses a folder that still holds files or folders', async () => {
    const full = await library('Full');
    await file(full.id);
    await library('Child', full.id);
    await expect(mediaFolderService.remove(full.id, actor)).rejects.toThrow('id: Move or remove what is in the folder first: 1 files and 1 folders.');
  });

  it('answers NOT_FOUND when the folder goes while it is being removed', async () => {
    const made = await library('Racing');
    const spy = jest.spyOn(MediaFolderModel, 'updateOne').mockResolvedValueOnce({ matchedCount: 0 } as never);
    await expect(mediaFolderService.remove(made.id, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    spy.mockRestore();
  });
});

describe('Drive folders', () => {
  it('lists a Drive folder, or one of its sub-folders, through its link', async () => {
    const shoot = await drive('Shoot');
    expect(await mediaFolderService.driveFolder(shoot.id)).toMatchObject({ name: 'Shoot' });
    await mediaFolderService.driveFolder(shoot.id, 'sub1');
    expect(listing.mock.calls).toEqual([
      [DRIVE_ID, undefined],
      [DRIVE_ID, 'sub1'],
    ]);
  });

  it('refuses to list a library folder from Drive', async () => {
    const made = await library('Logos');
    await expect(mediaFolderService.driveFolder(made.id)).rejects.toThrow('folder_id: That folder is a library folder, not a Google Drive folder.');
  });

  it('says whether Drive is set up and the address to share with', async () => {
    expect(await mediaFolderService.driveStatus()).toEqual({ configured: true, service_account_email: 'drive@duncit.test' });
  });
});

describe('libraryFolderFor', () => {
  it('is null for the top level and the folder for a library folder', async () => {
    expect(await libraryFolderFor(null, 'folder_id')).toBeNull();
    const made = await library('Logos');
    expect(String((await libraryFolderFor(made.id, 'folder_id'))?._id)).toBe(made.id);
  });

  it('refuses a Drive folder, naming the field it is about', async () => {
    const shoot = await drive('Shoot');
    await expect(libraryFolderFor(shoot.id, 'folder_id')).rejects.toMatchObject({ extensions: { field: 'folder_id' } });
  });
});
