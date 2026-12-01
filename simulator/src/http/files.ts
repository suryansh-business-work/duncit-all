import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type http from 'node:http';
import { pipeline } from 'node:stream/promises';
import type { FrameCapture } from '../browser/capture.ts';
import { notFound } from '../errors.ts';

/** Sends one file this worker made. The path is always the worker's own, never the caller's. */
export async function sendFile(res: http.ServerResponse, file: string, type: string): Promise<void> {
  const facts = await stat(file).catch(() => null);
  if (!facts?.isFile()) throw notFound('File');
  res.writeHead(200, { 'content-type': type, 'content-length': facts.size, 'cache-control': 'no-store' });
  await pipeline(createReadStream(file), res);
}

const MAX_PENDING = 2 * 1024 * 1024;

/**
 * The live picture as a stream of length-prefixed JPEGs, at most `fps` a
 * second. A watcher that cannot keep up misses frames; it never makes the
 * worker hold them.
 */
export function streamFrames(res: http.ServerResponse, capture: FrameCapture, fps: number): void {
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
  let pending: Buffer | null = null;
  const flush = (): void => {
    if (!pending || res.writableLength > MAX_PENDING) return;
    const header = Buffer.alloc(4);
    header.writeUInt32BE(pending.length);
    res.write(Buffer.concat([header, pending]));
    pending = null;
  };
  const off = capture.subscribe((frame) => {
    pending = frame;
  });
  flush();
  const timer = setInterval(flush, 1000 / fps);
  res.once('close', () => {
    clearInterval(timer);
    off();
  });
}
