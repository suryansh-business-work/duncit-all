import mongoose from 'mongoose';
import { GraphQLError } from 'graphql';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { trimTrailingSlash } from '@utils/url';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { mediaLibraryService } from '@modules/platform/upload/mediaLibrary.service';
import { isPrivateUploadFolder, resolveUploadFolder } from '@modules/platform/upload/uploadFolder';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { UPLOAD_TICKET_TTL_MS, issueUploadTicket } from '@modules/platform/upload/uploadTicket';
import { deleteVpsFile, vpsNameFromFileId } from '@modules/platform/upload/vpsMediaStore';
import { MediaFileEventModel, MediaFileModel, type IMediaFile, type MediaFileSource } from './uploadedFile.model';
import { appendFileEvent, markRecordDeleted, type DeleteAttribution } from './uploadedFile.recorder';
import type { UploadRecordMeta } from './uploadedFile.origin';
import { namesFor, toPubEvent, toPubFiles } from './uploadedFile.pub';

/**
 * The Uploads portal's reads and acts on one file: the table, a file with its
 * history, deleting it from its store, re-running its AI check, and handing an
 * MCP client or a script a one-time link to upload through.
 */

const MAX_REASON = 500;

const badInput = (field: string, message: string) =>
  new GraphQLError(`${field}: ${message}`, { extensions: { code: 'BAD_USER_INPUT', field } });

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['file_name', 'folder', 'url', 'file_id', 'origin', 'mime_type'],
  sortFields: {
    created_at: 'created_at',
    size_bytes: 'size_bytes',
    file_name: 'file_name',
    folder: 'folder',
    store: 'store',
    kind: 'kind',
    status: 'status',
    source: 'source',
    surface: 'surface',
    origin: 'origin',
    deleted_at: 'deleted_at',
  },
  filterFields: {
    store: { type: 'enum' },
    kind: { type: 'enum' },
    status: { type: 'enum' },
    source: { type: 'enum' },
    surface: { type: 'enum' },
    folder: { type: 'string' },
    origin: { type: 'string' },
    mime_type: { type: 'string' },
    file_name: { type: 'string' },
    uploaded_by: { path: 'uploaded_by_id', type: 'string' },
    size_bytes: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export async function loadRecord(id: string): Promise<IMediaFile> {
  const doc = mongoose.isValidObjectId(id) ? await MediaFileModel.findById(id) : null;
  if (!doc) throw new GraphQLError('That file is not in the uploads record.', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

async function pubOne(doc: IMediaFile) {
  const [file] = await toPubFiles([doc]);
  return file;
}

/**
 * Files another feature owns and keeps its own row for: deleting one here would
 * leave that row pointing at nothing, so it is deleted where it was made.
 */
const OWNED_ELSEWHERE: Partial<Record<MediaFileSource, string>> = {
  REEL_EXPORT: 'This file belongs to a reel export; delete it from Reel Studio.',
  APP_BUILD: 'This file belongs to an app build; delete it from Tech portal > App builds.',
};

/** Remove the stored bytes of a record from the store that holds them. */
async function deleteStoredCopy(doc: IMediaFile): Promise<void> {
  const owner = OWNED_ELSEWHERE[doc.source];
  if (owner) throw badInput('id', owner);
  if (doc.store === 'IMAGEKIT') {
    if (doc.file_id) await mediaLibraryService.removeOne(doc.file_id);
    return;
  }
  const name = vpsNameFromFileId(doc.file_id);
  if (!name) throw badInput('id', 'This file has no stored copy the Uploads portal can delete.');
  await deleteVpsFile(name);
}

export const uploadedFileService = {
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IMediaFile>(MediaFileModel, {}, input, TABLE_CONFIG);
    return { rows: await toPubFiles(docs), total, page, page_size };
  },

  async detail(id: string) {
    const doc = await loadRecord(id);
    const events = await MediaFileEventModel.find({ file_id: doc._id }).sort({ created_at: 1, _id: 1 }).limit(500).lean();
    const names = await namesFor(events.map((e) => e.actor_id));
    return { file: await pubOne(doc), events: events.map((e) => toPubEvent(e, names)) };
  },

  /**
   * Delete a file from its store and mark its record DELETED with the reason.
   * The bytes go first: a record is never marked deleted while its file is
   * still being served. A file its store no longer has is still marked.
   */
  async remove(id: string, reason: string, who: DeleteAttribution) {
    const why = reason.trim();
    if (!why) throw badInput('reason', 'Say why the file is being deleted.');
    if (why.length > MAX_REASON) throw badInput('reason', `Keep the reason under ${MAX_REASON} characters.`);
    const doc = await loadRecord(id);
    if (doc.status === 'DELETED') return pubOne(doc);
    await deleteStoredCopy(doc);
    logs.server.warn('uploadedFile', 'delete', { userId: who.actorId, id, store: doc.store, file_id: doc.file_id });
    const marked = await markRecordDeleted({ _id: doc._id }, { ...who, reason: why });
    return pubOne(marked ?? (await loadRecord(id)));
  },

  /** Run the AI image check again. Images only, never a private or deleted file. */
  async rescan(id: string, who: { actorId: string; origin?: string; surface?: string }) {
    const doc = await loadRecord(id);
    if (doc.kind !== 'IMAGE') throw badInput('id', 'Only images are checked by AI Monitoring.');
    if (doc.status === 'DELETED') throw badInput('id', 'This file was deleted.');
    if (isPrivateUploadFolder(doc.folder)) throw badInput('id', 'Private files are never sent to AI Monitoring.');
    await mediaScanService.rescan({
      url: doc.url,
      fileName: doc.file_name,
      folder: doc.folder,
      surface: doc.surface,
      userId: who.actorId,
    });
    await appendFileEvent({ fileId: String(doc._id), action: 'RESCANNED', ...who });
    return pubOne(doc);
  },

  /**
   * A one-time link (10 minutes) to POST one file as multipart field `file` —
   * for MCP clients, curl and scripts. The folder is fixed on the pass like the
   * browser's, and the upload is attributed to whoever asked for the link.
   */
  async createUploadLink(input: {
    userId: string;
    folder?: string | null;
    fileName?: string | null;
    surface?: string | null;
    meta: UploadRecordMeta;
  }) {
    const folder = resolveUploadFolder(input.folder, { userId: input.userId });
    const asked = (input.surface ?? '').trim().toUpperCase();
    // Upload Settings know three surfaces; a link asked for by a tool is a staff upload.
    const settingsSurface = ['PORTALS', 'MOBILE', 'MWEB'].includes(asked) ? asked : 'PORTALS';
    const ticket = issueUploadTicket(input.userId, folder, 'imagekit', settingsSurface, '', {
      origin: input.meta.origin,
      source: input.meta.source,
      surface: input.meta.surface || settingsSurface,
    });
    const params = new URLSearchParams({ ticket });
    const fileName = (input.fileName ?? '').trim().slice(0, 120);
    if (fileName) params.set('fileName', fileName);
    const { serverUrl } = await getUrlConfigs();
    const uploadUrl = `${trimTrailingSlash(serverUrl)}/upload?${params.toString()}`;
    return {
      upload_url: uploadUrl,
      expires_at: new Date(Date.now() + UPLOAD_TICKET_TTL_MS).toISOString(),
      max_bytes: UPLOAD_MAX_BYTES,
      curl_example: `curl -F "file=@<path>" "${uploadUrl}"`,
    };
  },
};
