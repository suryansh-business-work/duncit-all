/**
 * The one model the phone runs: EfficientDet-Lite0 INT8 with its
 * TFLite_Detection_PostProcess op (TF Hub `efficientdet/lite0/detection/metadata/1`,
 * see ../README.md). One uint8 RGB picture in, four float32 tensors out
 * (boxes, classes, scores, count) — exactly what @duncit/venue-vision decodes.
 */

/** The model's input is a square picture this many pixels wide. */
export const MODEL_INPUT_SIZE = 320;

/** The bytes of one model input: width × height × RGB. */
export const MODEL_INPUT_BYTES = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE * 3;

/** What fast-tflite reports about one tensor (a subset of its `Tensor`). */
export interface TensorInfo {
  dataType: string;
  shape: readonly number[];
}

/** What a loaded model says about itself. */
export interface ModelInfo {
  inputs: readonly TensorInfo[];
  outputs: readonly TensorInfo[];
}

const sameShape = (shape: readonly number[], expected: readonly number[]): boolean =>
  shape.length === expected.length && shape.every((size, index) => size === expected[index]);

/**
 * True when the loaded file is the model this runtime was built for. A
 * different export (MediaPipe's EfficientDet without the post-process op has
 * two raw-anchor outputs) would make nonsense counts, so it is refused.
 */
export function isSupportedModel(model: ModelInfo): boolean {
  const [input] = model.inputs;
  const inputOk =
    model.inputs.length === 1 &&
    input !== undefined &&
    input.dataType === 'uint8' &&
    sameShape(input.shape, [1, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE, 3]);
  // Output shapes are only final after a run (the post-process op sizes them), so only their count and type are checked.
  const outputsOk =
    model.outputs.length === 4 && model.outputs.every((output) => output.dataType === 'float32');
  return inputOk && outputsOk;
}
