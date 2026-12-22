import fs from 'node:fs';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

/**
 * Reading an Android App Bundle without unpacking it: a bundle is a zip, so the
 * central directory says where each file starts, and only the bytes a check
 * needs are read. Two things are looked at:
 *
 *  - the ELF program headers of every arm64 native library, because Google Play
 *    refuses an update whose LOAD segments are aligned to less than 16 KB;
 *  - whether the base manifest asks for the Advertising ID permission, which
 *    has to agree with the Advertising ID answer given in the Play Console.
 *
 * Reads only, and never the whole file: a bundle runs to tens of megabytes.
 */

export const PAGE_ALIGN = 16384;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
/** The end-of-central-directory record is within the last 64 KB plus its own 22 bytes. */
const EOCD_WINDOW = 65_557;
/** The ELF header and program headers sit in the first few hundred bytes of a library. */
const ELF_PREFIX = 262_144;
const ARM64_LIB = /(^|\/)lib\/arm64-v8a\/[^/]+\.so$/;
const MANIFEST = 'base/manifest/AndroidManifest.xml';
const AD_ID_PERMISSION = 'com.google.android.gms.permission.AD_ID';
const PT_LOAD = 1;
const MEMO_LIMIT = 8;

const inflateRaw = promisify<Buffer, zlib.ZlibOptions, Buffer>(zlib.inflateRaw);

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

export interface AabLib {
  name: string;
  /** The smallest alignment among its LOAD segments; null when its header could not be read. */
  align: number | null;
}

export interface AabReport {
  libs: AabLib[];
  /** Whether the base manifest declares the Advertising ID permission; null when the manifest was not found. */
  adId: boolean | null;
}

async function readAt(file: fs.promises.FileHandle, position: number, length: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await file.read(buffer, 0, length, position);
  return buffer.subarray(0, bytesRead);
}

async function centralDirectory(file: fs.promises.FileHandle, size: number): Promise<ZipEntry[]> {
  const window = Math.min(size, EOCD_WINDOW);
  const tail = await readAt(file, size - window, window);
  let at = tail.length - 22;
  while (at >= 0 && tail.readUInt32LE(at) !== EOCD_SIGNATURE) at -= 1;
  if (at < 0) throw new Error('This file is not a zip archive.');
  const count = tail.readUInt16LE(at + 10);
  const length = tail.readUInt32LE(at + 12);
  const offset = tail.readUInt32LE(at + 16);
  if (count === 0xffff || length === 0xffffffff || offset === 0xffffffff) throw new Error('Zip64 archives are not read.');
  const directory = await readAt(file, offset, length);
  const entries: ZipEntry[] = [];
  let cursor = 0;
  while (cursor + 46 <= directory.length && directory.readUInt32LE(cursor) === CENTRAL_SIGNATURE) {
    const nameLength = directory.readUInt16LE(cursor + 28);
    const extraLength = directory.readUInt16LE(cursor + 30);
    const commentLength = directory.readUInt16LE(cursor + 32);
    entries.push({
      name: directory.toString('utf8', cursor + 46, cursor + 46 + nameLength),
      method: directory.readUInt16LE(cursor + 10),
      compressedSize: directory.readUInt32LE(cursor + 20),
      localOffset: directory.readUInt32LE(cursor + 42),
    });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** The first bytes of an entry, decompressed. A deflate stream cut short still yields what came before the cut. */
async function entryHead(file: fs.promises.FileHandle, entry: ZipEntry, limit: number): Promise<Buffer> {
  const local = await readAt(file, entry.localOffset, 30);
  if (local.length < 30 || local.readUInt32LE(0) !== LOCAL_SIGNATURE) throw new Error(`${entry.name} has no readable header.`);
  const start = entry.localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  const raw = await readAt(file, start, Math.min(entry.compressedSize, limit));
  if (entry.method === 0) return raw;
  return inflateRaw(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH });
}

/** The alignment of each LOAD segment of an ELF file, or null when the header is not an ELF or is cut short. */
export function loadAlignments(head: Buffer): number[] | null {
  if (head.length < 64 || head.readUInt32BE(0) !== 0x7f454c46) return null;
  const wide = head[4] === 2;
  const headerAt = wide ? Number(head.readBigUInt64LE(0x20)) : head.readUInt32LE(0x1c);
  const size = head.readUInt16LE(wide ? 0x36 : 0x2a);
  const count = head.readUInt16LE(wide ? 0x38 : 0x2c);
  if (size === 0 || headerAt + size * count > head.length) return null;
  const aligns: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const at = headerAt + i * size;
    if (head.readUInt32LE(at) !== PT_LOAD) continue;
    aligns.push(wide ? Number(head.readBigUInt64LE(at + 48)) : head.readUInt32LE(at + 28));
  }
  return aligns;
}

async function libOf(file: fs.promises.FileHandle, entry: ZipEntry): Promise<AabLib> {
  const aligns = loadAlignments(await entryHead(file, entry, ELF_PREFIX));
  return { name: entry.name, align: aligns && aligns.length > 0 ? Math.min(...aligns) : null };
}

async function inspect(path: string): Promise<AabReport> {
  const file = await fs.promises.open(path, 'r');
  try {
    const { size } = await file.stat();
    const entries = await centralDirectory(file, size);
    const libs = await Promise.all(entries.filter((e) => ARM64_LIB.test(e.name)).map((e) => libOf(file, e)));
    const manifest = entries.find((e) => e.name === MANIFEST);
    const adId = manifest ? (await entryHead(file, manifest, Number.MAX_SAFE_INTEGER)).includes(AD_ID_PERMISSION) : null;
    return { libs, adId };
  } finally {
    await file.close();
  }
}

/** A bundle is looked at once however many checks ask: the answer is kept per file, size and time. */
const memo = new Map<string, Promise<AabReport>>();

export async function inspectAab(path: string): Promise<AabReport> {
  const { size, mtimeMs } = await fs.promises.stat(path);
  const key = `${path}:${size}:${mtimeMs}`;
  const known = memo.get(key);
  if (known) return known;
  const report = inspect(path);
  memo.set(key, report);
  // A failed read is not worth keeping, and the list stays short.
  report.catch(() => memo.delete(key));
  if (memo.size > MEMO_LIMIT) memo.delete(memo.keys().next().value as string);
  return report;
}
