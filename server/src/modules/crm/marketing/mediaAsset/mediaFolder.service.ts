import { isValidObjectId, type Types } from 'mongoose';
import { auditActorName } from '@utils/audit-actor';
import { parseDriveFolderId } from '@modules/ai/reel/reel.drive';
import { reelService } from '@modules/ai/reel/reel.service';
import { MediaAssetModel } from './mediaAsset.model';
import { MediaFolderModel, type MediaFolderDoc } from './mediaFolder.model';
import { parseFolderCreate, parseFolderUpdate } from './mediaFolder.input';
import { assertDriveFolder, driveListing } from './mediaFolder.drive';
import { badField, notFound } from './mediaAsset.errors';
import { FOLDER_LIMITS } from './mediaAsset.types';

/**
 * The Media Library's folders: a tree of LIBRARY folders (files kept in the
 * media store, with the store new files go to) and DRIVE folders (a Google
 * Drive folder read live). What the resolvers call; the gate is theirs.
 */

const LIVE = { archived_at: null };
/** Names compare without case: "Logos" and "logos" are one folder. */
const BY_NAME = { locale: 'en', strength: 2 } as const;

interface Actor {
  id: string;
}

interface Counts {
  files: number;
  folders: number;
}

const EMPTY: Counts = { files: 0, folders: 0 };

/** A folder as the API answers it, with how many live files and folders sit directly in it. */
export function pubFolder(doc: MediaFolderDoc, counts: Counts = EMPTY) {
  return {
    id: String(doc._id),
    name: doc.name,
    parent_id: doc.parent_id ? String(doc.parent_id) : null,
    source: doc.source,
    storage: doc.storage,
    drive_folder_id: doc.drive_folder_id,
    drive_url: doc.drive_url,
    file_count: counts.files,
    folder_count: counts.folders,
    created_by_name: doc.created_by_name,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

const missing = () => notFound('That Media Library folder does not exist or was removed.');

export async function loadFolder(id: string): Promise<MediaFolderDoc> {
  const doc = isValidObjectId(id) ? await MediaFolderModel.findOne({ _id: id, ...LIVE }).lean<MediaFolderDoc>() : null;
  if (!doc) throw missing();
  return doc;
}

/** The folder a file (or a folder) is put in: a live LIBRARY folder, or null for the top level. */
export async function libraryFolderFor(id: string | null, field: string): Promise<MediaFolderDoc | null> {
  if (!id) return null;
  const doc = await loadFolder(id);
  if (doc.source !== 'LIBRARY') throw badField(field, 'A Google Drive folder only shows what is in Drive; pick a library folder.');
  return doc;
}

/** Live files and sub-folders directly in each folder, read in two queries whatever the count. */
async function countsFor(ids: readonly Types.ObjectId[]): Promise<(doc: MediaFolderDoc) => Counts> {
  const [files, folders] = await Promise.all([
    MediaAssetModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { ...LIVE, folder_id: { $in: ids } } }, { $group: { _id: '$folder_id', n: { $sum: 1 } } }]),
    MediaFolderModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { ...LIVE, parent_id: { $in: ids } } }, { $group: { _id: '$parent_id', n: { $sum: 1 } } }]),
  ]);
  const fileCounts = new Map(files.map((row) => [String(row._id), row.n]));
  const folderCounts = new Map(folders.map((row) => [String(row._id), row.n]));
  return (doc) => ({ files: fileCounts.get(String(doc._id)) ?? 0, folders: folderCounts.get(String(doc._id)) ?? 0 });
}

/** The folder's ancestors, top first, then the folder itself. */
async function pathOf(doc: MediaFolderDoc): Promise<MediaFolderDoc[]> {
  const chain = [doc];
  let parent = doc.parent_id;
  for (let hop = 0; parent && hop < FOLDER_LIMITS.depth; hop += 1) {
    const up = await MediaFolderModel.findById(parent).lean<MediaFolderDoc>();
    if (!up) break;
    chain.unshift(up);
    parent = up.parent_id;
  }
  return chain;
}

/** Refuses a name a live sibling already has, and a parent that is already full. */
async function assertFits(parentId: MediaFolderDoc['parent_id'], name: string, self?: Types.ObjectId): Promise<void> {
  const siblings = { ...LIVE, parent_id: parentId, ...(self ? { _id: { $ne: self } } : {}) };
  const [clash, count] = await Promise.all([
    MediaFolderModel.findOne({ ...siblings, name }).collation(BY_NAME).select('_id').lean(),
    self ? Promise.resolve(0) : MediaFolderModel.countDocuments(siblings),
  ]);
  if (clash) throw badField('name', 'A folder with that name is already there.');
  if (count >= FOLDER_LIMITS.per_parent) throw badField('parent_id', `A folder holds at most ${FOLDER_LIMITS.per_parent} folders.`);
}

