import { Asset } from 'expo-asset';
import { loadTensorflowModel } from 'react-native-fast-tflite';

import { loadDetector } from '../model/loadDetector';

jest.mock('../model/efficientdet_lite0.tflite', () => 42);
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));
jest.mock('react-native-fast-tflite', () => ({ loadTensorflowModel: jest.fn() }));

const fromModule = jest.mocked(Asset.fromModule);
const open = jest.mocked(loadTensorflowModel);

const DETECTOR = {
  inputs: [{ dataType: 'uint8', shape: [1, 320, 320, 3], name: 'images' }],
  outputs: [1, 2, 3, 4].map((n) => ({ dataType: 'float32', shape: [1], name: `out:${n}` })),
} as unknown as Awaited<ReturnType<typeof loadTensorflowModel>>;

const asset = (uri: string, localUri: string | null) => {
  const found = { uri, localUri };
  fromModule.mockReturnValue({
    ...found,
    downloadAsync: jest.fn(async () => found),
  } as unknown as Asset);
};

beforeEach(() => {
  jest.clearAllMocks();
  open.mockResolvedValue(DETECTOR);
});

describe('loadDetector', () => {
  it('opens the file the phone keeps, not the name of an app resource (an installed Android app)', async () => {
    asset('assets_model_efficientdet_lite0', 'file:///cache/ExponentAsset-1.tflite');
    await expect(loadDetector()).resolves.toBe(DETECTOR);
    expect(fromModule).toHaveBeenCalledWith(42);
    expect(open).toHaveBeenCalledWith({ url: 'file:///cache/ExponentAsset-1.tflite' }, []);
  });

  it('opens the address itself when there is no copy', async () => {
    asset('http://127.0.0.1:8081/model.tflite', null);
    await loadDetector();
    expect(open).toHaveBeenCalledWith({ url: 'http://127.0.0.1:8081/model.tflite' }, []);
  });

  it('refuses a file that is not the person detector', async () => {
    asset('file:///model.tflite', 'file:///model.tflite');
    open.mockResolvedValue({ ...DETECTOR, outputs: DETECTOR.outputs.slice(0, 2) });
    await expect(loadDetector()).rejects.toThrow('not the person detector');
  });
});
