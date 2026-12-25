import { open } from 'node:fs/promises';
import { BYTES_PER_SECOND, WAV_HEADER_BYTES, segmentIndexes, segmentPath } from './segments.ts';

/** What was recorded since the last look. */
export interface Heard {
  seconds: number;
  /** How much of the end of that stretch was silent. */
  quietSeconds: number;
  /** Something louder than silence was in it. */
  loud: boolean;
}

/** 100 ms of 16 kHz mono 16-bit sound. */
const WINDOW_BYTES = BYTES_PER_SECOND / 10;
/** Root mean square below this is the faint hiss of a call nobody speaks in (of 32767 full scale). */
const QUIET_RMS = 100;

function isLoud(window: Buffer): boolean {
  let sum = 0;
  for (let at = 0; at + 1 < window.length; at += 2) sum += window.readInt16LE(at) ** 2;
  return Math.sqrt(sum / (window.length / 2)) >= QUIET_RMS;
}

/** The file from `position` to its end; empty when it is gone or not that long yet. */
async function readFrom(file: string, position: number): Promise<Buffer> {
  const handle = await open(file, 'r').catch(() => null);
  if (!handle) return Buffer.alloc(0);
  try {
    const { size } = await handle.stat();
    const chunk = Buffer.alloc(Math.max(0, size - position));
    const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
    return chunk.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Follows a session's segment files as they grow: each call reports only what is new. */
export function levelMeter(dir: string): () => Promise<Heard> {
  let index = 0;
  let position = WAV_HEADER_BYTES;
  return async () => {
    const indexes = (await segmentIndexes(dir)).filter((found) => found >= index);
    let bytes = 0;
    let quiet = 0;
    let loud = false;
    for (const [order, found] of indexes.entries()) {
      if (found !== index) {
        index = found;
        position = WAV_HEADER_BYTES;
      }
      const data = await readFrom(segmentPath(dir, found), position);
      // The newest segment is still growing: a window that is not full yet waits for the next look.
      const finished = order < indexes.length - 1;
      const usable = finished ? data.length : data.length - (data.length % WINDOW_BYTES);
      for (let start = 0; start < usable; start += WINDOW_BYTES) {
        const window = data.subarray(start, Math.min(start + WINDOW_BYTES, usable));
        const heard = isLoud(window);
        loud ||= heard;
        quiet = heard ? 0 : quiet + window.length;
        bytes += window.length;
      }
      position += usable;
    }
    return { seconds: bytes / BYTES_PER_SECOND, quietSeconds: quiet / BYTES_PER_SECOND, loud };
  };
}
