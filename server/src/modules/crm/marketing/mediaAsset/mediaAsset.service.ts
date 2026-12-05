import { Types, isValidObjectId } from 'mongoose';
import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { registerFolderStorage } from '@modules/platform/upload/folderStorage';
import type { UploadStorage } from '@modules/platform/upload/mediaStore';
import type { UploadRecordMeta } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { MediaAssetModel, type MediaAssetDoc } from './mediaAsset.model';
import { parseAdd, parseMove, parseUpdate } from './mediaAsset.input';
import { ingestMedia } from './mediaAsset.store';
import { libraryFolderFor } from './mediaFolder.service';
import { notFound } from './mediaAsset.errors';
import { isImageKind, type MediaAssetStore } from './mediaAsset.types';

/** What the resolvers call: the library's list, one file, and adding, changing, moving and removing files. */
const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'tags'],
  sortFields: { created_at: 'created_at', name: 'name', kind: 'kind', size_bytes: 'size_bytes' },
  filterFields: {
    kind: { type: 'enum' },
    source: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/**
 * The feature folders the console uploads into when a person picks the store
 * (the server decides it from the folder, never from the browser): the
 * library's own folder is AUTO.
 */
export const LIBRARY_UPLOAD_FOLDERS = { AUTO: 'marketing/media_library', IMAGEKIT: 'marketing/media_library/imagekit', VPS: 'marketing/media_library/vps' } as const;
registerFolderStorage(LIBRARY_UPLOAD_FOLDERS.IMAGEKIT, () => Promise.resolve<UploadStorage>('IMAGEKIT'));
registerFolderStorage(LIBRARY_UPLOAD_FOLDERS.VPS, () => Promise.resolve<UploadStorage>('VPS'));

/** Only files that were not removed are listed or offered for banners and reels. */
const LIVE = { archived_at: null };

/** The value that means "not in any folder" wherever a folder is named. */
export const ROOT_FOLDER = 'ROOT';

/** A file as the API answers it; a picture without its own preview shows the full image. */
export function pubAsset(doc: MediaAssetDoc) {
  return {
    id: String(doc._id),
    name: doc.name,
    kind: doc.kind,
    url: doc.url,
    thumbnail_url: doc.thumbnail_url || (isImageKind(doc.kind) ? doc.url : ''),
    mime: doc.mime,
    width: doc.width,
    height: doc.height,
    size_bytes: doc.size_bytes,
    tags: doc.tags,
    source: doc.source,
    source_url: doc.source_url,
    folder_id: doc.folder_id ? String(doc.folder_id) : null,
    // Records from before the VPS store were all on ImageKit.
    storage: doc.storage ?? 'IMAGEKIT',
    created_by_name: doc.created_by_name,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

const missing = () => notFound('That Media Library file does not exist or was removed.');

async function loadLive(id: string): Promise<MediaAssetDoc> {
  const doc = isValidObjectId(id) ? await MediaAssetModel.findOne({ _id: id, ...LIVE }).lean<MediaAssetDoc>() : null;
  if (!doc) throw missing();
  return doc;
}

/** The live library files among these ids — what a banner may still be made with. */
export function liveAssets(ids: readonly string[]): Promise<MediaAssetDoc[]> {
  const wanted = ids.filter((id) => isValidObjectId(id)).map((id) => new Types.ObjectId(id));
  if (wanted.length === 0) return Promise.resolve([]);
  return MediaAssetModel.find({ _id: { $in: wanted }, ...LIVE }).lean<MediaAssetDoc[]>().exec();
}

/** Narrowing the list to one folder (ROOT: the top level) and one store; anything else lists everything. */
function scope(folderId?: string | null, storage?: MediaAssetStore | null): Record<string, unknown> {
  const filter: Record<string, unknown> = { ...LIVE };
  if (folderId === ROOT_FOLDER) filter.folder_id = null;
  else if (folderId && isValidObjectId(folderId)) filter.folder_id = new Types.ObjectId(folderId);
  else if (folderId) filter._id = null;
  // Records from before the VPS store have no storage and are on ImageKit.
  if (storage === 'VPS') filter.storage = 'VPS';
  else if (storage === 'IMAGEKIT') filter.storage = { $ne: 'VPS' };
  return filter;
}

interface Actor {
  id: string;
}

export const mediaAssetService = {
  async table(query?: TableQueryInput | null, where: { folder_id?: string | null; storage?: MediaAssetStore | null } = {}) {
    const page = await runTableQuery<MediaAssetDoc>(MediaAssetModel, scope(where.folder_id, where.storage), query, TABLE_CONFIG);
    return { ...page, rows: page.docs.map(pubAsset) };
  },

  get: async (id: string) => pubAsset(await loadLive(id)),

  /**
   * Checked first, then the folder, then downloaded, measured and stored where
   * the person chose (else where the folder keeps its files, else AUTO);
   * nothing is saved when any step refuses.
   */
  async add(input: unknown, actor: Actor, meta: UploadRecordMeta = {}) {
    const values = parseAdd(input);
    const folder = await libraryFolderFor(values.folder_id, 'folder_id');
    const storage = values.storage ?? folder?.storage ?? 'AUTO';
    const ingested = await ingestMedia(values.url, { name: values.name, kind: values.kind, storage, userId: actor.id, meta });
    const doc = await MediaAssetModel.create({
      name: values.name,
      kind: values.kind,
      tags: values.tags,
      ...ingested,
      folder_id: folder?._id ?? null,
      created_by: actor.id,
      created_by_name: await auditActorName(actor.id),
      updated_by: actor.id,
    });
    return pubAsset(doc.toObject<MediaAssetDoc>());
  },

  async update(id: string, input: unknown, actor: Actor) {
    const { folder_id, ...values } = parseUpdate(input);
    if (!isValidObjectId(id)) throw missing();
    const set: Record<string, unknown> = { ...values, updated_by: actor.id };
    if (folder_id !== undefined) set.folder_id = (await libraryFolderFor(folder_id, 'folder_id'))?._id ?? null;
    const doc = await MediaAssetModel.findOneAndUpdate({ _id: id, ...LIVE }, { $set: set }, { new: true }).lean<MediaAssetDoc>();
    if (!doc) throw missing();
    return pubAsset(doc);
  },

  /** File several files in one folder (null: the top level); answers how many moved. */
  async move(input: unknown, actor: Actor) {
    const values = parseMove(input);
    const folder = await libraryFolderFor(values.folder_id, 'folder_id');
    const ids = values.ids.filter((id) => isValidObjectId(id)).map((id) => new Types.ObjectId(id));
    const result = await MediaAssetModel.updateMany({ _id: { $in: ids }, ...LIVE }, { $set: { folder_id: folder?._id ?? null, updated_by: actor.id } });
    return result.modifiedCount;
  },

  /** Archived, never erased: banners and reels made with it keep it. */
  async remove(id: string, actor: Actor) {
    if (!isValidObjectId(id)) throw missing();
    const result = await MediaAssetModel.updateOne({ _id: id, ...LIVE }, { $set: { archived_at: new Date(), archived_by: actor.id, updated_by: actor.id } });
    if (result.matchedCount === 0) throw missing();
    return true;
  },
};
