/**
 * The Media Library in the database: adding stores what ingest measured and
 * who added it, nothing is saved when a step refuses, the list leaves removed
 * images out and finds by name or tag, and a removed image is archived, not
 * erased — and no longer offered for banners.
 */
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.ingest', () => ({ ingestImage: jest.fn() }));

import { Types } from 'mongoose';
import { ingestImage } from '../../mediaAsset.ingest';
import { MediaAssetModel } from '../../mediaAsset.model';
import { liveAssets, mediaAssetService } from '../../mediaAsset.service';
import { badField } from '../../mediaAsset.errors';

const ingest = ingestImage as jest.MockedFunction<typeof ingestImage>;
const actor = { id: new Types.ObjectId().toHexString() };

const measured = (url: string) => ({
  url,
  thumbnail_url: `${url}?tr=w-320`,
  file_id: '',
  mime: 'image/png',
  width: 400,
  height: 200,
  size_bytes: 1234,
  source: 'UPLOAD' as const,
  source_url: '',
});

async function add(name: string, kind: string, tags: string[] = []) {
  ingest.mockResolvedValueOnce(measured(`https://ik.imagekit.io/d/${name}.png`));
  return mediaAssetService.add({ name, kind, url: `https://ik.imagekit.io/d/${name}.png`, tags }, actor);
}

beforeEach(async () => {
  ingest.mockReset();
  await MediaAssetModel.deleteMany({});
});

describe('add', () => {
  it('stores what was measured, the tidy name and tags, and who added it', async () => {
    const added = await add('Club logo', 'LOGO', ['brand', 'Brand', ' ']);
    expect(added).toMatchObject({ name: 'Club logo', kind: 'LOGO', width: 400, height: 200, mime: 'image/png', tags: ['brand'], source: 'UPLOAD', thumbnail_url: 'https://ik.imagekit.io/d/Club logo.png?tr=w-320' });
    expect(added.created_at).toEqual(expect.any(String));
    const stored = await MediaAssetModel.findById(added.id).lean();
    expect(String(stored?.created_by)).toBe(actor.id);
    expect(stored?.archived_at).toBeNull();
    expect(ingest).toHaveBeenCalledWith('https://ik.imagekit.io/d/Club logo.png', expect.objectContaining({ name: 'Club logo', kind: 'LOGO' }));
  });

  it('shows the full image as its preview when the CDN gave no thumbnail', async () => {
    ingest.mockResolvedValueOnce({ ...measured('https://ik.imagekit.io/d/raw.png'), thumbnail_url: '' });
    const added = await mediaAssetService.add({ name: 'Raw', kind: 'PHOTO', url: 'https://ik.imagekit.io/d/raw.png' }, actor);
    expect(added.thumbnail_url).toBe('https://ik.imagekit.io/d/raw.png');
  });

  it('saves nothing when the form is invalid, without downloading anything', async () => {
    await expect(mediaAssetService.add({ name: '', kind: 'LOGO', url: 'https://x.test/a.png' }, actor)).rejects.toThrow('name: Give the image a name.');
    expect(ingest).not.toHaveBeenCalled();
    expect(await MediaAssetModel.countDocuments()).toBe(0);
  });

  it('saves nothing when the image is refused', async () => {
    ingest.mockRejectedValueOnce(badField('url', 'Only PNG, JPEG, WebP and GIF images can be added.'));
    await expect(mediaAssetService.add({ name: 'Vector', kind: 'LOGO', url: 'https://x.test/a.svg' }, actor)).rejects.toThrow('url: Only PNG');
    expect(await MediaAssetModel.countDocuments()).toBe(0);
  });
});

describe('table and get', () => {
  it('lists live images newest first, finds by name or tag, filters by kind, and leaves removed ones out', async () => {
    const logo = await add('Club logo', 'LOGO', ['diwali']);
    const beach = await add('Beach', 'BACKGROUND');
    const gone = await add('Old sticker', 'STICKER', ['diwali']);
    await mediaAssetService.remove(gone.id, actor);
    // Two inserts can share a millisecond, so the order is pinned rather than left to the clock.
    await MediaAssetModel.updateOne({ _id: logo.id }, { $set: { created_at: new Date('2026-11-01T00:00:00Z') } }, { timestamps: false });
    await MediaAssetModel.updateOne({ _id: beach.id }, { $set: { created_at: new Date('2026-11-02T00:00:00Z') } }, { timestamps: false });

    const all = await mediaAssetService.table();
    expect(all.total).toBe(2);
    expect(all.rows.map((row) => row.name)).toEqual(['Beach', 'Club logo']);
    expect((await mediaAssetService.table({ search: 'diwali' })).rows.map((row) => row.id)).toEqual([logo.id]);
    expect((await mediaAssetService.table({ filters: [{ field: 'kind', op: 'eq', value: 'BACKGROUND' }] })).rows.map((row) => row.name)).toEqual(['Beach']);
    expect(await mediaAssetService.get(logo.id)).toMatchObject({ id: logo.id, name: 'Club logo' });
  });

  it('answers NOT_FOUND for a removed, unknown or malformed id', async () => {
    const gone = await add('Gone', 'PHOTO');
    await mediaAssetService.remove(gone.id, actor);
    for (const id of [gone.id, new Types.ObjectId().toHexString(), 'nope']) {
      await expect(mediaAssetService.get(id)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
  });
});

describe('update and remove', () => {
  it('renames, re-files and re-tags a live image', async () => {
    const logo = await add('Logo', 'LOGO');
    expect(await mediaAssetService.update(logo.id, { name: 'Badge', kind: 'STICKER', tags: ['new'] }, actor)).toMatchObject({ name: 'Badge', kind: 'STICKER', tags: ['new'] });
  });

  it('refuses to change a removed image, and to remove one twice', async () => {
    const logo = await add('Logo', 'LOGO');
    expect(await mediaAssetService.remove(logo.id, actor)).toBe(true);
    await expect(mediaAssetService.update(logo.id, { name: 'x', kind: 'LOGO', tags: [] }, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(mediaAssetService.remove(logo.id, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(mediaAssetService.update('nope', { name: 'x', kind: 'LOGO', tags: [] }, actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(mediaAssetService.remove('nope', actor)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('archives rather than erases, recording who removed it', async () => {
    const logo = await add('Logo', 'LOGO');
    await mediaAssetService.remove(logo.id, actor);
    const stored = await MediaAssetModel.findById(logo.id).lean();
    expect(stored?.archived_at).toBeInstanceOf(Date);
    expect(String(stored?.archived_by)).toBe(actor.id);
  });

  it('refuses an invalid change before touching the image', async () => {
    const logo = await add('Logo', 'LOGO');
    await expect(mediaAssetService.update(logo.id, { name: 'x', kind: 'GIF', tags: [] }, actor)).rejects.toThrow('kind: ');
    expect(await mediaAssetService.get(logo.id)).toMatchObject({ kind: 'LOGO' });
  });
});

describe('liveAssets', () => {
  it('returns only live images among the ids, ignoring malformed ones', async () => {
    const live = await add('Live', 'LOGO');
    const gone = await add('Gone', 'LOGO');
    await mediaAssetService.remove(gone.id, actor);
    const found = await liveAssets([live.id, gone.id, 'nope']);
    expect(found.map((asset) => String(asset._id))).toEqual([live.id]);
    expect(await liveAssets(['nope'])).toEqual([]);
  });
});
