import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectAab, loadAlignments, PAGE_ALIGN } from '../../aabInspect';
import { makeElf32, makeElf64, makeZip } from '../support/zipFixture';

const LOAD = 1;
const NOTE = 4;

describe('loadAlignments', () => {
  it('reads the alignment of each LOAD segment of a 64-bit library and skips the others', () => {
    expect(loadAlignments(makeElf64([[LOAD, 16384], [NOTE, 4], [LOAD, 4096]]))).toEqual([16384, 4096]);
  });

  it('reads the older 32-bit layout', () => {
    expect(loadAlignments(makeElf32([[LOAD, 4096]]))).toEqual([4096]);
  });

  it.each([
    ['something that is not an ELF file', Buffer.alloc(200)],
    ['a header cut short', Buffer.alloc(10)],
    ['program headers beyond what was read', makeElf64([[LOAD, 16384]]).subarray(0, 70)],
  ])('is null for %s', (_name, bytes) => {
    expect(loadAlignments(bytes)).toBeNull();
  });

  it('is null when the header says its program headers have no size', () => {
    const elf = makeElf64([[LOAD, 16384]]);
    elf.writeUInt16LE(0, 0x36);
    expect(loadAlignments(elf)).toBeNull();
  });
});

describe('inspectAab', () => {
  let dir = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aab-'));
  });
  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const write = (name: string, bytes: Buffer) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, bytes);
    return file;
  };

  it('reports each arm64 library by its smallest LOAD alignment, stored or deflated, and ignores other ABIs', async () => {
    const file = write(
      'app.aab',
      makeZip([
        { name: 'base/lib/arm64-v8a/libgood.so', data: makeElf64([[LOAD, PAGE_ALIGN], [LOAD, 65536]]) },
        { name: 'base/lib/arm64-v8a/libold.so', data: makeElf64([[LOAD, 4096]]), method: 0 },
        { name: 'feature/lib/arm64-v8a/libfeature.so', data: makeElf64([[LOAD, 4096]]) },
        { name: 'base/lib/armeabi-v7a/libarm32.so', data: makeElf64([[LOAD, 4096]]) },
        { name: 'base/lib/arm64-v8a/libnoload.so', data: makeElf64([[NOTE, 4]]) },
        { name: 'base/lib/arm64-v8a/libbroken.so', data: Buffer.from('not elf at all'.repeat(10)) },
        { name: 'base/dex/classes.dex', data: Buffer.from('dex') },
      ])
    );
    const report = await inspectAab(file);
    expect(report.libs).toEqual([
      { name: 'base/lib/arm64-v8a/libgood.so', align: PAGE_ALIGN },
      { name: 'base/lib/arm64-v8a/libold.so', align: 4096 },
      { name: 'feature/lib/arm64-v8a/libfeature.so', align: 4096 },
      { name: 'base/lib/arm64-v8a/libnoload.so', align: null },
      { name: 'base/lib/arm64-v8a/libbroken.so', align: null },
    ]);
    expect(report.adId).toBeNull();
  });

  it('finds the archive end through a trailing comment', async () => {
    const file = write('c.aab', makeZip([{ name: 'base/manifest/AndroidManifest.xml', data: Buffer.from('plain') }], { comment: 'signed by the build' }));
    expect((await inspectAab(file)).adId).toBe(false);
  });

  it('reads the header of a library whose compressed bytes run far past what is read', async () => {
    // Random padding does not compress, so the deflate stream is cut well before its end.
    const big = makeElf64([[LOAD, 4096]], 0).length + 600_000;
    const elf = Buffer.concat([makeElf64([[LOAD, 4096]]), crypto.randomBytes(big)]);
    const file = write('big.aab', makeZip([{ name: 'base/lib/arm64-v8a/libbig.so', data: elf }]));
    expect((await inspectAab(file)).libs).toEqual([{ name: 'base/lib/arm64-v8a/libbig.so', align: 4096 }]);
  });

  it.each([
    ['declares', 'a <uses-permission name="com.google.android.gms.permission.AD_ID"/> here', true],
    ['does not declare', '<uses-permission name="android.permission.INTERNET"/>', false],
  ])('says whether the base manifest %s the Advertising ID permission', async (_word, manifest, expected) => {
    const file = write('m.aab', makeZip([{ name: 'base/manifest/AndroidManifest.xml', data: Buffer.from(manifest) }]));
    expect((await inspectAab(file)).adId).toBe(expected);
  });

  it('refuses a file that is not a zip, a zip64 archive, and an entry with no header', async () => {
    await expect(inspectAab(write('plain.aab', Buffer.from('hello')))).rejects.toThrow('not a zip archive');
    await expect(inspectAab(write('z64.aab', makeZip([{ name: 'a', data: Buffer.from('x') }], { zip64: true })))).rejects.toThrow('Zip64');
    const bad = write('bad.aab', makeZip([{ name: 'base/lib/arm64-v8a/liba.so', data: makeElf64([[LOAD, 4096]]) }], { badLocal: true }));
    await expect(inspectAab(bad)).rejects.toThrow('has no readable header');
  });

  it('reads a bundle once however often it is asked, and again after a failed read', async () => {
    const file = write('memo.aab', makeZip([{ name: 'base/manifest/AndroidManifest.xml', data: Buffer.from('x') }]));
    const open = jest.spyOn(fs.promises, 'open');
    open.mockRejectedValueOnce(new Error('disk hiccup'));
    await expect(inspectAab(file)).rejects.toThrow('disk hiccup');
    const [first, second] = await Promise.all([inspectAab(file), inspectAab(file)]);
    expect(first).toBe(second);
    expect(open).toHaveBeenCalledTimes(2);
    await inspectAab(file);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('keeps only the latest few bundles', async () => {
    const files = Array.from({ length: 10 }, (_, i) => write(`m${i}.aab`, makeZip([{ name: `base/x${i}`, data: Buffer.from('x') }])));
    for (const file of files) await inspectAab(file);
    const open = jest.spyOn(fs.promises, 'open');
    await inspectAab(files[9]);
    expect(open).not.toHaveBeenCalled();
    await inspectAab(files[0]);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
