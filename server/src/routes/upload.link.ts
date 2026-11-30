import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logs } from '@observability/log';
import { uploadSessionService } from '@modules/platform/uploadedFile/uploadSession.service';
import type { IUploadSession } from '@modules/platform/uploadedFile/uploadSession.model';
import { queryText, spoolFilePart } from './upload.spool';

/**
 * A file sent to a one-time upload link (createUploadLink): curl, a script, the
 * Uploads console. The reply is the stored file — its permanent `public_url`,
 * never the link it was sent to.
 */

/** The HTTP status for a refusal, by the code the store gave it. */
const STATUS_BY_CODE: Readonly<Record<string, number>> = { BAD_USER_INPUT: 400, STORAGE_FULL: 507 };

function codeOf(error: unknown): string {
  const code = (error as { extensions?: { code?: unknown } } | null)?.extensions?.code;
  return typeof code === 'string' ? code : '';
}

async function refuse(res: Response, session: IUploadSession, status: number, message: string): Promise<void> {
  await uploadSessionService.failLink(session, message);
  res.status(status).json({ message });
}

/** The request's file, on disk at `destPath` — or the refusal, already answered. */
async function receive(req: Request, res: Response, session: IUploadSession, destPath: string): Promise<string | null> {
  let spooled: Awaited<ReturnType<typeof spoolFilePart>>;
  try {
    spooled = await spoolFilePart(req, destPath);
  } catch (error) {
    await refuse(res, session, 400, error instanceof Error ? error.message : 'Malformed upload');
    return null;
  }
  if (!spooled || spooled.bytes === 0) {
    await refuse(res, session, 400, 'No file received');
    return null;
  }
  if (spooled.tooLarge) {
    await refuse(res, session, 413, 'That file is too large to upload');
    return null;
  }
  return queryText(req.query.fileName).trim() || spooled.fileName;
}

export async function receiveLinkUpload(req: Request, res: Response): Promise<void> {
  const session = await uploadSessionService.claimLink(queryText(req.query.ticket)).catch((error: unknown) => {
    logs.server.error('upload', 'claimLink', { error });
    return null;
  });
  // Unknown, spent and expired get the same answer on purpose: telling them
  // apart tells someone guessing which half of the guess was right.
  if (!session) {
    res.status(401).json({ message: 'This upload link is no longer valid. Try again.' });
    return;
  }
  const destPath = path.join(os.tmpdir(), `duncit-upload-${crypto.randomUUID()}`);
  try {
    const fileName = await receive(req, res, session, destPath);
    if (fileName === null) return;
    res.json(await uploadSessionService.finishLink(session, destPath, fileName));
  } catch (error) {
    const status = STATUS_BY_CODE[codeOf(error)] ?? 502;
    if (status === 502) logs.server.error('upload', 'link', { error, userId: session.user_id });
    if (!res.headersSent) res.status(status).json({ message: error instanceof Error ? error.message : 'Upload failed' });
  } finally {
    await fs.promises.unlink(destPath).catch(() => undefined);
  }
}
