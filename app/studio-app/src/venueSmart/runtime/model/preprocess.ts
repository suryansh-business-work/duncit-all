import { MODEL_INPUT_SIZE } from './modelSpec';

/** The raw pixels of a picture, as the native image library hands them over. */
export interface RawPicture {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  /** The order of one pixel's bytes: RGBA on Android, BGRA on iPhone. */
  pixelFormat: string;
}

/** A pixel read as blue, green, red is turned into red, green, blue. */
function swapped(pixel: number): number {
  'worklet';
  return ((pixel & 0xff) << 16) | (pixel & 0xff00) | ((pixel >>> 16) & 0xff);
}

/**
 * The 320×320 picture as the model's input: red, green and blue, without the
 * fourth byte. The resizing itself is done natively; a loop over every byte
 * of a frame is far too slow on the frame thread, so this one moves whole
 * pixels, four of them (16 bytes) into three words (12 bytes) at a time.
 * Null for a picture of another size or byte order.
 */
export function pictureToModelInput(picture: RawPicture): ArrayBuffer | null {
  'worklet';
  if (picture.width !== MODEL_INPUT_SIZE || picture.height !== MODEL_INPUT_SIZE) return null;
  const rgb = picture.pixelFormat === 'RGBA' || picture.pixelFormat === 'RGBX';
  const bgr = picture.pixelFormat === 'BGRA' || picture.pixelFormat === 'BGRX';
  if (!rgb && !bgr) return null;
  const pixels = new Int32Array(picture.buffer, 0, MODEL_INPUT_SIZE * MODEL_INPUT_SIZE);
  const words = new Int32Array((pixels.length / 4) * 3);
  for (let p = 0, w = 0; p < pixels.length; p += 4, w += 3) {
    let a = pixels[p] as number;
    let b = pixels[p + 1] as number;
    let c = pixels[p + 2] as number;
    let d = pixels[p + 3] as number;
    if (bgr) {
      a = swapped(a);
      b = swapped(b);
      c = swapped(c);
      d = swapped(d);
    }
    words[w] = (a & 0xffffff) | (b << 24);
    words[w + 1] = ((b >>> 8) & 0xffff) | (c << 16);
    words[w + 2] = ((c >>> 16) & 0xff) | (d << 8);
  }
  return words.buffer;
}
