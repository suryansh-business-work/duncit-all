/**
 * A downloaded picture made ready for a vision model, with real sharp: the
 * size asked for (never enlarged), aspect ratio and orientation kept, colours
 * kept, full-resolution colour so small type stays sharp, PNG for
 * transparency, and a per-image byte cap met by lowering quality, then size.
 */
import sharp from 'sharp';
import { encodeImage, MAX_ENCODED_IMAGE_BYTES, MediaImageError, RESOLUTION_PROFILES } from '../../social.media.image';

const RED = { r: 200, g: 30, b: 30 };

const solid = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: RED } }).jpeg({ quality: 95 }).toBuffer();

/** Deterministic noise: JPEG cannot compress it, so it is big at any quality. */
function noise(width: number, height: number): Promise<Buffer> {
  const pixels = Buffer.alloc(width * height * 3);
  let seed = 42;
  for (let i = 0; i < pixels.length; i += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    pixels[i] = seed % 256;
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer();
}

const near = (value: number, target: number, tolerance = 1) => Math.abs(value - target) <= tolerance;

describe('encodeImage', () => {
  it('caps standard at 1568 px on the long edge, keeping the aspect ratio and the source size on record', async () => {
    const image = await encodeImage(await solid(3000, 2000), 'standard');
    expect(image).toMatchObject({ mimeType: 'image/jpeg', width: 1568, source_width: 3000, source_height: 2000 });
    expect(near(image.height, 1045)).toBe(true);
    const meta = await sharp(image.data).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', image.width, image.height]);
  });

  it('makes a 512 px thumbnail of a 4:5 feed post', async () => {
    const image = await encodeImage(await solid(1080, 1350), 'thumbnail');
    expect(image.height).toBe(512);
    expect(near(image.width, 410)).toBe(true);
  });

  it('never enlarges a small picture, and keeps a large one whole for original', async () => {
    expect(await encodeImage(await solid(600, 400), 'standard')).toMatchObject({ width: 600, height: 400 });
    expect(await encodeImage(await solid(2000, 3000), 'original')).toMatchObject({ width: 2000, height: 3000 });
    expect(RESOLUTION_PROFILES.original.maxEdge).toBeGreaterThan(RESOLUTION_PROFILES.standard.maxEdge);
  });

  it('keeps the colours and full-resolution colour (4:4:4), so red type on a flat background stays red and sharp', async () => {
    const image = await encodeImage(await solid(800, 800), 'standard');
    const { channels } = await sharp(image.data).stats();
    expect(near(channels[0].mean, RED.r, 3) && near(channels[1].mean, RED.g, 3) && near(channels[2].mean, RED.b, 3)).toBe(true);
    expect((await sharp(image.data).metadata()).chromaSubsampling).toBe('4:4:4');
  });

  it('turns a picture by its EXIF orientation and reports the size as it is seen', async () => {
    const sideways = await sharp({ create: { width: 400, height: 200, channels: 3, background: RED } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect(await encodeImage(sideways, 'standard')).toMatchObject({ width: 200, height: 400, source_width: 200, source_height: 400 });
  });

  it('sends a picture with transparency as PNG, so the transparency is not filled in', async () => {
    const logo = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 0.5 } } }).png().toBuffer();
    const image = await encodeImage(logo, 'standard');
    expect(image.mimeType).toBe('image/png');
    expect((await sharp(image.data).metadata()).hasAlpha).toBe(true);
  });

  it('lowers quality, then size, until the picture fits the cap', async () => {
    const big = await noise(1000, 1000);
    const image = await encodeImage(big, 'standard', 250_000);
    expect(image.data.length).toBeLessThanOrEqual(250_000);
    expect(image.width).toBeLessThan(1000);
    expect(image.width).toBe(image.height);
    expect(MAX_ENCODED_IMAGE_BYTES).toBeLessThan((5 * 1024 * 1024 * 3) / 4);
  });

  it('gives up with MEDIA_TOO_LARGE when no size could fit', async () => {
    await expect(encodeImage(await noise(400, 400), 'standard', 10)).rejects.toMatchObject({ code: 'MEDIA_TOO_LARGE' });
  });

  it('refuses a file that is not a picture', async () => {
    await expect(encodeImage(Buffer.from('<html>Not found</html>'), 'standard')).rejects.toEqual(
      new MediaImageError('UNSUPPORTED_MEDIA_TYPE', 'The file is not a picture that can be read.')
    );
  });

  it('refuses a picture format the tools do not send on (TIFF)', async () => {
    const tiff = await sharp({ create: { width: 10, height: 10, channels: 3, background: RED } }).tiff().toBuffer();
    await expect(encodeImage(tiff, 'standard')).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Pictures are read as JPEG, PNG, WebP or GIF; this one is tiff.' });
  });
});
