import { renderHook } from '@testing-library/react-native';

import { VenueCameraStatus } from '@/generated/graphql/graphql';

import type { LeaseState } from '../lease/lease';
import { useCounterLease } from '../lease/useCounterLease';
import { useCountingPipeline } from '../pipeline/useCountingPipeline';
import { usePowerFps } from '../pipeline/usePowerFps';
import { useCountingCore } from '../session/useCountingCore';
import { reportCameraStatus } from '../sync/cameraStatus';
import { useOutboxSync } from '../sync/useOutboxSync';
import { NETWORK_DOOR } from '../__fixtures__/networkCamera';

jest.mock('../lease/useCounterLease', () => ({ useCounterLease: jest.fn() }));
jest.mock('../pipeline/useCountingPipeline', () => ({ useCountingPipeline: jest.fn() }));
jest.mock('../pipeline/usePowerFps', () => ({ usePowerFps: jest.fn() }));
jest.mock('../sync/cameraStatus', () => ({ reportCameraStatus: jest.fn(() => Promise.resolve()) }));
jest.mock('../sync/useOutboxSync', () => ({ useOutboxSync: jest.fn() }));

const TOKEN = 'device-session-token';
const pipeline = jest.mocked(useCountingPipeline);
const report = jest.mocked(reportCameraStatus);
const add = jest.fn();
let lease: LeaseState = 'held';

beforeEach(() => {
  jest.clearAllMocks();
  lease = 'held';
  jest.mocked(useCounterLease).mockImplementation(() => ({
    lease,
    retry: jest.fn(),
    adopt: jest.fn(),
  }));
  jest.mocked(useOutboxSync).mockReturnValue({
    pending: 0,
    dropped: 0,
    problem: null,
    add,
    flush: jest.fn(),
  });
  jest.mocked(usePowerFps).mockReturnValue({
    fps: 10,
    power: { batteryLevel: 0.5, charging: false, lowPowerMode: false },
  });
  pipeline.mockReturnValue({
    view: {
      totals: { in: 0, out: 0, insideNow: 0 },
      tracks: [],
      occupied: [],
      avgMs: null,
      running: false,
    },
    deliver: jest.fn(),
  });
});

describe('useCountingCore', () => {
  it('counts on through a dropped network stream, so its silence becomes a stream gap, and reports it LOST', () => {
    renderHook(() =>
      useCountingCore(NETWORK_DOOR, TOKEN, true, { lost: true, countThroughLoss: true }),
    );
    expect(pipeline).toHaveBeenCalledWith(NETWORK_DOOR, 10, true, add);
    expect(report).toHaveBeenCalledWith('n1', TOKEN, VenueCameraStatus.Lost);
  });

  it('pauses instead when the source asks not to count through a loss', () => {
    renderHook(() =>
      useCountingCore(NETWORK_DOOR, TOKEN, true, { lost: true, countThroughLoss: false }),
    );
    expect(pipeline).toHaveBeenCalledWith(NETWORK_DOOR, 10, false, add);
  });

  it('reports nothing for a camera another device holds', () => {
    lease = 'lost';
    renderHook(() =>
      useCountingCore(NETWORK_DOOR, TOKEN, true, { lost: true, countThroughLoss: true }),
    );
    expect(pipeline).toHaveBeenCalledWith(NETWORK_DOOR, 10, false, add);
    expect(report).not.toHaveBeenCalled();
  });
});
