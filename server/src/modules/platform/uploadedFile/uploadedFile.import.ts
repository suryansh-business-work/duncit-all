import { randomUUID } from 'node:crypto';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GraphQLError } from 'graphql';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import { extensionForMime, extensionOf } from '@modules/platform/upload/mediaKind';
import { decodePath } from '@modules/platform/upload/mediaUrl';
import { downloadToFile, publicHttpsUrl } from '@modules/platform/upload/safeDownload';
import { uploadCapBytes, uploadSpooledFileToImagekit, type ImagekitUploadResult } from '@modules/platform/upload/upload.service';
import { isPrivateUploadFolder, resolveUploadFolder } from '@modules/platform/upload/uploadFolder';
import type { UploadRecordMeta } from './uploadedFile.origin';

/**
 * Copy a file from a public https link into the media store — ImageKit, or the
 * VPS store when it is over ImageKit's 20 MiB ceiling — on an Uploads operator's
 * (or their AI client's) say-so.
 *
 * SSRF-safe (safeDownload.ts): https only, public addresses only, every redirect
 * re-checked. The size cap is the Upload Settings one for the file's kind, known
 * once the response names its type, and the stored copy goes through the same
 * spooled-upload path as a picked file: format rules, compression, AI scan.
 */

/** Imports are staff uploads: the PORTALS Upload Settings apply. */
const IMPORT_SURFACE = 'PORTALS';

const cleanName = (name: string | null | undefined): string =>
  (name ?? '').trim().replace(/[^\w.-]/g, '_').replace(/^\.+/, '').slice(0, 120);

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
  userId: string;
  meta: UploadRecordMeta;
}): Promise<ImagekitUploadResult> {
  const url = publicHttpsUrl(input.url);
  const folder = resolveUploadFolder(input.folder, { userId: input.userId });
  const requested =
    cleanName(input.fileName) || cleanName(decodePath(path.posix.basename(url.pathname))) || `import-${Date.now()}`;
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
    const { uploaded, fileName: stored, isImage } = await uploadSpooledFileToImagekit({
      filePath: tmp,
      fileName,
      bytes: got.bytes,
      folder,
      surface: IMPORT_SURFACE,
      meta: { ...input.meta, source: input.meta.source === 'MCP' ? 'MCP' : 'IMPORT', imported: true, mimeType: got.contentType },
    });
    // Best-effort AI image monitoring, as for every other way an image comes in.
    if (isImage && !isPrivateUploadFolder(folder)) {
      mediaScanService
        .record({ url: uploaded.url, fileName: stored, folder, surface: IMPORT_SURFACE, userId: input.userId })
        .catch(() => undefined);
    }
    return uploaded;
  } finally {
    await fsp.unlink(tmp).catch(() => undefined);
  }
}
