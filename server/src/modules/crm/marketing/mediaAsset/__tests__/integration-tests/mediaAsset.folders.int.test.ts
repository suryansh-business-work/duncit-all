/**
 * Library files in folders and stores: a file is filed in a library folder
 * (never a Drive one) and kept where the person chose, else where its folder
 * keeps files, else AUTO; the list narrows to one folder or one store
 * (records from before the VPS store count as ImageKit); files move between
 * folders; and a video or sound file never shows its own address as a picture.
 */
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.store', () => ({ ingestMedia: jest.fn() }));
jest.mock('@modules/crm/marketing/mediaAsset/mediaFolder.drive', () => ({ assertDriveFolder: jest.fn(), driveListing: jest.fn() }));

import { Types } from 'mongoose';
import { ingestMedia } from '../../mediaAsset.store';
import { MediaAssetModel } from '../../mediaAsset.model';
import { MediaFolderModel } from '../../mediaFolder.model';
import { LIBRARY_UPLOAD_FOLDERS, ROOT_FOLDER, mediaAssetService } from '../../mediaAsset.service';
import { mediaFolderService } from '../../mediaFolder.service';
import { storageForFolder } from '@modules/platform/upload/folderStorage';
import { mediaRoot } from '@modules/platform/upload/mediaFolders';

const ingest = ingestMedia as jest.Mock;
const actor = { id: new Types.ObjectId().toHexString() };
const meta = { source: 'IMPORT' as const, surface: 'PORTALS' };

const ingested = (storage: 'IMAGEKIT' | 'VPS', over: Record<string, unknown> = {}) => ({
  url: storage === 'VPS' ? 'https://server.test/media/c.mp4' : 'https://ik.imagekit.io/d/c.png',
  thumbnail_url: '',
  file_id: '',
  mime: 'video/mp4',
  width: 0,
  height: 0,
  size_bytes: 10,
  source: 'LINK' as const,
  source_url: 'https://cdn.example.com/c.mp4',
  storage,
  ...over,
});

const folder = (name: string, storage = 'AUTO') => mediaFolderService.create({ name, source: 'LIBRARY', storage }, actor);

beforeEach(async () => {
  ingest.mockReset();
  await Promise.all([MediaAssetModel.deleteMany({}), MediaFolderModel.deleteMany({})]);
});

describe('the browser upload folders', () => {
  it('keep a file on the VPS or ImageKit as their folder says, and leave the library folder to AUTO', async () => {
    expect(await storageForFolder(`${mediaRoot()}/${LIBRARY_UPLOAD_FOLDERS.VPS}`)).toBe('VPS');
    expect(await storageForFolder(`${mediaRoot()}/${LIBRARY_UPLOAD_FOLDERS.IMAGEKIT}`)).toBe('IMAGEKIT');
    expect(await storageForFolder(`${mediaRoot()}/${LIBRARY_UPLOAD_FOLDERS.AUTO}`)).toBeUndefined();
  });
});

describe('add', () => {
  it('files the file in its folder and keeps it where the folder keeps files', async () => {
    const clips = await folder('Clips', 'VPS');
    ingest.mockResolvedValueOnce(ingested('VPS'));
    const added = await mediaAssetService.add({ name: 'Clip', kind: 'VIDEO', url: 'https://cdn.example.com/c.mp4', folder_id: clips.id }, actor, meta);
    expect(ingest).toHaveBeenCalledWith('https://cdn.example.com/c.mp4', { name: 'Clip', kind: 'VIDEO', storage: 'VPS', userId: actor.id, meta });
    expect(added).toMatchObject({ folder_id: clips.id, storage: 'VPS', kind: 'VIDEO', thumbnail_url: '' });
  });

  it('lets the person override the folder’s store, and uses AUTO at the top level', async () => {
    const clips = await folder('Clips', 'VPS');
    ingest.mockResolvedValue(ingested('IMAGEKIT'));
    await mediaAssetService.add({ name: 'A', kind: 'VIDEO', url: 'https://x.test/a.mp4', folder_id: clips.id, storage: 'IMAGEKIT' }, actor, meta);
    await mediaAssetService.add({ name: 'B', kind: 'VIDEO', url: 'https://x.test/b.mp4' }, actor);
    expect(ingest.mock.calls.map(([, req]) => req.storage)).toEqual(['IMAGEKIT', 'AUTO']);
    expect(ingest.mock.calls[1][1].meta).toEqual({});
  });

  it('refuses a Drive folder before downloading anything', async () => {
    const shoot = await mediaFolderService.create({ name: 'Shoot', source: 'DRIVE', drive_url: '1AbCdEfGhIjKlMnOp' }, actor);
    await expect(mediaAssetService.add({ name: 'A', kind: 'PHOTO', url: 'https://x.test/a.png', folder_id: shoot.id }, actor)).rejects.toMatchObject({ extensions: { field: 'folder_id' } });
    expect(ingest).not.toHaveBeenCalled();
    expect(await MediaAssetModel.countDocuments()).toBe(0);
  });
});