export const mediaFolderService = {
  /** One folder's view: where it sits, and the folders in it (the top level when no folder is named). */
  async browse(folderId?: string | null) {
    const folder = folderId ? await loadFolder(folderId) : null;
    const [path, children] = await Promise.all([
      folder ? pathOf(folder) : Promise.resolve([]),
      MediaFolderModel.find({ ...LIVE, parent_id: folder?._id ?? null })
        .collation(BY_NAME)
        .sort({ name: 1 })
        .limit(FOLDER_LIMITS.per_parent)
        .lean<MediaFolderDoc[]>(),
    ]);
    const countOf = await countsFor([...path, ...children].map((doc) => doc._id));
    return {
      folder: folder ? pubFolder(folder, countOf(folder)) : null,
      path: path.map((doc) => pubFolder(doc, countOf(doc))),
      folders: children.map((doc) => pubFolder(doc, countOf(doc))),
    };
  },

  async get(id: string) {
    const doc = await loadFolder(id);
    return pubFolder(doc, (await countsFor([doc._id]))(doc));
  },

  /** Checked first — the parent, the depth, the name and, for Drive, that the folder opens; nothing is saved when any step refuses. */
  async create(input: unknown, actor: Actor) {
    const values = parseFolderCreate(input);
    const parent = await libraryFolderFor(values.parent_id, 'parent_id');
    if (parent && (await pathOf(parent)).length >= FOLDER_LIMITS.depth) {
      throw badField('parent_id', `Folders go at most ${FOLDER_LIMITS.depth} deep.`);
    }
    await assertFits(parent?._id ?? null, values.name);
    if (values.source === 'DRIVE') await assertDriveFolder(values.drive_folder_id);
    const doc = await MediaFolderModel.create({
      ...values,
      parent_id: parent?._id ?? null,
      created_by: actor.id,
      created_by_name: await auditActorName(actor.id),
      updated_by: actor.id,
    });
    return pubFolder(doc.toObject<MediaFolderDoc>());
  },

  /** Rename; a library folder may change its store, a Drive folder its link. */
  async update(id: string, input: unknown, actor: Actor) {
    const values = parseFolderUpdate(input);
    const doc = await loadFolder(id);
    await assertFits(doc.parent_id, values.name, doc._id);
    const set: Record<string, unknown> = { name: values.name, updated_by: actor.id };
    if (doc.source === 'LIBRARY' && values.storage) set.storage = values.storage;
    if (doc.source === 'DRIVE' && values.drive_url) {
      const driveId = parseDriveFolderId(values.drive_url);
      if (!driveId) throw badField('drive_url', 'Give a Google Drive folder link (or its id).');
      await assertDriveFolder(driveId);
      set.drive_folder_id = driveId;
      set.drive_url = values.drive_url;
    }
    const updated = await MediaFolderModel.findOneAndUpdate({ _id: doc._id, ...LIVE }, { $set: set }, { new: true }).lean<MediaFolderDoc>();
    if (!updated) throw missing();
    return pubFolder(updated, (await countsFor([updated._id]))(updated));
  },

  /**
   * Only an empty folder goes, and it is archived, not erased. A Drive
   * folder is only unlinked: nothing changes in Drive.
   */
  async remove(id: string, actor: Actor) {
    const doc = await loadFolder(id);
    const inside = (await countsFor([doc._id]))(doc);
    if (inside.files > 0 || inside.folders > 0) {
      throw badField('id', `Move or remove what is in the folder first: ${inside.files} files and ${inside.folders} folders.`);
    }
    const result = await MediaFolderModel.updateOne({ _id: doc._id, ...LIVE }, { $set: { archived_at: new Date(), archived_by: actor.id, updated_by: actor.id } });
    if (result.matchedCount === 0) throw missing();
    return true;
  },

  /** What a Drive folder holds right now, or one of its sub-folders. */
  async driveFolder(folderId: string, driveFolderId?: string | null) {
    const doc = await loadFolder(folderId);
    if (doc.source !== 'DRIVE') throw badField('folder_id', 'That folder is a library folder, not a Google Drive folder.');
    return driveListing(doc.drive_folder_id, driveFolderId);
  },

  driveStatus: () => reelService.driveStatus(),
};
