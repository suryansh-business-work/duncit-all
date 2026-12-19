/** What the live view needs of a camera picture (a Nitro image fits). */
export interface LiveImage {
  toEncodedImageData(format: 'jpg', quality: number): { buffer: ArrayBuffer };
}

/** A number both threads read (a worklets Synchronizable fits). */
export interface SharedNumber {
  getDirty(): number;
  setBlocking(value: number): void;
}

/** Clear enough to see a room, small enough for a venue's internet. */
const JPEG_QUALITY = 55;
/** A frame a little early still counts: the camera's own clock is not exact. */
const SLACK_MS = 15;

/** True when whoever watches needs a picture now: never while nobody does (`wanted` is 0 a second). */
export function livePictureDue(wanted: SharedNumber, last: SharedNumber, at: number): boolean {
  'worklet';
  const fps = wanted.getDirty();
  return fps > 0 && at - last.getDirty() >= 1000 / fps - SLACK_MS;
}

/** One camera picture as a JPEG, on the frame thread. */
export function livePicture(image: LiveImage): ArrayBuffer {
  'worklet';
  return image.toEncodedImageData('jpg', JPEG_QUALITY).buffer;
}
