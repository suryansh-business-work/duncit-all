import sharp, { type OverlayOptions } from 'sharp';
import { fitToSlot, type FitBox } from '../podPromo/banner/banner.images';
import { JPEG_QUALITY } from '../podPromo/banner/banner.theme';

/**
 * The one drawing step both banner engines end in: a plain canvas, then each
 * layer in order — a vector layer (text and shapes as one SVG the size of the
 * canvas) or a picture fitted to its box — encoded as a JPEG. A picture that
 * hangs over an edge is cut to the canvas (sharp refuses an overlay bigger
 * than the base), and one entirely off the canvas is left out.
 */
export type ComposeLayer = { svg: string } | { image: Buffer; box: FitBox };

export interface CanvasSpec {
  width: number;
  height: number;
  /** The colour under everything, #RRGGBB. */
  background: string;
}

interface Placed {
  input: Buffer;
  left: number;
  top: number;
}

/** The part of a fitted picture that lies on the canvas, or null when none of it does. */
export async function clipToCanvas(placed: Placed, w: number, h: number, canvas: Pick<CanvasSpec, 'width' | 'height'>): Promise<Placed | null> {
  const left = Math.max(0, placed.left);
  const top = Math.max(0, placed.top);
  const right = Math.min(canvas.width, placed.left + w);
  const bottom = Math.min(canvas.height, placed.top + h);
  if (right <= left || bottom <= top) return null;
  const whole = left === placed.left && top === placed.top && right === placed.left + w && bottom === placed.top + h;
  if (whole) return placed;
  const input = await sharp(placed.input)
    .extract({ left: left - placed.left, top: top - placed.top, width: right - left, height: bottom - top })
    .png()
    .toBuffer();
  return { input, left, top };
}

async function placePicture(layer: { image: Buffer; box: FitBox }, canvas: CanvasSpec): Promise<Placed | null> {
  const fitted = await fitToSlot(layer.image, layer.box);
  if (!fitted || !Buffer.isBuffer(fitted.input)) return null;
  const placed = { input: fitted.input, left: Math.round(layer.box.x), top: Math.round(layer.box.y) };
  return clipToCanvas(placed, Math.round(layer.box.w), Math.round(layer.box.h), canvas);
}

export async function composeJpeg(canvas: CanvasSpec, layers: readonly ComposeLayer[]): Promise<Buffer> {
  const overlays = await Promise.all(
    layers.map((layer): Promise<OverlayOptions | null> | OverlayOptions =>
      'svg' in layer ? { input: Buffer.from(layer.svg), left: 0, top: 0 } : placePicture(layer, canvas)
    )
  );
  return sharp({ create: { width: canvas.width, height: canvas.height, channels: 3, background: canvas.background } })
    .composite(overlays.filter((overlay): overlay is OverlayOptions => overlay !== null))
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
}
