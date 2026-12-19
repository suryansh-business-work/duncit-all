import { MODEL_INPUT_SIZE } from './modelSpec';
import { readDetectorOutputs, type DetectorOutputs } from './outputs';
import { pictureToModelInput, type RawPicture } from './preprocess';

/** A camera picture in native memory (a Nitro image fits). */
export interface FrameImage {
  resize(width: number, height: number): FrameImage;
  toRawPixelData(): RawPicture;
  dispose(): void;
}

/** What it needs of the loaded LiteRT model. */
export interface ModelLike {
  runSync(input: ArrayBuffer[]): ArrayBuffer[];
}

/**
 * One camera picture through the person detector, on the frame thread:
 * stretched to the model's 320×320 input and run. Stretching (not cropping)
 * keeps every part of the picture in view, so the model's normalized boxes map
 * straight back onto the frame and the drawn door line. Answers the model's
 * few numbers, or null when the picture could not be read. The pixels never
 * leave this function: nothing is kept or saved.
 */
export function detectFrame(image: FrameImage, model: ModelLike): DetectorOutputs | null {
  'worklet';
  const small = image.resize(MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
  const input = pictureToModelInput(small.toRawPixelData());
  small.dispose();
  return input ? readDetectorOutputs(model.runSync([input])) : null;
}
