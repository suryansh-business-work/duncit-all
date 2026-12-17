import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import type { CameraCredentials } from '../lan/rtsp';
import { useRtspStream } from '../network/useRtspStream';
import { fakeRtspFrames, type FakeRtspFrames } from '../__fixtures__/rtspFrames';

const URL = 'rtsp://192.168.1.20:554/stream1';
const SIGN_IN: CameraCredentials = { username: 'admin', password: 'cam-secret' };

let frames: FakeRtspFrames;
let warn: jest.SpyInstance;

function open(active = true, fps = 10) {
  return renderHook(
    (props: { active: boolean; fps: number }) =>
      useRtspStream(frames, 'n1', URL, SIGN_IN, props.active, props.fps),
    { initialProps: { active, fps } },
  );
}

const emit = (event: Parameters<FakeRtspFrames['emit']>[0]) => act(() => frames.emit(event));

beforeEach(() => {
  jest.useFakeTimers();
  frames = fakeRtspFrames();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  warn.mockRestore();
});

describe('useRtspStream', () => {
  it('opens the stream with the sign-in from this phone and says it is connecting', () => {
    const { result } = open();
    expect(frames.open).toHaveBeenCalledWith('n1', URL, 'admin', 'cam-secret', 10);
    expect(result.current).toMatchObject({ state: 'connecting', problem: null });
  });

  it('is streaming once pictures come, and ignores other cameras and repeated connecting', () => {
    const { result } = open();
    emit({ id: 'other', state: 'streaming' });
    emit({ id: 'n1', state: 'connecting' });
    expect(result.current.state).toBe('connecting');
    emit({ id: 'n1', state: 'streaming' });
    expect(result.current.state).toBe('streaming');
  });

  it('reconnects a dropped stream by itself, waiting longer each time, and logs only the reason', () => {
    const { result } = open();
    emit({ id: 'n1', state: 'error', problem: 'unreachable' });
    expect(result.current).toMatchObject({ state: 'reconnecting', problem: 'unreachable' });
    expect(frames.close).toHaveBeenCalledWith('n1');
    expect(warn).toHaveBeenCalledWith('venue-smart', 'networkStream', { problem: 'unreachable' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('cam-secret');
    act(() => jest.advanceTimersByTime(1_999));
    expect(frames.open).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1));
    expect(frames.open).toHaveBeenCalledTimes(2);
    expect(result.current.state).toBe('reconnecting');
    emit({ id: 'n1', state: 'error', problem: 'ended' });
    act(() => jest.advanceTimersByTime(3_999));
    expect(frames.open).toHaveBeenCalledTimes(2);
    act(() => jest.advanceTimersByTime(1));
    expect(frames.open).toHaveBeenCalledTimes(3);
    emit({ id: 'n1', state: 'streaming' });
    expect(result.current).toMatchObject({ state: 'streaming', problem: null });
    // Back to the first wait after pictures came back.
    emit({ id: 'n1', state: 'error' });
    expect(result.current.problem).toBe('failed');
    act(() => jest.advanceTimersByTime(2_000));
    expect(frames.open).toHaveBeenCalledTimes(4);
  });

  it.each(['authFailed', 'codecUnsupported'] as const)(
    'stops on %s and waits for the staff, then opens again on Try again',
    (problem) => {
      const { result } = open();
      emit({ id: 'n1', state: 'error', problem });
      expect(result.current).toMatchObject({ state: 'error', problem });
      act(() => jest.advanceTimersByTime(60_000));
      expect(frames.open).toHaveBeenCalledTimes(1);
      act(() => result.current.retry());
      expect(frames.open).toHaveBeenCalledTimes(2);
      expect(result.current).toMatchObject({ state: 'connecting', problem: null });
    },
  );

  it('says so when this phone already runs as many streams as it can', () => {
    frames.open.mockImplementation(() => {
      throw Object.assign(new Error('cap'), { code: 'ERR_TOO_MANY_STREAMS' });
    });
    const { result } = open();
    expect(result.current).toMatchObject({ state: 'error', problem: 'tooMany' });
    expect(warn).toHaveBeenCalledWith('venue-smart', 'networkStream', { problem: 'tooMany' });
  });

  it('opens nothing while inactive, and closes the stream when it stops being needed', () => {
    const { result, rerender, unmount } = open(false);
    expect(frames.open).not.toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
    rerender({ active: true, fps: 10 });
    expect(frames.open).toHaveBeenCalledTimes(1);
    rerender({ active: false, fps: 10 });
    expect(frames.close).toHaveBeenCalledWith('n1');
    expect(frames.listening()).toBe(0);
    expect(result.current.state).toBe('idle');
    rerender({ active: true, fps: 10 });
    emit({ id: 'n1', state: 'error', problem: 'ended' });
    unmount();
    act(() => jest.advanceTimersByTime(30_000));
    // The pending reconnect died with the screen.
    expect(frames.open).toHaveBeenCalledTimes(2);
  });

  it('follows the rate the battery and the model allow', () => {
    const { rerender } = open(true, 10);
    expect(frames.setFps).toHaveBeenLastCalledWith('n1', 10);
    rerender({ active: true, fps: 15 });
    expect(frames.setFps).toHaveBeenLastCalledWith('n1', 15);
    expect(frames.open).toHaveBeenCalledTimes(1);
  });
});
