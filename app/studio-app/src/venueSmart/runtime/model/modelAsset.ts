/**
 * The person detector shipped inside the app (EfficientDet-Lite0, INT8, from
 * TensorFlow Hub, Apache-2.0 — see ../README.md). Bundled as an asset so it
 * runs with no download and no internet; metro must list `tflite` among its
 * asset extensions.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset reference
export const MODEL_ASSET: number = require('./efficientdet_lite0.tflite');
