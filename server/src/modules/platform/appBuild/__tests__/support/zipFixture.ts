import zlib from 'node:zlib';

/** Zip and ELF bytes made by hand, so tests read real archive structures without a zip library. */

export interface FixtureEntry {
  name: string;
  data: Buffer;
  /** 0 stores the bytes, 8 deflates them. */
  method?: 0 | 8;
}

export function makeZip(entries: FixtureEntry[], { zip64 = false, badLocal = false, comment = '' }: { zip64?: boolean; badLocal?: boolean; comment?: string } = {}): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const method = entry.method ?? 8;
    const body = method === 8 ? zlib.deflateRawSync(entry.data) : entry.data;
    const name = Buffer.from(entry.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(badLocal ? 0 : 0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(zip64 ? 0xffffffff : offset, 16);
  end.writeUInt16LE(comment.length, 20);
  return Buffer.concat([...locals, directory, end, Buffer.from(comment)]);
}

/** A 64-bit little-endian ELF whose program headers carry these [type, alignment] pairs. */
export function makeElf64(segments: [number, number][], padding = 0): Buffer {
  const head = Buffer.alloc(64 + segments.length * 56);
  head.writeUInt32BE(0x7f454c46, 0);
  head[4] = 2;
  head[5] = 1;
  head.writeBigUInt64LE(64n, 0x20);
  head.writeUInt16LE(56, 0x36);
  head.writeUInt16LE(segments.length, 0x38);
  segments.forEach(([type, align], i) => {
    head.writeUInt32LE(type, 64 + i * 56);
    head.writeBigUInt64LE(BigInt(align), 64 + i * 56 + 48);
  });
  return Buffer.concat([head, Buffer.alloc(padding)]);
}

/** A 32-bit little-endian ELF, the older layout. */
export function makeElf32(segments: [number, number][]): Buffer {
  const head = Buffer.alloc(52 + segments.length * 32);
  head.writeUInt32BE(0x7f454c46, 0);
  head[4] = 1;
  head[5] = 1;
  head.writeUInt32LE(52, 0x1c);
  head.writeUInt16LE(32, 0x2a);
  head.writeUInt16LE(segments.length, 0x2c);
  segments.forEach(([type, align], i) => {
    head.writeUInt32LE(type, 52 + i * 32);
    head.writeUInt32LE(align, 52 + i * 32 + 28);
  });
  return head;
}
