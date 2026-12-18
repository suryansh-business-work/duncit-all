import { act, renderHook } from '@testing-library/react-native';
import { useIsFocused } from '@react-navigation/native';
import { useKeepAwake } from 'expo-keep-awake';
import { useCameraPermission } from 'react-native-vision-camera';
import { logs } from '@duncit/logs';

import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { useAppActive } from '@/hooks/useAppActive';

import type { LeaseState } from '../lease/lease';
import { useCounterLease } from '../lease/useCounterLease';
import { useDetectorModel, useFrameDetector } from '../model/useDetector';
import { useCountingPipeline } from '../pipeline/useCountingPipeline';
import { usePowerFps } from '../pipeline/usePowerFps';
import { useCountingSession } from '../session/useCountingSession';
import { reportCameraStatus } from '../sync/cameraStatus';
import { useOutboxSync } from '../sync/useOutboxSync';
import { DOOR } from '../__fixtures__/camera';

jest.mock('@react-navigation/native', () => ({ useIsFocused: jest.fn() }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('react-native-vision-camera', () => ({ useCameraPermission: jest.fn() }));
jest.mock('@/hooks/useAppActive', () => ({ useAppActive: jest.fn() }));
jest.mock('../lease/useCounterLease', () => ({ useCounterLease: jest.fn() }));
jest.mock('../model/useDetector', () => ({
  useDetectorModel: jest.fn(),
  useFrameDetector: jest.fn(),
}));
jest.mock('../pipeline/useCountingPipeline', () => ({ useCountingPipeline: jest.fn() }));
jest.mock('../pipeline/usePowerFps', () => ({ usePowerFps: jest.fn() }));
jest.mock('../sync/cameraStatus', () => ({ reportCameraStatus: jest.fn(() => Promise.resolve()) }));
jest.mock('../sync/useOutboxSync', () => ({ useOutboxSync: jest.fn() }));

const TOKEN = 'device-session-token';
const focused = jest.mocked(useIsFocused);
const active = jest.mocked(useAppActive);
const permission = jest.mocked(useCameraPermission);
const detector = jest.mocked(useDetectorModel);
const frameDetector = jest.mocked(useFrameDetector);
const counterLease = jest.mocked(useCounterLease);
const outbox = jest.mocked(useOutboxSync);
const powerFps = jest.mocked(usePowerFps);
const pipeline = jest.mocked(useCountingPipeline);
const report = jest.mocked(reportCameraStatus);

const MODEL = { inputs: [], outputs: [] } as unknown as NonNullable<
  ReturnType<typeof useDetectorModel>['model']
>;
const OUTPUT = { kind: 'frame-output' } as unknown as ReturnType<typeof useFrameDetector>;
const adopt = jest.fn();
const retryLease = jest.fn();
const add = jest.fn();
const deliver = jest.fn();
const requestPermission = jest.fn();
let lease: LeaseState = 'held';
let avgMs: number | null = null;

function setPermission(hasPermission: boolean, canRequestPermission: boolean) {
  permission.mockReturnValue({
    hasPermission,
    canRequestPermission,
    requestPermission,
    status: hasPermission ? 'granted' : 'denied',
  } as unknown as ReturnType<typeof useCameraPermission>);
}

beforeEach(() => {
  jest.clearAllMocks();
  lease = 'held';
  avgMs = null;
  focused.mockReturnValue(true);
  active.mockReturnValue(true);
  setPermission(true, false);
  detector.mockReturnValue({ status: 'ready', model: MODEL });
  frameDetector.mockReturnValue(OUTPUT);
  counterLease.mockImplementation(() => ({ lease, retry: retryLease, adopt }));
  outbox.mockReturnValue({ pending: 0, dropped: 0, problem: null, add, flush: jest.fn() });
  powerFps.mockReturnValue({
    fps: 10,
    power: { batteryLevel: 0.8, charging: true, lowPowerMode: false },
  });
  pipeline.mockImplementation(() => ({
    view: {
      totals: { in: 0, out: 0, insideNow: 0 },
      tracks: [],
      occupied: [],
      avgMs,
      running: avgMs !== null,
    },
    deliver,
  }));
});

describe('useCountingSession', () => {
  it('runs the camera, counts and keeps the screen awake while everything is ready', () => {
    avgMs = 42;
    const { result } = renderHook(() => useCountingSession(DOOR, TOKEN));
    expect(useKeepAwake).toHaveBeenCalled();
    expect(counterLease).toHaveBeenCalledWith('c1', TOKEN, true);
    expect(outbox).toHaveBeenCalledWith('c1', TOKEN, adopt);
    expect(pipeline).toHaveBeenCalledWith(DOOR, 10, true, add);
    expect(frameDetector).toHaveBeenCalledWith(MODEL, 10, deliver);
    expect(result.current.cameraProps).toMatchObject({
      isActive: true,
      device: 'back',
      outputs: [OUTPUT],
    });
    expect(result.current).toMatchObject({
      status: 'counting',
      permission: 'granted',
      fps: 10,
      requestPermission,
    });
  });

  it('feeds the last measured model time into the rate', () => {
    avgMs = 64;
    const { rerender } = renderHook(() => useCountingSession(DOOR, TOKEN));
    expect(powerFps).toHaveBeenLastCalledWith(10, 'entry', null);
    rerender({});
    expect(powerFps).toHaveBeenLastCalledWith(10, 'entry', 64);
  });

  it.each([
    ['the screen is behind another one', () => focused.mockReturnValue(false)],
    ['the app is in the background', () => active.mockReturnValue(false)],
    [
      'the model is still loading',
      () => detector.mockReturnValue({ status: 'loading', model: undefined }),
    ],
  ])('stops the camera and the lease while %s', (_why, arrange) => {
    arrange();
    const { result } = renderHook(() => useCountingSession(DOOR, TOKEN));
    expect(result.current.cameraProps.isActive).toBe(false);
    expect(counterLease).toHaveBeenCalledWith('c1', TOKEN, false);
    expect(pipeline).toHaveBeenCalledWith(DOOR, 10, false, add);
  });

  it('asks for the camera while it may, then points to Settings once it is blocked', () => {
    setPermission(false, true);
    const { result, rerender } = renderHook(() => useCountingSession(DOOR, TOKEN));
    expect(result.current.permission).toBe('asking');
    expect(result.current.cameraProps.isActive).toBe(false);
    setPermission(false, false);
    rerender({});
    expect(result.current).toMatchObject({ permission: 'denied', status: 'noPermission' });
  });

  it('counts nothing without the lease, but keeps counting while the server is only unreachable', () => {
    lease = 'lost';
    const { result, rerender } = renderHook(() => useCountingSession(DOOR, TOKEN));
    expect(pipeline).toHaveBeenLastCalledWith(DOOR, 10, false, add);
    expect(result.current.status).toBe('leaseLost');
    lease = 'retrying';
    rerender({});
    expect(pipeline).toHaveBeenLastCalledWith(DOOR, 10, true, add);
  });

  it('pauses on a busy camera, tells the server once while it holds the lease, and resumes when the camera is back', () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const { result } = renderHook(() => useCountingSession(DOOR, TOKEN));
    act(() => result.current.cameraProps.onError?.(new Error('camera-in-use') as never));
    expect(warn).toHaveBeenCalledWith('venue-smart', 'camera', { message: 'camera-in-use' });
    expect(result.current.status).toBe('cameraBusy');
    expect(pipeline).toHaveBeenLastCalledWith(DOOR, 10, false, add);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('c1', TOKEN, VenueCameraStatus.Lost);

    act(() => result.current.cameraProps.onStarted?.());
    expect(result.current.status).toBe('starting');
    act(() =>
      result.current.cameraProps.onInterruptionStarted?.('video-device-in-use-by-another-client'),
    );
    expect(result.current.status).toBe('cameraBusy');
    act(() => result.current.cameraProps.onInterruptionEnded?.());
    expect(pipeline).toHaveBeenLastCalledWith(DOOR, 10, true, add);
    warn.mockRestore();
  });

  it('never reports the stream lost for a camera another phone holds', () => {
    lease = 'lost';
    const { result } = renderHook(() => useCountingSession(DOOR, TOKEN));
    act(() =>
      result.current.cameraProps.onInterruptionStarted?.('video-device-in-use-by-another-client'),
    );
    expect(report).not.toHaveBeenCalled();
  });

  it('tries again from the start: camera free and the lease claimed afresh', () => {
    const { result } = renderHook(() => useCountingSession(DOOR, TOKEN));
    act(() =>
      result.current.cameraProps.onInterruptionStarted?.('video-device-in-use-by-another-client'),
    );
    act(() => result.current.retry());
    expect(retryLease).toHaveBeenCalled();
    expect(result.current.status).toBe('starting');
  });

  it('switches between the back and the front camera', () => {
    const { result } = renderHook(() => useCountingSession(DOOR, TOKEN));
    act(() => result.current.switchCamera());
    expect(result.current.cameraProps.device).toBe('front');
    act(() => result.current.switchCamera());
    expect(result.current.cameraProps.device).toBe('back');
  });
});
