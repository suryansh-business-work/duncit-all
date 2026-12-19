import { renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import { MODEL_INPUT_BYTES } from '../model/modelSpec';
import { PUMP_TICK_MS, useFramePump } from '../network/useFramePump';

/** The model's four float32 outputs for two rows: boxes [1,2,4], classes, scores, count — one person. */
const MODEL_OUTPUTS = [
  new Float32Array([0.1, 0.2, 0.6, 0.5, 0, 0, 0, 0]).buffer,
  new Float32Array([0, 0]).buffer,
  new Float32Array([0.75, 0]).buffer,
  new Float32Array([1]).buffer,
];

function framesModule(readFrame: RtspFramesModule['readFrame']): RtspFramesModule {
  return {
    addListener: jest.fn(),
    maxStreams: 4,
    frameSize: 320,
    isSupported: () => true,
    open: jest.fn(),
    setFps: jest.fn(),
    readFrame: jest.fn(readFrame),
    readJpeg: jest.fn(() => null),
    close: jest.fn(),
  };
}

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  warn.mockRestore();
});

describe('useFramePump', () => {
  it('reads each new frame from the native module into the model and hands the numbers on', () => {
    const frames = framesModule(() => 1_234);
    const model = { runSync: jest.fn(() => MODEL_OUTPUTS) };
    const { result } = renderHook(() => useFramePump(frames, model));
    const deliver = jest.fn();
    result.current.add({ id: 'n1', fps: () => 10, deliver });
    jest.advanceTimersByTime(PUMP_TICK_MS);
    expect(frames.readFrame).toHaveBeenCalledWith('n1', expect.any(Uint8Array));
    const [[input]] = model.runSync.mock.calls as unknown as [[ArrayBuffer[]]];
    expect(input[0]?.byteLength).toBe(MODEL_INPUT_BYTES);
    expect(deliver).toHaveBeenCalledWith(
      expect.objectContaining({ classes: [0, 0], scores: [0.75, 0], count: 1 }),
      1_234,
      expect.any(Number),
    );
  });

  it('logs a frame that failed (by its message only) and keeps going', () => {
    const frames = framesModule(() => {
      throw new Error('decoder gone');
    });
    const model = { runSync: jest.fn(() => MODEL_OUTPUTS) };
    const { result } = renderHook(() => useFramePump(frames, model));
    result.current.add({ id: 'n1', fps: () => 10, deliver: jest.fn() });
    jest.advanceTimersByTime(PUMP_TICK_MS * 2);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'networkFrame', { message: 'decoder gone' });
    expect(frames.readFrame).toHaveBeenCalledTimes(2);
  });

  it('names a thrown non-error as unknown', () => {
    const frames = framesModule(() => {
      throw 'odd';
    });
    const { result } = renderHook(() => useFramePump(frames, { runSync: jest.fn() }));
    result.current.add({ id: 'n1', fps: () => 10, deliver: jest.fn() });
    jest.advanceTimersByTime(PUMP_TICK_MS);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'networkFrame', { message: 'unknown' });
  });

  it('stops turning once the screen closes', () => {
    const frames = framesModule(() => 0);
    const { result, unmount } = renderHook(() => useFramePump(frames, { runSync: jest.fn() }));
    result.current.add({ id: 'n1', fps: () => 10, deliver: jest.fn() });
    jest.advanceTimersByTime(PUMP_TICK_MS);
    unmount();
    jest.advanceTimersByTime(PUMP_TICK_MS * 5);
    expect(frames.readFrame).toHaveBeenCalledTimes(1);
  });
});
