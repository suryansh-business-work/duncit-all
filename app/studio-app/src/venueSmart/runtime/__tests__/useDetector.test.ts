import { renderHook } from '@testing-library/react-native';
import { useTensorflowModel } from 'react-native-fast-tflite';
import { useFrameOutput } from 'react-native-vision-camera';
import { logs } from '@duncit/logs';

import { detectFrame } from '../model/detectFrame';
import { useDetectorModel, useFrameDetector } from '../model/useDetector';
import { DOOR_FRAME } from '../__fixtures__/doorFrame';

jest.mock('../model/efficientdet_lite0.tflite', () => 42);
jest.mock('react-native-fast-tflite', () => ({ useTensorflowModel: jest.fn() }));
jest.mock('react-native-vision-camera', () => ({
  useFrameOutput: jest.fn((options: unknown) => ({ options })),
}));
jest.mock('react-native-worklets', () => ({
  createSynchronizable: (value: number) => ({ value }),
  scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => run(...args),
}));
jest.mock('../model/detectFrame', () => ({ detectFrame: jest.fn() }));

const loadModel = jest.mocked(useTensorflowModel);
const frameOutput = jest.mocked(useFrameOutput);
const detect = jest.mocked(detectFrame);

const DETECTOR = {
  inputs: [{ dataType: 'uint8', shape: [1, 320, 320, 3], name: 'serving_default_images:0' }],
  outputs: [1, 2, 3, 4].map((n) => ({
    dataType: 'float32',
    shape: [1],
    name: `StatefulPartitionedCall:${n}`,
  })),
  runSync: jest.fn(),
  run: jest.fn(),
};
type Plugin = ReturnType<typeof useTensorflowModel>;
const plugin = (value: unknown) => loadModel.mockReturnValue(value as Plugin);

let warn: jest.SpyInstance;
beforeEach(() => {
  loadModel.mockReset();
  frameOutput.mockClear();
  detect.mockReset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('useDetectorModel', () => {
  it('loads the bundled detector on the CPU and is ready once it is the expected model', () => {
    plugin({ state: 'loading', model: undefined });
    const { result, rerender } = renderHook(() => useDetectorModel());
    expect(loadModel).toHaveBeenCalledWith(42, []);
    expect(result.current).toEqual({ status: 'loading', model: undefined });
    plugin({ state: 'loaded', model: DETECTOR });
    rerender({});
    expect(result.current).toEqual({ status: 'ready', model: DETECTOR });
    expect(warn).not.toHaveBeenCalled();
  });

  it('fails, and logs it, for a file that will not load or is a different model', () => {
    plugin({ state: 'error', model: undefined, error: new Error('bad flatbuffer') });
    expect(renderHook(() => useDetectorModel()).result.current.status).toBe('failed');
    expect(warn).toHaveBeenCalledWith('venue-smart', 'modelLoad', { state: 'error' });

    plugin({ state: 'loaded', model: { ...DETECTOR, outputs: DETECTOR.outputs.slice(0, 2) } });
    expect(renderHook(() => useDetectorModel()).result.current).toEqual({
      status: 'failed',
      model: undefined,
    });
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'modelLoad', { state: 'loaded' });
  });
});

describe('useFrameDetector', () => {
  type OnFrame = (frame: { dispose: () => void }) => void;
  const lastOnFrame = () => (frameOutput.mock.calls.at(-1)?.[0] as { onFrame: OnFrame }).onFrame;
  const frame = () => ({ dispose: jest.fn() });
  const MODEL = DETECTOR as unknown as Parameters<typeof useFrameDetector>[0];

  it('asks the camera for small upright RGB frames', () => {
    renderHook(() => useFrameDetector(MODEL, 10, jest.fn()));
    expect(frameOutput.mock.calls[0]?.[0]).toMatchObject({
      pixelFormat: 'rgb',
      targetResolution: { width: 640, height: 480 },
      enablePhysicalBufferRotation: true,
    });
  });

  it('hands the model numbers of a frame to JS and lets the frame go', () => {
    const onDetections = jest.fn();
    renderHook(() => useFrameDetector(MODEL, 10, onDetections));
    const outputs = { ...DOOR_FRAME, count: 25 };
    detect.mockReturnValueOnce({ outputs, at: 1_000, ms: 38 });
    const seen = frame();
    lastOnFrame()(seen);
    expect(detect).toHaveBeenCalledWith(seen, MODEL, { value: 0 }, 10, Date.now);
    expect(onDetections).toHaveBeenCalledWith(outputs, 1_000, 38);
    expect(seen.dispose).toHaveBeenCalled();
  });

  it('sends nothing for a skipped frame or while the model is not loaded, and still lets the frame go', () => {
    const onDetections = jest.fn();
    const { rerender } = renderHook(
      ({ model }: { model: typeof MODEL | undefined }) => useFrameDetector(model, 5, onDetections),
      {
        initialProps: { model: MODEL },
      },
    );
    detect.mockReturnValueOnce(null);
    const skipped = frame();
    lastOnFrame()(skipped);
    expect(skipped.dispose).toHaveBeenCalled();

    rerender({ model: undefined });
    const early = frame();
    lastOnFrame()(early);
    expect(detect).toHaveBeenCalledTimes(1);
    expect(early.dispose).toHaveBeenCalled();
    expect(onDetections).not.toHaveBeenCalled();
  });

  it('logs a frame the model could not read, and still lets the frame go', () => {
    renderHook(() => useFrameDetector(MODEL, 10, jest.fn()));
    detect.mockImplementationOnce(() => {
      throw new Error('input size mismatch');
    });
    const broken = frame();
    lastOnFrame()(broken);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'frame', { message: 'input size mismatch' });
    expect(broken.dispose).toHaveBeenCalled();
    detect.mockImplementationOnce(() => {
      throw 'native';
    });
    lastOnFrame()(frame());
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'frame', { message: 'unknown' });
  });
});
