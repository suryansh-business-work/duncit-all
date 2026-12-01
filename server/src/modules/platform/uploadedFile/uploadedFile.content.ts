import { randomUUID } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { MediaVisibility, UploadStorage } from '@modules/platform/upload/mediaStore';
import { resolveUploadFolder } from '@modules/platform/upload/uploadFolder';
import { badUploadInput, cleanFileName, decodeBase64 } from './uploadedFile.input';
import type { UploadRecordMeta } from './uploadedFile.origin';
import { storeManagedUpload, type StoredUpload } from './uploadedFile.store';

/**
 * A whole file sent as base64 — what an AI client that cannot reach the
 * internet can still do, since the content rides inside the MCP call itself.
 * Spooled to disk and stored like any other managed upload.
 */

/** The most one call may carry; the same file size the MCP argument limit allows. */
export const MAX_CONTENT_BYTES = 10 * 1024 * 1024;

/** Content uploads are staff uploads: the PORTALS Upload Settings apply. */
const CONTENT_SURFACE = 'PORTALS';

export async function uploadFileContent(input: {
  base64: string;
  fileName: string;
  mimeType?: string | null;
  folder?: string | null;
  storage?: UploadStorage | null;
  visibility?: MediaVisibility | null;
  description?: string | null;
  userId: string;
  meta: UploadRecordMeta;
}): Promise<StoredUpload> {
  const fileName = cleanFileName(input.fileName);
  if (!fileName) throw badUploadInput('file_name', 'Give the file a name with its extension.');
  const bytes = decodeBase64('file_base64', input.base64, MAX_CONTENT_BYTES);
  const declared = /^data:([\w.+-]+\/[\w.+-]+);/.exec(input.base64)?.[1];
  const tmp = path.join(os.tmpdir(), `duncit-content-${randomUUID()}`);
  try {
    await fsp.writeFile(tmp, bytes);
    return await storeManagedUpload({
      filePath: tmp,
      fileName,
      mimeType: input.mimeType ?? declared,
      folder: resolveUploadFolder(input.folder, { userId: input.userId }),
      storage: input.storage,
      visibility: input.visibility,
      description: input.description,
      surface: CONTENT_SURFACE,
      userId: input.userId,
      meta: input.meta,
    });
  } finally {
    await fsp.unlink(tmp).catch(() => undefined);
  }
}
