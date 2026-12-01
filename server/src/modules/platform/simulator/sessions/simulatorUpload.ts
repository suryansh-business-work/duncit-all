import fs from 'node:fs';
import { Readable } from 'node:stream';
import { effectiveVisibility } from '@modules/platform/upload/mediaStore';
import { vpsPathFromFileId } from '@modules/platform/upload/vpsMediaStore';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { badInput, notFound } from '../simulator.errors';
import { workerJson } from '../worker/simulatorWorker.client';

/**
 * A file for an UPLOAD step: one already in the Uploads store, by its id. A
 * private file only ever leaves for the person who uploaded it. No path, link
 * or byte of the caller's own is accepted.
 */

const MAX_BYTES = 50 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 60_000;

/** A name every operating system's file dialog would take. */
const safeName = (name: string): string => name.replaceAll(/[^\w.()-]+/g, '_').replace(/^\.+/, '').slice(-100) || 'file';

async function contentOf(doc: { store: string; file_id: string; url: string }): Promise<Readable> {
  if (doc.store === 'VPS') {
    const file = vpsPathFromFileId(doc.file_id);
    if (!file || !fs.existsSync(file)) throw notFound('file');
    return fs.createReadStream(file);
  }
  const response = await fetch(doc.url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok || !response.body) throw notFound('file');
  return Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
}

/** Puts the file in the session's own spool; the reference an UPLOAD step names. */
export async function sendMediaToSession(mediaId: string, sessionId: string, actor: SimulatorActor): Promise<string> {
  const doc = await MediaFileModel.findOne({ _id: mediaId, status: 'ACTIVE' }).lean();
  const hidden = !doc || (effectiveVisibility(doc.folder, doc.visibility) === 'PRIVATE' && doc.uploaded_by_id !== actor.id);
  if (hidden) throw notFound('file');
  if (doc.size_bytes > MAX_BYTES) throw badInput('A file for an upload step may be at most 50 MB.', 'media_id');
  const stream = await contentOf(doc);
  const { file } = await workerJson<{ file: string }>('browser', `/sessions/${sessionId}/files/${encodeURIComponent(safeName(doc.file_name))}`, {
    method: 'POST',
    stream,
    timeoutMs: FETCH_TIMEOUT_MS,
  });
  return file;
}
