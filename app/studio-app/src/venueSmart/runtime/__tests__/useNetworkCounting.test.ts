import { act, renderHook } from '@testing-library/react-native';
import { useKeepAwake } from 'expo-keep-awake';

import { useAppActive } from '@/hooks/useAppActive';

import type { LeaseState } from '../lease/lease';
import type { DetectorOutputs } from '../model/outputs';
import { createFramePump } from '../network/framePump';
import { useNetworkCounting } from '../network/useNetworkCounting';
import { useRtspStream, type StreamState } from '../network/useRtspStream';
import { useCountingCore } from '../session/useCountingCore';
import { NETWORK_DOOR } from '../__fixtures__/networkCamera';
import { fakeRtspFrames } from '../__fixtures__/rtspFrames';

jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('@/hooks/useAppActive', () => ({ useAppActive: jest.fn() }));
jest.mock('../network/useRtspStream', () => ({ useRtspStream: jest.fn() }));
jest.mock('../session/useCountingCore', () => ({ useCountingCore: jest.fn() }));

const TOKEN = 'device-session-token';
const SIGN_IN = { username: 'admin', password: 'cam-secret' };
const OUTPUTS: DetectorOutputs = { boxes: [0, 0, 1, 1], classes: [0], scores: [0.8], count: 1 };
const stream = jest.mocked(useRtspStream);
const core = jest.mocked(useCountingCore);
const retryStream = jest.fn();
const retryLease = jest.fn();
let streamState: StreamState = 'connecting';
let lease: LeaseState = 'held';
let fps: 5 | 10 | 15 = 10;
let deliver = jest.fn();

const frames = fakeRtspFrames();
let frameAt = 0;
frames.readFrame.mockImplementation(() => {
  const at = frameAt;
  frameAt = 0;
  return at;
});

function count() {
  const pump = createFramePump({ read: frames.readFrame, run: () => OUTPUTS, now: () => 100_000 });
  const hook = renderHook(() => useNetworkCounting(NETWORK_DOOR, TOKEN, SIGN_IN, frames, pump));
  return { ...hook, pump };
}

beforeEach(() => {
  jest.clearAllMocks();
  streamState = 'connecting';
  lease = 'held';
  fps = 10;
  deliver = jest.fn();
  jest.mocked(useAppActive).mockReturnValue(true);
  stream.mockImplementation(() => ({ state: streamState, problem: null, retry: retryStream }));
  core.mockImplementation(() => ({
    lease: { lease, retry: retryLease, adopt: jest.fn() },
    sync: { pending: 0, dropped: 0, problem: null, add: jest.fn(), flush: jest.fn() },
    fps,
    power: { batteryLevel: 1, charging: true, lowPowerMode: false },
    pipeline: {
      view: {
        totals: { in: 2, out: 1, insideNow: 1 },
        tracks: [],
        occupied: [],
        avgMs: 40,
        running: true,
      },
      deliver,
    },
  }));
});

describe('useNetworkCounting', () => {
  it('opens the camera’s stream with its sign-in at its saved rate and keeps the screen awake', () => {
    const { result } = count();
    expect(useKeepAwake).toHaveBeenCalled();
    expect(stream).toHaveBeenCalledWith(
      frames,
      'n1',
      'rtsp://192.168.1.20:554/stream1',
      SIGN_IN,
      true,
      10,
    );
    expect(core).toHaveBeenCalledWith(NETWORK_DOOR, TOKEN, true, {
      lost: false,
      countThroughLoss: true,
    });
    expect(result.current).toMatchObject({
      status: 'connecting',
      problem: null,
      streaming: false,
    });
    expect(result.current.view.totals).toEqual({ in: 2, out: 1, insideNow: 1 });
  });

  it('feeds the stream’s frames through the shared model into this camera’s counting while it streams', () => {
    streamState = 'streaming';
    const { pump, result, unmount } = count();
    expect(result.current).toMatchObject({ status: 'counting', streaming: true });
    frameAt = 5_000;
    act(() => {
      pump.tick();
    });
    expect(deliver).toHaveBeenCalledWith(OUTPUTS, 5_000, 0);
    unmount();
    frameAt = 6_000;
    expect(pump.tick()).toBe(false);
  });

  it('runs the stream at the rate the counting core settles on, from the next render', () => {
    fps = 15;
    const { rerender } = count();
    expect(stream).toHaveBeenLastCalledWith(frames, 'n1', expect.any(String), SIGN_IN, true, 10);
    rerender({});
    expect(stream).toHaveBeenLastCalledWith(frames, 'n1', expect.any(String), SIGN_IN, true, 15);
  });

  it('keeps counting through a drop (a stream gap) and reports the camera lost', () => {
    streamState = 'reconnecting';
    const { result } = count();
    expect(core).toHaveBeenCalledWith(NETWORK_DOOR, TOKEN, true, {
      lost: true,
      countThroughLoss: true,
    });
    expect(result.current.status).toBe('reconnecting');
  });

  it('gives the lease back while the stream waits for the staff, and in the background', () => {
    streamState = 'error';
    count();
    expect(core).toHaveBeenLastCalledWith(NETWORK_DOOR, TOKEN, false, {
      lost: true,
      countThroughLoss: true,
    });
    jest.mocked(useAppActive).mockReturnValue(false);
    streamState = 'idle';
    count();
    expect(stream).toHaveBeenLastCalledWith(frames, 'n1', expect.any(String), SIGN_IN, false, 10);
    expect(core).toHaveBeenLastCalledWith(NETWORK_DOOR, TOKEN, false, {
      lost: false,
      countThroughLoss: true,
    });
  });

  it('tries the stream and the lease again together', () => {
    lease = 'lost';
    const { result } = count();
    expect(result.current.status).toBe('leaseLost');
    act(() => result.current.retry());
    expect(retryStream).toHaveBeenCalledTimes(1);
    expect(retryLease).toHaveBeenCalledTimes(1);
  });
});
