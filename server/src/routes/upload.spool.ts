import type { Request } from 'express';
import busboy from 'busboy';
import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';

/** Taking the one file of a multipart request onto disk — shared by every way the upload route is used. */

/** Hard ceiling, shared with nginx. Per-surface Upload Settings gate the rest. */
const MAX_BYTES = UPLOAD_MAX_BYTES;

/** A query parameter as text; a repeated or nested one (an array or object) reads as nothing. */
export const queryText = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface Spooled {
  fileName: string;
  bytes: number;
  tooLarge: boolean;
}

/**
 * Write the one `file` part to `destPath`, or resolve with nothing if the
 * request carries no file. The caller owns `destPath` so it can always be
 * cleaned up, including when this rejects part-way through.
 */
export function spoolFilePart(req: Request, destPath: string): Promise<Spooled | null> {
  return new Promise((resolve, reject) => {
    let parser: ReturnType<typeof busboy>;
    try {
      parser = busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_BYTES } });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Malformed upload'));
      return;
    }

    let spooled: Spooled | null = null;
    let writing: Promise<void> | null = null;

    parser.on('file', (_name, stream, info) => {
      const entry: Spooled = {
        fileName: info.filename || `upload-${Date.now()}`,
        bytes: 0,
        tooLarge: false,
      };
      spooled = entry;
      // busboy stops feeding at the limit rather than erroring, so the flag is
      // the only way to tell a truncated file from a complete one.
      stream.on('limit', () => {
        entry.tooLarge = true;
      });
      writing = pipeline(stream, fs.createWriteStream(destPath));
    });

    parser.on('error', (err: unknown) =>
      reject(err instanceof Error ? err : new Error('Malformed upload'))
    );
    parser.on('close', () => {
      // busboy closes when the parts are parsed, which is before the write
      // stream has flushed — the file is only whole once the pipeline settles.
      if (!writing || !spooled) {
        resolve(null);
        return;
      }
      const entry = spooled;
      writing
        .then(() => {
          entry.bytes = fs.statSync(destPath).size;
          resolve(entry);
        })
        .catch(reject);
    });
    req.pipe(parser);
  });
}
