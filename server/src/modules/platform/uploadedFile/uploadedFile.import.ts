import { randomUUID } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GraphQLError } from 'graphql';
import { extensionForMime, extensionOf } from '@modules/platform/upload/mediaKind';
import { decodePath } from '@modules/platform/upload/mediaUrl';
import { downloadToFile, publicHttpsUrl } from '@modules/platform/upload/safeDownload';
import type { MediaVisibility, UploadStorage } from '@modules/platform/upload/mediaStore';
import { uploadCapBytes } from '@modules/platform/upload/upload.service';
import { resolveUploadFolder } from '@modules/platform/upload/uploadFolder';
import type { UploadRecordMeta } from './uploadedFile.origin';
import { cleanFileName } from './uploadedFile.input';
import { storeManagedUpload, type StoredUpload } from './uploadedFile.store';

/**
 * Copy a file from a public https link into the media store the caller chose
 * (AUTO: ImageKit, or the VPS store when it is over ImageKit's 20 MiB ceiling),
 * on an Uploads operator's (or their AI client's) say-so.
 *
 * SSRF-safe (safeDownload.ts): https only, public addresses only, every redirect
 * re-checked. The size cap is the Upload Settings one for the file's kind, known
 * once the response names its type, and the stored copy goes through the same
 * managed-upload path (uploadedFile.store.ts): real type, duplicates, record.
 */

/** Imports are staff uploads: the PORTALS Upload Settings apply. */
const IMPORT_SURFACE = 'PORTALS';


/** The name with an extension: its own, else the one the response's type implies. */
export function nameWithExtension(name: string, contentType: string): string {
  if (extensionOf(name)) return name;
  const ext = extensionForMime(contentType);
  return ext ? `${name}.${ext}` : name;
}

export async function importUploadFromUrl(input: {
  url: string;
  folder?: string | null;
  fileName?: string | null;
  storage?: UploadStorage | null;
  visibility?: MediaVisibility | null;
  description?: string | null;
  userId: string;
  meta: UploadRecordMeta;
}): Promise<StoredUpload> {
  const url = publicHttpsUrl(input.url);
  const folder = resolveUploadFolder(input.folder, { userId: input.userId });
  const requested =
    cleanFileName(input.fileName) || cleanFileName(decodePath(path.posix.basename(url.pathname))) || `import-${Date.now()}`;
  let fileName = requested;
  const tmp = path.join(os.tmpdir(), `duncit-import-${randomUUID()}`);
  try {
    const got = await downloadToFile(url, {
      destPath: tmp,
      capFor: (contentType) => {
        fileName = nameWithExtension(requested, contentType);
        return uploadCapBytes(fileName, IMPORT_SURFACE);
      },
    });
    if (!got.bytes) {
      throw new GraphQLError('url: The link returned an empty file.', { extensions: { code: 'BAD_USER_INPUT', field: 'url' } });
    }
    return await storeManagedUpload({
      filePath: tmp,
      fileName,
      mimeType: got.contentType,
      folder,
      storage: input.storage,
      visibility: input.visibility,
      description: input.description,
      surface: IMPORT_SURFACE,
      userId: input.userId,
      meta: { ...input.meta, source: input.meta.source === 'MCP' ? 'MCP' : 'IMPORT', imported: true },
    });
  } finally {
    await fsp.unlink(tmp).catch(() => undefined);
  }
}
