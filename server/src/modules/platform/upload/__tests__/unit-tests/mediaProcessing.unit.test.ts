import sharp from 'sharp';
import { getUploadSettingsSafe, isProcessableImage, processImageBytes } from '../../mediaProcessing';

const setting = (over: Record<string, unknown> = {}) =>
  ({
    image_compression_enabled: true,
    image_quality: 80,
    image_max_dimension: 1920,
    crop_presets: [
      { key: 'NO_CROP', label: 'No Crop', width: 0, height: 0, enabled: true },
      { key: 'POD_MOMENT', label: 'Pod Moment', width: 40, height: 40, enabled: true },
      { key: 'DISABLED', label: 'Off', width: 40, height: 40, enabled: false },
    ],
    ...over,
  }) as any;

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } })
    .png()
    .toBuffer();

describe('mediaProcessing', () => {
  it('classifies processable raster formats only', () => {
    expect(isProcessableImage('image/jpeg')).toBe(true);
    expect(isProcessableImage('image/png')).toBe(true);
    expect(isProcessableImage('image/webp')).toBe(true);
    expect(isProcessableImage('image/gif')).toBe(false);
    expect(isProcessableImage('image/svg+xml')).toBe(false);
  });

  it('returns settings null without a DB connection (unit context)', async () => {
    expect(await getUploadSettingsSafe('PORTALS')).toBeNull();
  });

  it('passes GIFs through untouched and skips work when nothing is enabled', async () => {
    const gifBytes = Buffer.from('GIF89a-fake');
    expect(
      await processImageBytes({ fileBytes: gifBytes, mimeType: 'image/gif', setting: setting() }),
    ).toBe(gifBytes);

    const source = await png(100, 50);
    const out = await processImageBytes({
      fileBytes: source,
      mimeType: 'image/png',
      setting: setting({ image_compression_enabled: false }),
    });
    expect(out).toBe(source);
  });

  it('caps the longest edge at image_max_dimension when compressing', async () => {
    const out = await processImageBytes({
      fileBytes: await png(100, 50),
      mimeType: 'image/png',
      setting: setting({ image_max_dimension: 320 }),
    });
    // withoutEnlargement: a 100×50 source stays 100×50 under a 320 cap…
    const small = await sharp(out).metadata();
    expect([small.width, small.height]).toEqual([100, 50]);

    const shrunk = await processImageBytes({
      fileBytes: await png(1000, 500),
      mimeType: 'image/png',
      setting: setting({ image_max_dimension: 320 }),
    });
    // …while a 1000×500 source shrinks to fit inside 320×320.
    const meta = await sharp(shrunk).metadata();
    expect([meta.width, meta.height]).toEqual([320, 160]);
  });

  it('applies the user crop rect (clamped to the source bounds)', async () => {
    const out = await processImageBytes({
      fileBytes: await png(100, 100),
      mimeType: 'image/png',
      setting: setting({ image_compression_enabled: false }),
      crop: { x: 10, y: 10, width: 500, height: 30 },
    });
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([90, 30]);
  });

  it('resizes to an enabled crop preset and ignores disabled ones', async () => {
    const out = await processImageBytes({
      fileBytes: await png(200, 100),
      mimeType: 'image/png',
      setting: setting(),
      cropPresetKey: 'POD_MOMENT',
    });
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([40, 40]);

    const ignored = await processImageBytes({
      fileBytes: await png(200, 100),
      mimeType: 'image/png',
      setting: setting({ image_max_dimension: 320 }),
      cropPresetKey: 'DISABLED',
    });
    const fallbackMeta = await sharp(ignored).metadata();
    expect(fallbackMeta.width).toBe(200);
  });

  it('re-encodes to JPEG when forceJpeg is set (disallowed format upload)', async () => {
    const out = await processImageBytes({
      fileBytes: await png(50, 50),
      mimeType: 'image/png',
      setting: setting({ image_compression_enabled: false }),
      forceJpeg: true,
    });
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
  });

  describe('keepQuality (an AI or Uploads console upload keeps the original)', () => {
    /** A picture full of detail, so the JPEG quality shows in its size. Same bytes every run. */
    const detailed = (width: number, height: number) => {
      const pixels = Buffer.alloc(width * height * 3);
      let seed = 7;
      for (let i = 0; i < pixels.length; i += 1) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        pixels[i] = seed % 256;
      }
      return sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer();
    };

    it('returns the very same bytes even with compression on and a size cap it is far over', async () => {
      const source = await png(1500, 500);
      const out = await processImageBytes({
        fileBytes: source,
        mimeType: 'image/png',
        setting: setting({ image_max_dimension: 320 }),
        keepQuality: true,
      });
      expect(out).toBe(source);
    });

    it('still turns a format the admin does not allow into JPEG, at full size and higher quality than the compressed one', async () => {
      const source = await detailed(400, 300);
      const kept = await processImageBytes({ fileBytes: source, mimeType: 'image/png', setting: setting({ image_max_dimension: 100 }), forceJpeg: true, keepQuality: true });
      const squeezed = await processImageBytes({ fileBytes: source, mimeType: 'image/png', setting: setting({ image_max_dimension: 100 }), forceJpeg: true });

      const keptMeta = await sharp(kept).metadata();
      expect([keptMeta.format, keptMeta.width, keptMeta.height]).toEqual(['jpeg', 400, 300]);
      const squeezedMeta = await sharp(squeezed).metadata();
      expect([squeezedMeta.width, squeezedMeta.height]).toEqual([100, 75]);
      // Same pixels at full size: quality 95 must weigh more than quality 80 would at that size.
      const at80 = await sharp(source).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
      expect(kept.length).toBeGreaterThan(at80.length);
    });
  });
});
