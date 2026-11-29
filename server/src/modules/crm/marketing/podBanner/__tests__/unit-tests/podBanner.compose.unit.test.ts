/**
 * The one drawing step both engines end in, on real tiny canvases: layers are
 * painted in the order given, a picture hanging over an edge is cut to the
 * canvas, and one entirely off it is left out instead of failing the banner.
 */
import sharp from 'sharp';
import { clipToCanvas, composeJpeg, type ComposeLayer } from '../../podBanner.compose';

const SIZE = 40;
const solid = (color: string, w = 20, h = 20) => sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
const rectSvg = (color: string, x = 0, y = 0, w = SIZE, h = SIZE) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/></svg>`;
const box = (x: number, y: number, w = 20, h = 20) => ({ source: 'test', x, y, w, h, shape: 'rect' as const, fit: 'cover' as const });

/** The colour at a pixel, by its strongest channel — JPEG shifts values, never which one leads. */
async function lead(jpeg: Buffer, x: number, y: number): Promise<'red' | 'green' | 'blue' | 'dark'> {
  const { data, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
  if (Math.max(r, g, b) < 60) return 'dark';
  if (r >= g && r >= b) return 'red';
  return g >= b ? 'green' : 'blue';
}

describe('composeJpeg', () => {
  it('paints the layers in order, each over the one before', async () => {
    const layers: ComposeLayer[] = [{ svg: rectSvg('#ff0000') }, { image: await solid('#0000ff'), box: box(10, 10) }, { svg: rectSvg('#00ff00', 0, 0, SIZE, 8) }];
    const jpeg = await composeJpeg({ width: SIZE, height: SIZE, background: '#000000' }, layers);
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: 'jpeg', width: SIZE, height: SIZE });
    expect(await lead(jpeg, 20, 20)).toBe('blue');
    expect(await lead(jpeg, 4, 32)).toBe('red');
    expect(await lead(jpeg, 20, 3)).toBe('green');
  });

  it('lets a later vector layer cover an earlier picture', async () => {
    const jpeg = await composeJpeg({ width: SIZE, height: SIZE, background: '#000000' }, [{ image: await solid('#0000ff'), box: box(10, 10) }, { svg: rectSvg('#ff0000') }]);
    expect(await lead(jpeg, 20, 20)).toBe('red');
  });

  it('cuts a picture that hangs over the top-left corner and keeps the canvas colour elsewhere', async () => {
    const jpeg = await composeJpeg({ width: SIZE, height: SIZE, background: '#000000' }, [{ image: await solid('#0000ff'), box: box(-10, -10) }]);
    expect(await lead(jpeg, 4, 4)).toBe('blue');
    expect(await lead(jpeg, 20, 20)).toBe('dark');
  });

  it('cuts a picture bigger than the canvas instead of failing', async () => {
    const jpeg = await composeJpeg({ width: SIZE, height: SIZE, background: '#000000' }, [{ image: await solid('#00ff00', 80, 80), box: box(-20, -20, 80, 80) }]);
    expect(await lead(jpeg, 20, 20)).toBe('green');
  });

  it('leaves out a picture entirely off the canvas, and one that cannot be decoded', async () => {
    const jpeg = await composeJpeg({ width: SIZE, height: SIZE, background: '#ff0000' }, [
      { image: await solid('#0000ff'), box: box(100, 100) },
      { image: Buffer.from('not an image'), box: box(0, 0) },
    ]);
    expect(await lead(jpeg, 20, 20)).toBe('red');
  });
});

describe('clipToCanvas', () => {
  const canvas = { width: 100, height: 50 };

  it('hands back a picture that lies inside unchanged', async () => {
    const placed = { input: await solid('#0000ff', 10, 10), left: 5, top: 5 };
    expect(await clipToCanvas(placed, 10, 10, canvas)).toBe(placed);
  });

  it('crops the part past the right and bottom edges', async () => {
    const clipped = await clipToCanvas({ input: await solid('#0000ff', 20, 20), left: 90, top: 40 }, 20, 20, canvas);
    expect(clipped).toMatchObject({ left: 90, top: 40 });
    expect(await sharp(clipped?.input).metadata()).toMatchObject({ width: 10, height: 10 });
  });

  it('is null for a picture with no part on the canvas', async () => {
    expect(await clipToCanvas({ input: await solid('#0000ff'), left: -30, top: 0 }, 20, 20, canvas)).toBeNull();
    expect(await clipToCanvas({ input: await solid('#0000ff'), left: 0, top: 50 }, 20, 20, canvas)).toBeNull();
  });
});
