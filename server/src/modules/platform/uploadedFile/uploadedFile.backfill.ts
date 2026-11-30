import path from 'node:path';
import type { AnyBulkWriteOperation } from 'mongoose';
import { logs } from '@observability/log';
import { mediaLibraryService, type MediaItem } from '@modules/platform/upload/mediaLibrary.service';
import { MediaFileEventModel, MediaFileModel, type IMediaFile } from './uploadedFile.model';
import { recordFields } from './uploadedFile.recorder';

/**
 * Bring the files that were on ImageKit before the record existed into it.
 *
 * Pages through the ImageKit Media API (1000 a call, oldest first) and adds a
 * BACKFILL record for every file not recorded yet. Idempotent by file id: each
 * write is an upsert that only inserts, so running it twice — or alongside a
 * live upload of the same file — adds nothing the second time. Private files
 * are never listed by the library, so they are never backfilled.
 */

const PAGE = 1000;
/** A ceiling on one run (500k files), so a runaway listing cannot hold the request forever. */
const MAX_PAGES = 500;

function operationFor(item: MediaItem): AnyBulkWriteOperation<IMediaFile> {
  const createdAt = item.createdAt ? new Date(item.createdAt) : null;
  const fields = recordFields({
    store: 'IMAGEKIT',
    url: item.url,
    fileId: item.fileId,
    fileName: item.name,
    folder: path.posix.dirname(item.filePath || '/'),
    mimeType: item.mime,
    sizeBytes: item.size,
    width: item.width,
    height: item.height,
    meta: { source: 'BACKFILL', surface: 'SYSTEM' },
    createdAt: createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt : null,
  });
  return {
    updateOne: {
      filter: { store: 'IMAGEKIT', file_id: item.fileId },
      update: { $setOnInsert: fields },
      upsert: true,
      timestamps: !fields.created_at,
    },
  };
}

/** One page: upsert what is new and give each new record its BACKFILLED event. */
async function backfillPage(items: MediaItem[], actorId: string): Promise<number> {
  const files = items.filter((item) => item.type === 'file' && item.fileId && item.url);
  if (!files.length) return 0;
  const result = await MediaFileModel.bulkWrite(files.map(operationFor), { ordered: false });
  const added = Object.values(result.upsertedIds ?? {}).map(String);
  if (added.length) {
    await MediaFileEventModel.insertMany(
      added.map((id) => ({ file_id: id, action: 'BACKFILLED', actor_id: actorId, origin: '', surface: 'SYSTEM', note: '' }))
    );
  }
  return added.length;
}

export async function backfillUploadedFiles(actorId: string): Promise<{ scanned: number; added: number }> {
  let scanned = 0;
  let added = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { items, fetched } = await mediaLibraryService.listPage({ skip: page * PAGE, limit: PAGE, sort: 'ASC_CREATED' });
    scanned += items.filter((item) => item.type === 'file').length;
    added += await backfillPage(items, actorId);
    // Compared with what ImageKit sent, not what survived the private filter.
    if (fetched < PAGE) break;
  }
  logs.server.warn('uploadedFile', 'backfill', { userId: actorId, scanned, added });
  return { scanned, added };
}
