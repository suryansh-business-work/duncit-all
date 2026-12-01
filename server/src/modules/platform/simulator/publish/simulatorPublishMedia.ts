import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { resolveUploadFolder } from '@modules/platform/upload/uploadFolder';
import { storeManagedUpload } from '@modules/platform/uploadedFile/uploadedFile.store';
import { mediaPath } from '../recordings/simulatorMedia';
import { conflict } from '../simulator.errors';

/**
 * The public copy of an approved video: an ordinary upload, in the Uploads
 * console with its history like any other. The private original stays private.
 */

const FOLDER = '/simulator/published';

export async function publishCopy(fileId: string, fileName: string, mimeType: string, userId: string): Promise<string> {
  const source = mediaPath(fileId);
  if (!source) throw conflict('The finished video is no longer there. Render it again.', 'MEDIA_GONE');
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'simulator-publish-'));
  const filePath = path.join(dir, randomUUID());
  try {
    await fsp.copyFile(source, filePath);
    const stored = await storeManagedUpload({
      filePath,
      fileName,
      mimeType,
      folder: resolveUploadFolder(FOLDER, { userId }),
      storage: 'AUTO',
      visibility: 'PUBLIC',
      description: 'App Web Simulator',
      surface: 'PORTALS',
      userId,
      meta: { userId, surface: 'PORTALS', origin: 'simulator', source: 'UPLOAD' },
    });
    if (!stored.public_url) throw conflict('The store kept no public copy of the video.', 'NO_PUBLIC_COPY');
    return stored.public_url;
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}
