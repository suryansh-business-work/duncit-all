import { Router, type Request, type Response } from 'express';
import busboy from 'busboy';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { logs } from '@observability/log';
import { uploadSpooledFileToImagekit } from '@modules/platform/upload/upload.service';
import { spendUploadTicket } from '@modules/platform/upload/uploadTicket';
import { isPrivateUploadFolder } from '@modules/platform/upload/uploadFolder';
import { mediaScanService } from '@modules/ai/aiMonitoring/aiMonitoring.service';
import {
  artifactUrl,
  ensureArtifactsDir,
  newArtifactDestination,
} from '@modules/platform/upload/buildArtifactStore';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { backupPath, ensureBackupsDir } from '@modules/platform/dbBackup/dbBackup.store';
import { ensureExportsDir, exportFilePath } from '@modules/ai/reel/reel.export.store';
import { recordUploadedFile } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { originFromHeaders, type UploadRecordMeta } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { MEDIA_FILE_SOURCES, type MediaFileSource } from '@modules/platform/uploadedFile/uploadedFile.model';

/**
 * The one route that accepts a file — browser, native app and CI all use it.
 *
 * ImageKit's client upload needs a signature the caller cannot make, so it is
 * handed a public key and a signed token instead. That only works while the two
 * keys are a matched pair, and when they are not, ImageKit answers every upload
 * with "invalid signature parameter" and nothing else. This route removes the
 * mechanism: the file comes here and the server uploads it with the private key
 * over Basic auth — the same way it already imports Pexels photos.
 *
 * Multipart, because React Native streams a picked file that way and cannot
 * send a raw body from a URI. Web and CI send the same shape, so there is one
 * path.
 *
 * The body is spooled to a temp file rather than held in memory. A CI build
 * artifact is 60–150 MB; buffering one would cost that much resident memory on
 * the API server — twice, while concatenating chunks — and a couple of
 * concurrent uploads could then push a live process into swap. On disk, peak
 * memory is flat no matter how big the file is.
 */

/** Hard ceiling, shared with nginx. Per-surface Upload Settings gate the rest. */
const MAX_BYTES = UPLOAD_MAX_BYTES;

/** A query parameter as text; a repeated or nested one (an array or object) reads as nothing. */
const queryText = (value: unknown): string => (typeof value === 'string' ? value : '');

interface Spooled {
  fileName: string;
  bytes: number;
  tooLarge: boolean;
}

/**
 * Write the one `file` part to `destPath`, or resolve with nothing if the
 * request carries no file. The caller owns `destPath` so it can always be
 * cleaned up, including when this rejects part-way through.
 */
