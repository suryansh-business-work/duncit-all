import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useFrameOutput } from 'react-native-vision-camera';
import { logs } from '@duncit/logs';

import { loadDetector } from '../model/loadDetector';
import { readFrame, type FrameJob } from '../model/readFrame';
import { useDetectorModel, useFrameDetector } from '../model/useDetector';
import { DOOR_FRAME } from '../__fixtures__/doorFrame';

jest.mock('../model/loadDetector', () => ({ loadDetector: jest.fn() }));
jest.mock('react-native-vision-camera', () => ({
  HybridFrameConverter: { name: 'converter' },
  useFrameOutput: jest.fn((options: unknown) => ({ options })),
}));
jest.mock('react-native-worklets', () => ({
  createSynchronizable: (value: number) => ({ value }),
  scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => run(...args),
}));
jest.mock('../model/readFrame', () => ({ readFrame: jest.fn() }));

const load = jest.mocked(loadDetector);
const frameOutput = jest.mocked(useFrameOutput);
const read = jest.mocked(readFrame);

const MODEL = { runSync: jest.fn() } as unknown as Awaited<ReturnType<typeof loadDetector>>;

let warn: jest.SpyInstance;
beforeEach(() => {
  load.mockReset();
  frameOutput.mockClear();
  read.mockReset();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('useDetectorModel', () => {
  it('loads the bundled detector when the camera opens, and is ready with it', async () => {
    load.mockResolvedValue(MODEL);
    const { result } = renderHook(() => useDetectorModel());
    expect(result.current).toMatchObject({ status: 'loading', model: undefined });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.model).toBe(MODEL);
    expect(load).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('says it failed, with the reason in the log, and loads when tried again', async () => {
    load.mockRejectedValueOnce(new Error('bad flatbuffer')).mockResolvedValueOnce(MODEL);
    const { result } = renderHook(() => useDetectorModel());
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(warn).toHaveBeenCalledWith('venue-smart', 'modelLoad', { message: 'bad flatbuffer' });
    act(() => result.current.reload());
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.model).toBe(MODEL);
  });

  it.each([
    ['the model arrives', () => Promise.resolve(MODEL)],
    ['the load fails', () => Promise.reject(new Error('gone'))],
  ])('changes nothing when the screen closed before %s', async (_when, answer) => {
    load.mockImplementationOnce(answer);
    const { result, unmount } = renderHook(() => useDetectorModel());
    unmount();
    await act(async () => undefined);
    expect(result.current.status).toBe('loading');
  });
});

describe('useFrameDetector', () => {
  type OnFrame = (frame: { dispose: () => void }) => void;
  type Options = { onFrame: OnFrame; onFrameDropped: (reason: string) => void };
  const lastOptions = () => frameOutput.mock.calls.at(-1)?.[0] as unknown as Options;
  const frame = () => ({ dispose: jest.fn() });
  const tap = () =>
    ({ wanted: { id: 'wanted' }, last: { id: 'last' }, send: jest.fn() }) as unknown as Parameters<
      typeof useFrameDetector
    >[3];
  const jobOf = (call: number) => read.mock.calls[call]?.[2] as FrameJob;

  it('asks the camera for small upright RGB frames and is at peace with dropped ones', () => {
    renderHook(() => useFrameDetector(MODEL, 10, jest.fn(), tap()));
    expect(frameOutput.mock.calls[0]?.[0]).toMatchObject({
      pixelFormat: 'rgb',
      targetResolution: { width: 640, height: 480 },
      enablePhysicalBufferRotation: true,
    });
    expect(lastOptions().onFrameDropped('out-of-buffers')).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads each frame for the model and the live view, hands both answers to JS and lets the frame go', () => {
    const onDetections = jest.fn();
    const live = tap();
    renderHook(() => useFrameDetector(MODEL, 10, onDetections, live));
    const seen = frame();
    const outputs = { ...DOOR_FRAME, count: 25 };
    const jpeg = new ArrayBuffer(3);
    read.mockImplementationOnce((_frame, _converter, job) => {
      expect(seen.dispose).not.toHaveBeenCalled();
      job.onPicture(jpeg);
      job.onDetections(outputs, 1_000, 38);
    });
    lastOptions().onFrame(seen);
    expect(read).toHaveBeenCalledWith(seen, { name: 'converter' }, expect.anything(), Date.now);
    expect(jobOf(0)).toMatchObject({ model: MODEL, fps: 10, clock: { value: 0 }, tap: live });
    expect(live.send).toHaveBeenCalledWith(jpeg);
    expect(onDetections).toHaveBeenCalledWith(outputs, 1_000, 38);
    expect(seen.dispose).toHaveBeenCalledTimes(1);
  });

  it('logs a frame that could not be read, and still lets the frame go', () => {
    renderHook(() => useFrameDetector(undefined, 10, jest.fn(), tap()));
    read.mockImplementationOnce(() => {
      throw new Error('input size mismatch');
    });
    const broken = frame();
    lastOptions().onFrame(broken);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'frame', { message: 'input size mismatch' });
    expect(broken.dispose).toHaveBeenCalledTimes(1);
    read.mockImplementationOnce(() => {
      throw 'native';
    });
    lastOptions().onFrame(frame());
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'frame', { message: 'unknown' });
  });
});
