import { MODEL_INPUT_SIZE } from './modelSpec';

/** The CPU pixel layouts a VisionCamera frame streamed as `rgb` can have. */
export type RgbLayout = 'rgb-bgra-8-bit' | 'rgb-rgba-8-bit' | 'rgb-rgb-8-bit';

/** One camera picture in memory, as the frame processor reads it. Never stored, never sent. */
export interface RgbPicture {
  pixels: Uint8Array;
  width: number;
  height: number;
  /** Bytes from one row's start to the next (rows can be padded). */
  bytesPerRow: number;
  layout: RgbLayout;
}

/** Where red, green and blue sit in one pixel, and how many bytes a pixel takes. */
function channelsOf(layout: RgbLayout): { r: number; g: number; b: number; size: number } {
  'worklet';
  if (layout === 'rgb-bgra-8-bit') return { r: 2, g: 1, b: 0, size: 4 };
  if (layout === 'rgb-rgba-8-bit') return { r: 0, g: 1, b: 2, size: 4 };
  return { r: 0, g: 1, b: 2, size: 3 };
}

/** True for a layout this runtime can read on the CPU. */
export function isRgbLayout(format: string): format is RgbLayout {
  'worklet';
  return format === 'rgb-bgra-8-bit' || format === 'rgb-rgba-8-bit' || format === 'rgb-rgb-8-bit';
}

/**
 * The whole picture stretched to the model's square RGB input by nearest
 * neighbour, on the frame thread.
 * Stretching (not cropping) keeps every part of the picture in view, so the
 * model's normalized boxes map straight back onto the frame and the drawn
 * door line. Writes into `out` when given (reused between frames).
 */
export function pictureToModelInput(
  picture: RgbPicture,
  size: number = MODEL_INPUT_SIZE,
  out: Uint8Array<ArrayBuffer> = new Uint8Array(size * size * 3),
): Uint8Array<ArrayBuffer> {
  'worklet';
  const { r, g, b, size: pixelSize } = channelsOf(picture.layout);
  let o = 0;
  for (let y = 0; y < size; y++) {
    const sy = Math.min(picture.height - 1, Math.floor(((y + 0.5) * picture.height) / size));
    const row = sy * picture.bytesPerRow;
    for (let x = 0; x < size; x++) {
      const sx = Math.min(picture.width - 1, Math.floor(((x + 0.5) * picture.width) / size));
      const p = row + sx * pixelSize;
      out[o] = picture.pixels[p + r] ?? 0;
      out[o + 1] = picture.pixels[p + g] ?? 0;
      out[o + 2] = picture.pixels[p + b] ?? 0;
      o += 3;
    }
  }
  return out;
}