describe('table', () => {
  it('narrows to one folder, to the top level, and to one store — counting old records as ImageKit', async () => {
    const clips = await folder('Clips');
    const docs = await MediaAssetModel.create([
      { name: 'in folder', kind: 'VIDEO', url: 'https://server.test/media/a.mp4', mime: 'video/mp4', size_bytes: 1, source: 'UPLOAD', folder_id: clips.id, storage: 'VPS' },
      { name: 'top', kind: 'PHOTO', url: 'https://ik.imagekit.io/d/b.png', mime: 'image/png', size_bytes: 1, source: 'UPLOAD', storage: 'IMAGEKIT' },
    ]);
    // A record written before folders and stores existed has neither field.
    const legacy = await MediaAssetModel.collection.insertOne({ name: 'old', kind: 'LOGO', url: 'https://ik.imagekit.io/d/old.png', mime: 'image/png', source: 'UPLOAD', tags: [], archived_at: null, created_at: new Date(), updated_at: new Date() });
    const names = async (where: Parameters<typeof mediaAssetService.table>[1]) => (await mediaAssetService.table({ sort: { field: 'name', dir: 'asc' } }, where)).rows.map((row) => row.name).sort();
    expect(await names({})).toEqual(['in folder', 'old', 'top']);
    expect(await names({ folder_id: clips.id })).toEqual(['in folder']);
    expect(await names({ folder_id: ROOT_FOLDER })).toEqual(['old', 'top']);
    expect(await names({ folder_id: 'nope' })).toEqual([]);
    expect(await names({ storage: 'VPS' })).toEqual(['in folder']);
    expect(await names({ storage: 'IMAGEKIT' })).toEqual(['old', 'top']);
    const old = (await mediaAssetService.table({ search: 'old' })).rows[0];
    expect(old).toMatchObject({ storage: 'IMAGEKIT', folder_id: null, thumbnail_url: 'https://ik.imagekit.io/d/old.png' });
    expect(await mediaAssetService.get(String(docs[0]._id))).toMatchObject({ folder_id: clips.id, thumbnail_url: '' });
    expect(await mediaAssetService.get(String(legacy.insertedId))).toMatchObject({ storage: 'IMAGEKIT', folder_id: null });
  });
});

describe('update and move', () => {
  async function asset(name: string, folderId: string | null = null) {
    const doc = await MediaAssetModel.create({ name, kind: 'PHOTO', url: `https://ik.imagekit.io/d/${name}.png`, mime: 'image/png', size_bytes: 1, source: 'UPLOAD', folder_id: folderId });
    return String(doc._id);
  }

  it('moves a file to a folder or the top level when asked, and leaves it when not', async () => {
    const clips = await folder('Clips');
    const id = await asset('pic');
    expect(await mediaAssetService.update(id, { name: 'pic', kind: 'PHOTO', tags: [], folder_id: clips.id }, actor)).toMatchObject({ folder_id: clips.id });
    expect(await mediaAssetService.update(id, { name: 'pic 2', kind: 'PHOTO', tags: [] }, actor)).toMatchObject({ folder_id: clips.id, name: 'pic 2' });
    expect(await mediaAssetService.update(id, { name: 'pic', kind: 'PHOTO', tags: [], folder_id: null }, actor)).toMatchObject({ folder_id: null });
  });

  it('files several live files in one folder, skipping removed and malformed ones', async () => {
    const clips = await folder('Clips');
    const a = await asset('a');
    const b = await asset('b');
    const gone = await asset('gone');
    await mediaAssetService.remove(gone, actor);
    expect(await mediaAssetService.move({ ids: [a, b, gone, 'nope'], folder_id: clips.id }, actor)).toBe(2);
    expect((await mediaAssetService.table(null, { folder_id: clips.id })).total).toBe(2);
    expect(await mediaAssetService.move({ ids: [a], folder_id: null }, actor)).toBe(1);
    expect((await mediaAssetService.get(a)).folder_id).toBeNull();
  });

  it('refuses to move into a missing folder', async () => {
    const a = await asset('a');
    await expect(mediaAssetService.move({ ids: [a], folder_id: new Types.ObjectId().toHexString() }, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });
});
