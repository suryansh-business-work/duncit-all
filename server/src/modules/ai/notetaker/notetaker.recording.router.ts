/**
 * GET /upload/notetaker-recording/:id?token=…  the recording as one WAV, to
 * whoever holds the signed link (notetaker.recording). Byte ranges work, so a
 * player can seek; nothing is assembled on disk.
 */
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Router, type Request, type Response } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { logs } from '@observability/log';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import { WAV_HEADER_BYTES, recordingParts, recordingToken, tokenSubject, type RecordingPart } from './notetaker.recording';

const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'cross-origin' };

/** The 44-byte header of 16 kHz mono 16-bit sound, for `dataBytes` of it. */
export function wavHeader(dataBytes: number): Buffer {
  const header = Buffer.alloc(WAV_HEADER_BYTES);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(16_000, 24);
  header.writeUInt32LE(32_000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

/** The first and last byte asked for; null for a range the file does not hold. */
export function byteRange(header: string | undefined, total: number): { start: number; end: number } | null {
  if (!header) return { start: 0, end: total - 1 };
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  return start <= end ? { start, end } : null;
}

/** The bytes start..end of the header followed by every part's sound. */
export async function* wavBytes(parts: readonly RecordingPart[], start: number, end: number): AsyncGenerator<Buffer> {
  const total = parts.reduce((sum, part) => sum + part.bytes, 0);
  if (start < WAV_HEADER_BYTES) yield wavHeader(total).subarray(start, Math.min(end + 1, WAV_HEADER_BYTES));
  let offset = WAV_HEADER_BYTES;
  for (const part of parts) {
    const from = Math.max(start, offset);
    const to = Math.min(end, offset + part.bytes - 1);
    if (from <= to) yield* createReadStream(part.file, { start: WAV_HEADER_BYTES + from - offset, end: WAV_HEADER_BYTES + to - offset });
    offset += part.bytes;
  }
}

/** The same answer for missing, forged and expired: telling them apart helps only someone guessing. */
const notFound = (res: Response) => res.set(NO_STORE).status(404).type('text/plain').send('Not found\n');

async function serve(req: Request, res: Response): Promise<void> {
  const id = String(req.params.id);
  const download = req.query.download === '1';
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const allowed = recordingToken.verify(token) === tokenSubject(id, download) && isObjectIdOrHexString(id);
  const meeting = allowed ? await NotetakerMeetingModel.findById(id).select('segments shared_from').lean<LeanNotetakerMeeting>() : null;
  const parts = meeting ? await recordingParts(meeting) : [];
  if (!parts.length) {
    notFound(res);
    return;
  }
  const total = WAV_HEADER_BYTES + parts.reduce((sum, part) => sum + part.bytes, 0);
  const range = byteRange(req.headers.range, total);
  if (!range) {
    res.set({ ...NO_STORE, 'Content-Range': `bytes */${total}` }).status(416).end();
    return;
  }
  if (download) res.attachment(`meeting-${id}.wav`);
  res.set({ ...NO_STORE, 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Content-Length': String(range.end - range.start + 1) });
  if (req.headers.range) res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${total}`);
  await pipeline(Readable.from(wavBytes(parts, range.start, range.end)), res);
}

export function buildNotetakerRecordingRouter(): Router {
  const router = Router();
  router.get('/:id', (req, res) => {
    serve(req, res).catch((error: unknown) => {
      // Most often a player that hung up part-way; headers are already out by then.
      logs.server.warn('notetaker', 'recording', { error });
      if (!res.headersSent) notFound(res);
    });
  });
  return router;
}