function spoolFilePart(
  req: Parameters<Parameters<Router['post']>[1]>[0],
  destPath: string
): Promise<Spooled | null> {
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

type UploadTicket = NonNullable<ReturnType<typeof spendUploadTicket>>;

/**
 * Where this ticket's bytes are written.
 *
 * A build artifact is spooled STRAIGHT into the directory it will be served
 * from, so a 100 MB APK is written once. Spooling to tmp and moving would write
 * it twice — and worse, the move would be a cross-device copy: in the container
 * /tmp and the bind-mounted artifacts dir are different mounts, so fs.rename
 * fails there with EXDEV.
 *
 * A database archive lands the same way and for the same reason, except that
 * its name was decided when the pass was issued: the backup row already exists
 * and already points at it. Resolving through backupPath means a tampered
 * destination cannot write outside the directory — null is that refusal.
 */
async function resolveDestination(
  ticket: UploadTicket,
  requestedName: string
): Promise<{ storedName: string; destPath: string } | null> {
  if (ticket.store === 'builds') {
    await ensureArtifactsDir();
    const dest = newArtifactDestination(requestedName || 'artifact');
    return { storedName: dest.name, destPath: dest.path };
  }
  if (ticket.store === 'db-backups') {
    const resolved = backupPath(ticket.destination);
    if (!resolved) return null;
    await ensureBackupsDir();
    return { storedName: ticket.destination, destPath: resolved };
  }
  // A Reel Studio export, like an archive, has its record (and its name) before
  // the bytes arrive; the record is completed by the call the uploader sends next.
  if (ticket.store === 'reel-exports') {
    const resolved = exportFilePath(ticket.destination);
    if (!resolved) return null;
    await ensureExportsDir();
    return { storedName: ticket.destination, destPath: resolved };
  }
  return {
    storedName: '',
    destPath: path.join(os.tmpdir(), `duncit-upload-${crypto.randomUUID()}`),
  };
}

/**
 * Log an image for AI review.
 *
 * Images that come through here (support attachments, native picks) never
 * touched the GraphQL upload path, so this is the only place they can be
 * logged. Without it "every upload is checked" would be true of one of the two
 * routes a file can take. Videos are not AI-reviewed.
 */
function recordImageForReview(ticket: UploadTicket, url: string, fileName: string): void {
  mediaScanService
    .record({ url, fileName, folder: ticket.folder, surface: ticket.surface, userId: ticket.userId })
    .catch(() => undefined);
}

/**
 * Answer an upload the library refused.
 *
 * A file the admin's Upload Settings refuse (too large, a format that is not on
 * the allow-list) is the uploader's problem rather than the upstream's: it comes
 * back as a 400 carrying the reason — the same sentence the GraphQL upload
 * answers with — instead of a 502, which reads as "try again" and never stops
 * being true.
 */
function answerUploadFailure(
  res: Response,
  ticket: UploadTicket,
  error: any,
  fileName: string,
  bytes: number
): void {
  const code = error?.extensions?.code;
  const rejected = code === 'BAD_USER_INPUT';
  if (!rejected) {
    logs.server.error('upload', 'proxy', { error, userId: ticket.userId, fileName, bytes });
  }
  // A full disk is neither the uploader's fault nor a hiccup worth retrying at once.
  const status = code === 'STORAGE_FULL' ? 507 : 502;
  res.status(rejected ? 400 : status).json({ message: error?.message || 'Upload failed' });
}

const isSource = (value: string): value is MediaFileSource => (MEDIA_FILE_SOURCES as readonly string[]).includes(value);

/**
 * How this upload is recorded: as the ticket's issuing call described it
 * (who, which surface, from which host), else from this request's own headers —
 * a browser POST carries its Origin; a native one has none and reads "MOBILE app".
 */
function recordMeta(ticket: UploadTicket, req: Pick<Request, 'headers'>): UploadRecordMeta {
  const surface = ticket.meta.surface || ticket.surface;
  const source = ticket.meta.source ?? '';
  return {
    userId: ticket.userId,
    surface,
    origin: ticket.meta.origin || originFromHeaders(req.headers, surface),
    source: isSource(source) ? source : 'UPLOAD',
  };
}

/** A CI build artifact, already in place on the VPS: recorded as an APP_BUILD from CI. */
function recordBuild(ticket: UploadTicket, url: string, storedName: string, fileName: string, bytes: number): void {
  recordUploadedFile({
    store: 'VPS',
    url,
    fileId: `app-builds/${storedName}`,
    fileName,
    folder: ticket.folder,
    sizeBytes: bytes,
    meta: { userId: ticket.userId, surface: 'SYSTEM', origin: 'ci', source: 'APP_BUILD' },
  });
}

export function buildUploadRouter(): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const ticket = spendUploadTicket(queryText(req.query.ticket));
    // Unknown, spent and expired get the same answer on purpose: telling them
    // apart tells someone guessing which half of the guess was right.
    if (!ticket) {
      res.status(401).json({ message: 'This upload link is no longer valid. Try again.' });
      return;
    }

    const toBuilds = ticket.store === 'builds';
    // Both name their file before the upload and are finished by the caller's next call.
    const toNamedFile = ticket.store === 'db-backups' || ticket.store === 'reel-exports';
    const destination = await resolveDestination(ticket, queryText(req.query.fileName).trim());
    if (!destination) {
      const what = ticket.store === 'reel-exports' ? 'an export' : 'a backup archive';
      res.status(400).json({ message: `That upload link does not name ${what}.` });
      return;
    }
    const { storedName, destPath } = destination;

    let keep = false;
    try {
      let spooled: Spooled | null;
      try {
        spooled = await spoolFilePart(req, destPath);
      } catch (error: any) {
        res.status(400).json({ message: error?.message || 'Malformed upload' });
        return;
      }

      if (!spooled || spooled.bytes === 0) {
        res.status(400).json({ message: 'No file received' });
        return;
      }
      if (spooled.tooLarge) {
        res.status(413).json({ message: 'That file is too large to upload' });
        return;
      }

      const fileName = queryText(req.query.fileName).trim() || spooled.fileName;
      try {
        if (toBuilds) {
          // Already in place. fileId is the on-disk name, which is the handle
          // deleteAppBuild removes it by.
          keep = true;
          const url = await artifactUrl(storedName);
          recordBuild(ticket, url, storedName, fileName, spooled.bytes);
          res.json({ url, fileId: storedName });
          return;
        }
        if (toNamedFile) {
          // In place too, but nothing here reads it: an archive is only a
          // backup once it has been read end to end, which the mutation the
          // caller sends next starts. Until then the row stays RUNNING. An
          // export likewise stays UPLOADING until completeReelExport measures it.
          keep = true;
          res.json({ fileName: storedName });
          return;
        }
        // The surface's admin Upload Settings decide the size cap, the allowed
        // formats and the compression, exactly as they do for the GraphQL upload
        // — the surface rides on the ticket because the raw POST carries nothing
        // else. The folder comes from the ticket too, not the request, or anyone
        // holding a pass could write anywhere in the library.
        // Over ImageKit's 20 MiB ceiling it lands on the VPS media store instead,
        // with the same answer shape; either way it is recorded for the Uploads portal.
        const { uploaded, fileName: storedFileName, isImage } = await uploadSpooledFileToImagekit({
          filePath: destPath,
          fileName,
          bytes: spooled.bytes,
          folder: ticket.folder,
          surface: ticket.surface,
          meta: recordMeta(ticket, req),
        });
        // Private payment evidence is never sent to the AI scan or listed on its dashboard.
        if (isImage && !isPrivateUploadFolder(ticket.folder)) recordImageForReview(ticket, uploaded.url, storedFileName);
        res.json(uploaded);
      } catch (error: any) {
        answerUploadFailure(res, ticket, error, fileName, spooled.bytes);
      }
    } finally {
      // Always, except the one path that means to keep it — an artifact left in
      // the container's tmpdir on every build fills the disk silently, and a
      // half-written one left in the served directory is a broken download.
      if (!keep) await fs.promises.unlink(destPath).catch(() => undefined);
    }
  });

  return router;
}
