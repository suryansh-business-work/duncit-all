import { Asset } from 'expo-asset';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';

import { MODEL_ASSET } from './modelAsset';
import { isSupportedModel } from './modelSpec';

/**
 * Loads the bundled person detector on the CPU (works on every phone; no GPU
 * delegate to fail), with no download and no internet.
 *
 * The model plugin can only open a URL. In an installed Android app a bundled
 * file is a resource without one, so it is first written to the app's cache
 * as a real file (once: the copy is kept and checked by its hash).
 */
export async function loadDetector(): Promise<TfliteModel> {
  const asset = await Asset.fromModule(MODEL_ASSET).downloadAsync();
  const model = await loadTensorflowModel({ url: asset.localUri ?? asset.uri }, []);
  if (!isSupportedModel(model)) throw new Error('the bundled model is not the person detector');
  return model;
}
